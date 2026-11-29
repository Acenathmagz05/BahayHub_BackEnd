import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  ErrorCode,
  isPostgresErrorCode,
  PaginatedResult,
  RequestUser,
  Role,
} from '../common';
import { Property } from '../properties/entities/property.entity';
import { ListingType, PropertyStatus } from '../properties/enums/property.enum';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { QueryReservationsDto } from './dto/query-reservations.dto';
import { ReservationResponseDto } from './dto/reservation-response.dto';
import { UpdateReservationDto } from './dto/update-reservation.dto';
import { Reservation } from './entities/reservation.entity';
import { ReservationStatus } from './enums/reservation-status.enum';

const ALLOWED_AGENT_ADMIN_TRANSITIONS: Record<
  ReservationStatus,
  ReservationStatus[]
> = {
  [ReservationStatus.PENDING]: [
    ReservationStatus.CONFIRMED,
    ReservationStatus.CANCELLED,
  ],
  [ReservationStatus.CONFIRMED]: [
    ReservationStatus.CANCELLED,
    ReservationStatus.COMPLETED,
  ],
  [ReservationStatus.CANCELLED]: [],
  [ReservationStatus.COMPLETED]: [],
};

const AUTO_CANCEL_REASON = 'Property no longer available';

@Injectable()
export class ReservationsService {
  private readonly logger = new Logger(ReservationsService.name);

  constructor(
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,
    @InjectRepository(Property)
    private readonly propertiesRepository: Repository<Property>,
    private readonly dataSource: DataSource,
  ) {}

