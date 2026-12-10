import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, LessThan, Repository } from 'typeorm';
import { ActivityService } from '../activity/activity.service';
import { APPOINTMENT_STATUS_IDS } from '../appointment-statuses/appointment-statuses.constants';
import { Appointment } from '../appointments/entities/appointment.entity';
import {
  ErrorCode,
  isPostgresErrorCode,
  PaginatedResult,
  RequestUser,
  Role,
} from '../common';
import { NotificationsService } from '../notifications/notifications.service';
import { Property } from '../properties/entities/property.entity';
import {
  ModerationStatus,
  PropertyStatus,
} from '../properties/enums/property.enum';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { QueryReservationsDto } from './dto/query-reservations.dto';
import { ReservationResponseDto } from './dto/reservation-response.dto';
import { UpdateReservationDto } from './dto/update-reservation.dto';
import { Reservation } from './entities/reservation.entity';
import { ReservationStatus } from './enums/reservation-status.enum';

const FINAL_STATUSES = [
  ReservationStatus.DECLINED,
  ReservationStatus.CANCELLED,
  ReservationStatus.EXPIRED,
];

/**
 * Reservation requests (reservations_logs). A request is a hold agreed
 * between client and agent; BahayHub records it and never handles money.
 *
 * Transitions:
 *   pending   -> confirmed | declined   (owning agent or admin)
 *   pending   -> cancelled              (client)
 *   pending   -> expired                (lazy, after expires_at)
 *   confirmed -> cancelled              (client, owning agent or admin)
 * Confirming sets the listing to reserved in the same transaction;
 * cancelling a confirmed reservation returns the listing to available.
 */
@Injectable()
export class ReservationsService {
  private readonly logger = new Logger(ReservationsService.name);

  constructor(
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,
    @InjectRepository(Property)
    private readonly propertiesRepository: Repository<Property>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
  ) {}