  async create(
    propertyId: number,
    dto: CreateReservationDto,
    currentUser: RequestUser,
  ): Promise<ReservationResponseDto> {
    const property = await this.propertiesRepository.findOneBy({
      id: propertyId,
    });
    if (!property) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Property not found',
      });
    }

    if (property.status !== PropertyStatus.AVAILABLE) {
      throw new ConflictException({
        code: ErrorCode.PROPERTY_NOT_RESERVABLE,
        message: 'Property is not available for reservation',
      });
    }

    const existingActive = await this.reservationsRepository.findOne({
      where: {
        propertyId,
        clientId: currentUser.id,
        status: In([ReservationStatus.PENDING, ReservationStatus.CONFIRMED]),
      },
    });
    if (existingActive) {
      throw new ConflictException({
        code: ErrorCode.RESERVATION_ALREADY_ACTIVE,
        message: 'You already have an active reservation for this property',
      });
    }

    const reservation = this.reservationsRepository.create({
      propertyId,
      clientId: currentUser.id,
      status: ReservationStatus.PENDING,
      notes: dto.notes ?? null,
    });

    let saved: Reservation;
    try {
      saved = await this.reservationsRepository.save(reservation);
    } catch (error) {
      if (isPostgresErrorCode(error, '23505')) {
        throw new ConflictException({
          code: ErrorCode.RESERVATION_ALREADY_ACTIVE,
          message: 'You already have an active reservation for this property',
        });
      }
      throw error;
    }

    const reloaded = await this.findReservationWithRelationsOrFail(saved.id);
    return this.toResponseDto(reloaded);
  }

  async findAll(
    query: QueryReservationsDto,
    currentUser: RequestUser,
  ): Promise<PaginatedResult<ReservationResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    const qb = this.reservationsRepository
      .createQueryBuilder('reservation')
      .leftJoinAndSelect('reservation.property', 'property')
      .leftJoinAndSelect('reservation.client', 'client');

    if (currentUser.role === Role.CLIENT) {
      qb.andWhere('reservation.clientId = :clientId', {
        clientId: currentUser.id,
      });
    } else if (currentUser.role === Role.AGENT) {
      qb.andWhere('property.agentId = :agentId', {
        agentId: currentUser.id,
      });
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
      data: items.map((item) => this.toResponseDto(item)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(
    id: number,
    currentUser: RequestUser,
  ): Promise<ReservationResponseDto> {
    const reservation = await this.findReservationWithRelationsOrFail(id);
    this.assertCanAccess(reservation, reservation.property, currentUser);
    return this.toResponseDto(reservation);
  }

  async update(
    id: number,
    dto: UpdateReservationDto,
    currentUser: RequestUser,
  ): Promise<ReservationResponseDto> {
    const { oldStatus, newStatus } = await this.dataSource.transaction(
      async (manager) => {
        const reservationRepo = manager.getRepository(Reservation);
        const propertyRepo = manager.getRepository(Property);

        const reservation = await reservationRepo
          .createQueryBuilder('reservation')
          .setLock('pessimistic_write')
          .where('reservation.id = :id', { id })
          .getOne();

        if (!reservation) {
          throw new NotFoundException({
            code: ErrorCode.NOT_FOUND,
            message: 'Reservation not found',
          });
        }

        const currentStatus = reservation.status;
        const targetStatus = dto.status;

        const needsPropertyLock =
          targetStatus === ReservationStatus.CONFIRMED ||
          (currentStatus === ReservationStatus.CONFIRMED &&
            (targetStatus === ReservationStatus.CANCELLED ||
              targetStatus === ReservationStatus.COMPLETED));

        const property = needsPropertyLock
          ? await propertyRepo
              .createQueryBuilder('property')
              .setLock('pessimistic_write')
              .where('property.id = :propertyId', {
                propertyId: reservation.propertyId,
              })
              .getOne()
          : await propertyRepo.findOneBy({ id: reservation.propertyId });

        if (!property) {
          throw new NotFoundException({
            code: ErrorCode.NOT_FOUND,
            message: 'Property not found',
          });
        }

        this.assertCanAccess(reservation, property, currentUser);
        this.assertTransitionAllowed(
          currentStatus,
          targetStatus,
          currentUser.role,
        );

        if (dto.notes !== undefined) {
          reservation.notes = dto.notes ?? null;
        }

        const now = new Date();

        if (
          currentStatus === ReservationStatus.PENDING &&
          targetStatus === ReservationStatus.CONFIRMED
        ) {
          if (property.status !== PropertyStatus.AVAILABLE) {
            throw new ConflictException({
              code: ErrorCode.PROPERTY_ALREADY_RESERVED,
              message: 'Property is already reserved or unavailable',
            });
          }

          reservation.status = ReservationStatus.CONFIRMED;
          reservation.confirmedAt = now;
          property.status = PropertyStatus.RESERVED;
          await propertyRepo.save(property);
        } else if (
          currentStatus === ReservationStatus.PENDING &&
          targetStatus === ReservationStatus.CANCELLED
        ) {
          reservation.status = ReservationStatus.CANCELLED;
          reservation.cancelledAt = now;
          if (dto.cancelReason !== undefined) {
            reservation.cancelReason = dto.cancelReason ?? null;
          }
        } else if (
          currentStatus === ReservationStatus.CONFIRMED &&
          targetStatus === ReservationStatus.CANCELLED
        ) {
          reservation.status = ReservationStatus.CANCELLED;
          reservation.cancelledAt = now;
          if (dto.cancelReason !== undefined) {
            reservation.cancelReason = dto.cancelReason ?? null;
          }
          property.status = PropertyStatus.AVAILABLE;
          await propertyRepo.save(property);
        } else if (
          currentStatus === ReservationStatus.CONFIRMED &&
          targetStatus === ReservationStatus.COMPLETED
        ) {
          reservation.status = ReservationStatus.COMPLETED;
          reservation.completedAt = now;
          property.status =
            property.listingType === ListingType.SALE
              ? PropertyStatus.SOLD
              : PropertyStatus.RENTED;
          await propertyRepo.save(property);

          await reservationRepo
            .createQueryBuilder()
            .update(Reservation)
            .set({
              status: ReservationStatus.CANCELLED,
              cancelledAt: now,
              cancelReason: AUTO_CANCEL_REASON,
            })
            .where('property_id = :propertyId', {
              propertyId: reservation.propertyId,
            })
            .andWhere('status = :pendingStatus', {
              pendingStatus: ReservationStatus.PENDING,
            })
            .andWhere('id <> :currentId', { currentId: reservation.id })
            .execute();
        }

        try {
          await reservationRepo.save(reservation);
        } catch (error) {
          if (isPostgresErrorCode(error, '23505')) {
            throw new ConflictException({
              code: ErrorCode.PROPERTY_ALREADY_RESERVED,
              message: 'Property already has a confirmed reservation',
            });
          }
          throw error;
        }

        return { oldStatus: currentStatus, newStatus: targetStatus };
      },
    );

    this.logger.log(
      `Reservation ${id} status transitioned: ${oldStatus} -> ${newStatus}`,
    );

    const reloaded = await this.findReservationWithRelationsOrFail(id);
    return this.toResponseDto(reloaded);
  }

  private assertCanAccess(
    reservation: Reservation,
    property: Property | undefined,
    currentUser: RequestUser,
  ): void {
    if (currentUser.role === Role.ADMIN) {
      return;
    }

    if (
      currentUser.role === Role.CLIENT &&
      reservation.clientId === currentUser.id
    ) {
      return;
    }

    if (
      currentUser.role === Role.AGENT &&
      property?.agentId === currentUser.id
    ) {
      return;
    }

    throw new ForbiddenException({
      code: ErrorCode.FORBIDDEN,
      message: 'You do not have permission to access this reservation',
    });
  }

  private assertTransitionAllowed(
    currentStatus: ReservationStatus,
    targetStatus: ReservationStatus,
    role: Role,
  ): void {
    if (
      currentStatus === ReservationStatus.CANCELLED ||
      currentStatus === ReservationStatus.COMPLETED
    ) {
      throw new ConflictException({
        code: ErrorCode.INVALID_STATUS_TRANSITION,
        message: `Cannot transition reservation from ${currentStatus} to ${targetStatus}`,
      });
    }

    if (role === Role.CLIENT) {
      if (currentStatus !== ReservationStatus.PENDING) {
        throw new ConflictException({
          code: ErrorCode.INVALID_STATUS_TRANSITION,
          message: `Cannot transition reservation from ${currentStatus} to ${targetStatus}`,
        });
      }

      if (targetStatus !== ReservationStatus.CANCELLED) {
        throw new ForbiddenException({
          code: ErrorCode.FORBIDDEN,
          message: 'Clients can only cancel pending reservations',
        });
      }

      return;
    }

    const allowed = ALLOWED_AGENT_ADMIN_TRANSITIONS[currentStatus];
    if (!allowed.includes(targetStatus)) {
      throw new ConflictException({
        code: ErrorCode.INVALID_STATUS_TRANSITION,
        message: `Cannot transition reservation from ${currentStatus} to ${targetStatus}`,
      });
    }
  }

  private async findReservationWithRelationsOrFail(
    id: number,
  ): Promise<Reservation> {
    const reservation = await this.reservationsRepository.findOne({
      where: { id },
      relations: {
        property: true,
        client: true,
      },
    });

    if (!reservation) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Reservation not found',
      });
    }

    return reservation;
  }

  private toResponseDto(reservation: Reservation): ReservationResponseDto {
    return {
      id: reservation.id,
      propertyId: reservation.propertyId,
      clientId: reservation.clientId,
      status: reservation.status,
      notes: reservation.notes,
      confirmedAt: reservation.confirmedAt,
      cancelledAt: reservation.cancelledAt,
      completedAt: reservation.completedAt,
      cancelReason: reservation.cancelReason,
      createdAt: reservation.createdAt,
      updatedAt: reservation.updatedAt,
      property: reservation.property
        ? {
            id: reservation.property.id,
            title: reservation.property.title,
            agentId: reservation.property.agentId,
            listingType: reservation.property.listingType,
            status: reservation.property.status,
          }
        : undefined,
      client: reservation.client
        ? {
            id: reservation.client.id,
            firstName: reservation.client.firstName,
            lastName: reservation.client.lastName,
            phone: reservation.client.phone,
          }
        : undefined,
    };
  }
}