  async create(
    propertyId: number,
    dto: CreateReservationDto,
    currentUser: RequestUser,
  ): Promise<ReservationResponseDto> {
    await this.expireStale();

    const property = await this.propertiesRepository.findOneBy({ id: propertyId });
    if (!property || property.moderationStatus !== ModerationStatus.PUBLISHED) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Property not found',
      });
    }

    const held = await this.reservationsRepository.existsBy({
      propertyId,
      status: ReservationStatus.CONFIRMED,
    });
    if (property.status !== PropertyStatus.AVAILABLE || held) {
      throw new ConflictException({
        code: ErrorCode.PROPERTY_NOT_RESERVABLE,
        message: 'This listing is not available for reservation.',
      });
    }

    if (dto.appointmentId !== undefined) {
      await this.assertUsableAppointment(dto.appointmentId, propertyId, currentUser.id);
    }

    const pending = await this.reservationsRepository.existsBy({
      propertyId,
      clientId: currentUser.id,
      status: ReservationStatus.PENDING,
    });
    if (pending) {
      throw this.alreadyPending();
    }

    const holdDays = this.configService.get<number>('RESERVATION_HOLD_DAYS', 3);
    let saved: Reservation;
    try {
      saved = await this.reservationsRepository.save(
        this.reservationsRepository.create({
          propertyId,
          clientId: currentUser.id,
          appointmentId: dto.appointmentId ?? null,
          status: ReservationStatus.PENDING,
          note: dto.note || null,
          expiresAt: new Date(Date.now() + holdDays * 24 * 60 * 60 * 1000),
        }),
      );
    } catch (error) {
      if (isPostgresErrorCode(error, '23505')) {
        throw this.alreadyPending();
      }
      throw error;
    }

    this.logTransition(saved.id, null, ReservationStatus.PENDING, currentUser.id);
    await this.notifications.notifyUser(property.agentId, {
      type: 'reservation',
      title: 'New reservation request',
      body: `A client asked to reserve "${property.title}".`,
      link: `/agent?tab=offers&reservation=${saved.id}`,
    });
    await this.activity.log(
      currentUser.id,
      'reservations',
      'reservation.requested',
      `Reservation requested for "${property.title}"`,
      `/admin?tab=appts-offers&reservation=${saved.id}`,
    );

    return this.toResponseDto(
      await this.findReservationWithRelationsOrFail(saved.id),
      currentUser,
    );
  }

  async findAll(
    query: QueryReservationsDto,
    currentUser: RequestUser,
  ): Promise<PaginatedResult<ReservationResponseDto[]>> {
    await this.expireStale();
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    const qb = this.reservationsRepository
      .createQueryBuilder('reservation')
      .leftJoinAndSelect('reservation.property', 'property')
      .leftJoinAndSelect('reservation.client', 'client')
      .withDeleted();

    if (currentUser.role === Role.CLIENT) {
      qb.andWhere('reservation.clientId = :clientId', { clientId: currentUser.id });
    } else if (currentUser.role === Role.AGENT) {
      qb.andWhere('property.agentId = :agentId', { agentId: currentUser.id });
    }
    if (query.status !== undefined) {
      qb.andWhere('reservation.status = :status', { status: query.status });
    }
    if (query.propertyId !== undefined) {
      qb.andWhere('reservation.propertyId = :propertyId', {
        propertyId: query.propertyId,
      });
    }

    qb.orderBy('reservation.createdAt', 'DESC')
      .addOrderBy('reservation.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return {
      data: items.map((item) => this.toResponseDto(item, currentUser)),
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async findOne(id: number, currentUser: RequestUser): Promise<ReservationResponseDto> {
    await this.expireStale();
    const reservation = await this.findReservationWithRelationsOrFail(id);
    this.assertCanAccess(reservation, reservation.property, currentUser);
    return this.toResponseDto(reservation, currentUser);
  }

  async update(
    id: number,
    dto: UpdateReservationDto,
    currentUser: RequestUser,
  ): Promise<ReservationResponseDto> {
    await this.expireStale();

    const outcome = await this.dataSource.transaction(async (manager) => {
      const reservation = await manager
        .createQueryBuilder(Reservation, 'reservation')
        .setLock('pessimistic_write')
        .where('reservation.id = :id', { id })
        .getOne();
      if (!reservation) {
        throw new NotFoundException({
          code: ErrorCode.NOT_FOUND,
          message: 'Reservation not found',
        });
      }

      const property = await manager
        .createQueryBuilder(Property, 'property')
        .withDeleted()
        .setLock('pessimistic_write')
        .where('property.id = :propertyId', { propertyId: reservation.propertyId })
        .getOne();
      if (!property) {
        throw new NotFoundException({
          code: ErrorCode.NOT_FOUND,
          message: 'Property not found',
        });
      }

      this.assertCanAccess(reservation, property, currentUser);
      const from = reservation.status;
      const to = dto.status;
      this.assertTransition(from, to, currentUser, reservation);

      const now = new Date();
      reservation.status = to;
      if (dto.decisionNote !== undefined) {
        reservation.decisionNote = dto.decisionNote || null;
      }
      if (to === ReservationStatus.CONFIRMED || to === ReservationStatus.DECLINED) {
        reservation.decidedBy = currentUser.id;
        reservation.decidedAt = now;
      }

      if (to === ReservationStatus.CONFIRMED) {
        if (property.status !== PropertyStatus.AVAILABLE) {
          throw new ConflictException({
            code: ErrorCode.PROPERTY_NOT_RESERVABLE,
            message: 'This listing is not available for reservation.',
          });
        }
        property.status = PropertyStatus.RESERVED;
        await manager.save(Property, property);
      } else if (
        from === ReservationStatus.CONFIRMED &&
        to === ReservationStatus.CANCELLED &&
        property.status === PropertyStatus.RESERVED
      ) {
        property.status = PropertyStatus.AVAILABLE;
        await manager.save(Property, property);
      }

      try {
        await manager.save(Reservation, reservation);
      } catch (error) {
        if (isPostgresErrorCode(error, '23505')) {
          throw new ConflictException({
            code: ErrorCode.PROPERTY_NOT_RESERVABLE,
            message: 'This listing already has a confirmed reservation.',
          });
        }
        throw error;
      }

      return { from, to, reservation, property };
    });

    this.logTransition(id, outcome.from, outcome.to, currentUser.id);
    await this.announceTransition(outcome.reservation, outcome.property, outcome.to, currentUser);

    return this.toResponseDto(
      await this.findReservationWithRelationsOrFail(id),
      currentUser,
    );
  }

  /**
   * Lazy expiry: pending requests past expires_at become expired whenever
   * reservations are requested or listed. No background job is needed, which
   * suits a sleeping free-tier server.
   */
  async expireStale(manager?: EntityManager): Promise<number> {
    const repo = manager ? manager.getRepository(Reservation) : this.reservationsRepository;
    const stale = await repo.find({
      select: { id: true },
      where: { status: ReservationStatus.PENDING, expiresAt: LessThan(new Date()) },
    });
    if (stale.length === 0) {
      return 0;
    }
    const ids = stale.map((row) => row.id);
    await repo.update(
      { id: In(ids), status: ReservationStatus.PENDING },
      { status: ReservationStatus.EXPIRED },
    );
    for (const reservationId of ids) {
      this.logTransition(reservationId, ReservationStatus.PENDING, ReservationStatus.EXPIRED, null);
    }
    return ids.length;
  }

  // ---------------------------------------------------------------- helpers

  private alreadyPending(): ConflictException {
    return new ConflictException({
      code: ErrorCode.RESERVATION_ALREADY_PENDING,
      message: 'You already have an open reservation request for this listing.',
    });
  }

  private async assertUsableAppointment(
    appointmentId: number,
    propertyId: number,
    clientId: number,
  ): Promise<void> {
    const appointment = await this.dataSource.getRepository(Appointment).findOneBy({
      id: appointmentId,
    });
    const usable =
      appointment !== null &&
      appointment.clientId === clientId &&
      appointment.propertyId === propertyId &&
      ([APPOINTMENT_STATUS_IDS.pending, APPOINTMENT_STATUS_IDS.confirmed] as number[]).includes(
        appointment.statusId,
      );
    if (!usable) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: [
          {
            field: 'appointmentId',
            message:
              'appointmentId must be your pending or confirmed viewing of this listing',
          },
        ],
      });
    }
  }

  private assertCanAccess(
    reservation: Reservation,
    property: Property | undefined,
    currentUser: RequestUser,
  ): void {
    const allowed =
      currentUser.role === Role.ADMIN ||
      (currentUser.role === Role.CLIENT && reservation.clientId === currentUser.id) ||
      (currentUser.role === Role.AGENT && property?.agentId === currentUser.id);
    if (!allowed) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'You do not have permission to access this reservation',
      });
    }
  }

  private assertTransition(
    from: ReservationStatus,
    to: ReservationStatus,
    currentUser: RequestUser,
    reservation: Reservation,
  ): void {
    const invalid = (): ConflictException =>
      new ConflictException({
        code: ErrorCode.INVALID_STATUS_TRANSITION,
        message: `Cannot change a ${from} reservation to ${to}`,
      });

    if (FINAL_STATUSES.includes(from)) {
      throw invalid();
    }
    if (from === ReservationStatus.PENDING && reservation.expiresAt <= new Date()) {
      throw new ConflictException({
        code: ErrorCode.INVALID_STATUS_TRANSITION,
        message: 'This reservation request has expired',
      });
    }

    if (currentUser.role === Role.CLIENT) {
      if (to !== ReservationStatus.CANCELLED) {
        throw new ForbiddenException({
          code: ErrorCode.FORBIDDEN,
          message: 'Clients can only cancel their own reservations',
        });
      }
      return;
    }

    // Agent (owner) or admin
    const allowed: Record<string, ReservationStatus[]> = {
      [ReservationStatus.PENDING]: [ReservationStatus.CONFIRMED, ReservationStatus.DECLINED],
      [ReservationStatus.CONFIRMED]: [ReservationStatus.CANCELLED],
    };
    if (!(allowed[from] ?? []).includes(to)) {
      throw invalid();
    }
  }

  private async announceTransition(
    reservation: Reservation,
    property: Property,
    to: ReservationStatus,
    actor: RequestUser,
  ): Promise<void> {
    const label: Record<string, string> = {
      [ReservationStatus.CONFIRMED]: 'confirmed',
      [ReservationStatus.DECLINED]: 'declined',
      [ReservationStatus.CANCELLED]: 'cancelled',
    };
    if (actor.role === Role.CLIENT) {
      await this.notifications.notifyUser(property.agentId, {
        type: 'reservation',
        title: 'Reservation cancelled by client',
        body: `A reservation for "${property.title}" was cancelled.`,
        link: `/agent?tab=offers&reservation=${reservation.id}`,
      });
    } else {
      await this.notifications.notifyUser(reservation.clientId, {
        type: 'reservation',
        title: `Reservation ${label[to] ?? to}`,
        body: `Your reservation for "${property.title}" was ${label[to] ?? to}.${reservation.decisionNote ? ` Note: ${reservation.decisionNote}` : ''}`,
        link: '/account#reservations',
      });
    }
    await this.activity.log(
      actor.id,
      'reservations',
      `reservation.${to}`,
      `Reservation #${reservation.id} for "${property.title}" ${label[to] ?? to}`,
      `/admin?tab=appts-offers&reservation=${reservation.id}`,
    );
  }

  private logTransition(
    reservationId: number,
    from: ReservationStatus | null,
    to: ReservationStatus,
    userId: number | null,
  ): void {
    this.logger.log(
      `reservation=${reservationId} ${from ?? 'new'} -> ${to} by user=${userId ?? 'system'}`,
    );
  }

  private async findReservationWithRelationsOrFail(id: number): Promise<Reservation> {
    const reservation = await this.reservationsRepository
      .createQueryBuilder('reservation')
      .leftJoinAndSelect('reservation.property', 'property')
      .leftJoinAndSelect('reservation.client', 'client')
      .withDeleted()
      .where('reservation.id = :id', { id })
      .getOne();
    if (!reservation) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Reservation not found',
      });
    }
    return reservation;
  }

  private toResponseDto(
    reservation: Reservation,
    viewer: RequestUser,
  ): ReservationResponseDto {
    const showPhone = viewer.role !== Role.CLIENT;
    return {
      id: reservation.id,
      propertyId: reservation.propertyId,
      clientId: reservation.clientId,
      appointmentId: reservation.appointmentId,
      status: reservation.status,
      note: reservation.note,
      decidedBy: reservation.decidedBy,
      decidedAt: reservation.decidedAt,
      decisionNote: reservation.decisionNote,
      expiresAt: reservation.expiresAt,
      createdAt: reservation.createdAt,
      updatedAt: reservation.updatedAt,
      property: reservation.property
        ? {
            id: reservation.property.id,
            title: reservation.property.title,
            slug: reservation.property.slug ?? String(reservation.property.id),
            agentId: reservation.property.agentId,
            listingType: reservation.property.listingType,
            status: reservation.property.status,
            price: reservation.property.price,
          }
        : undefined,
      client: reservation.client
        ? {
            id: reservation.client.id,
            name: `${reservation.client.firstName} ${reservation.client.lastName}`.trim(),
            ...(showPhone ? { phone: reservation.client.phone } : {}),
          }
        : undefined,
    };
  }
}
