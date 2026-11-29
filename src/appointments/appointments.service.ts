import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  APPOINTMENT_STATUS_IDS,
  type AppointmentStatusName,
} from '../appointment-statuses';
import {
  ErrorCode,
  isPostgresErrorCode,
  PaginatedResult,
  RequestUser,
  Role,
} from '../common';
import { Property } from '../properties/entities/property.entity';
import { AppointmentResponseDto } from './dto/appointment-response.dto';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { QueryAppointmentsDto } from './dto/query-appointments.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
import { Appointment } from './entities/appointment.entity';

const MANILA_UTC_OFFSET_MS = 8 * 60 * 60 * 1000;
const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000;

const ALLOWED_AGENT_ADMIN_TRANSITIONS: Record<
  AppointmentStatusName,
  AppointmentStatusName[]
> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['cancelled', 'completed'],
  cancelled: [],
  completed: [],
};

const ID_TO_STATUS_NAME = new Map<number, AppointmentStatusName>(
  (
    Object.entries(APPOINTMENT_STATUS_IDS) as Array<
      [AppointmentStatusName, number]
    >
  ).map(([name, id]) => [id, name]),
);

@Injectable()
export class AppointmentsService {
  constructor(
    @InjectRepository(Appointment)
    private readonly appointmentsRepository: Repository<Appointment>,
    @InjectRepository(Property)
    private readonly propertiesRepository: Repository<Property>,
  ) {}

  async create(
    propertyId: number,
    dto: CreateAppointmentDto,
    currentUser: RequestUser,
  ): Promise<AppointmentResponseDto> {
    const property = await this.propertiesRepository.findOneBy({
      id: propertyId,
    });
    if (!property) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Property not found',
      });
    }

    const scheduledAt = this.validateScheduledAt(dto.scheduledAt);
    await this.ensureSlotAvailable(propertyId, scheduledAt);

    const appointment = this.appointmentsRepository.create({
      propertyId,
      clientId: currentUser.id,
      statusId: APPOINTMENT_STATUS_IDS.pending,
      scheduledAt,
      notes: dto.notes ?? null,
    });

    const saved = await this.saveWithConflictHandling(appointment);
    const reloaded = await this.findAppointmentWithRelationsOrFail(saved.id);
    return this.toResponseDto(reloaded);
  }

  async findAll(
    query: QueryAppointmentsDto,
    currentUser: RequestUser,
  ): Promise<PaginatedResult<AppointmentResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    const qb = this.appointmentsRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.status', 'status')
      .leftJoinAndSelect('appointment.property', 'property')
      .leftJoinAndSelect('appointment.client', 'client');

    if (currentUser.role === Role.CLIENT) {
      qb.andWhere('appointment.clientId = :clientId', {
        clientId: currentUser.id,
      });
    } else if (currentUser.role === Role.AGENT) {
      qb.andWhere('property.agentId = :agentId', {
        agentId: currentUser.id,
      });
    }

    if (query.status !== undefined) {
      const statusId = this.resolveStatusIdOrThrow(query.status);
      qb.andWhere('appointment.statusId = :statusId', { statusId });
    }

    if (query.propertyId !== undefined) {
      qb.andWhere('appointment.propertyId = :propertyId', {
        propertyId: query.propertyId,
      });
    }

    qb.orderBy('appointment.createdAt', 'DESC')
      .addOrderBy('appointment.id', 'DESC')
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
  ): Promise<AppointmentResponseDto> {
    const appointment = await this.findAppointmentWithRelationsOrFail(id);
    this.assertCanView(appointment, currentUser);
    return this.toResponseDto(appointment);
  }

  async update(
    id: number,
    dto: UpdateAppointmentDto,
    currentUser: RequestUser,
  ): Promise<AppointmentResponseDto> {
    const appointment = await this.findAppointmentWithRelationsOrFail(id);
    this.assertCanView(appointment, currentUser);

    const currentStatusName = this.resolveStatusName(appointment);

    if (dto.status !== undefined) {
      this.resolveStatusIdOrThrow(dto.status);
    }

    if (currentUser.role === Role.CLIENT) {
      this.assertClientUpdateAllowed(appointment, dto, currentStatusName);
    } else {
      this.assertAgentOrAdminStatusTransition(dto.status, currentStatusName);
    }

    if (dto.scheduledAt !== undefined) {
      const parsed = new Date(dto.scheduledAt);
      const isChanged =
        Number.isNaN(parsed.getTime()) ||
        parsed.getTime() !== appointment.scheduledAt.getTime();

      if (isChanged) {
        const validatedDate = this.validateScheduledAt(dto.scheduledAt);
        await this.ensureSlotAvailable(
          appointment.propertyId,
          validatedDate,
          appointment.id,
        );
        appointment.scheduledAt = validatedDate;
      }
    }

    if (dto.status !== undefined && dto.status !== currentStatusName) {
      appointment.statusId = this.resolveStatusIdOrThrow(dto.status);
      // Clear loaded ManyToOne relation so TypeORM persists the updated statusId
      appointment.status = undefined as unknown as Appointment['status'];
    }

    if (dto.notes !== undefined) {
      appointment.notes = dto.notes ?? null;
    }

    const saved = await this.saveWithConflictHandling(appointment);
    const reloaded = await this.findAppointmentWithRelationsOrFail(saved.id);
    return this.toResponseDto(reloaded);
  }

  async remove(id: number): Promise<void> {
    const appointment = await this.appointmentsRepository.findOneBy({ id });
    if (!appointment) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Appointment not found',
      });
    }

    await this.appointmentsRepository.remove(appointment);
  }

  private assertCanView(
    appointment: Appointment,
    currentUser: RequestUser,
  ): void {
    if (currentUser.role === Role.ADMIN) {
      return;
    }

    if (
      currentUser.role === Role.CLIENT &&
      appointment.clientId === currentUser.id
    ) {
      return;
    }

    if (
      currentUser.role === Role.AGENT &&
      appointment.property?.agentId === currentUser.id
    ) {
      return;
    }

    throw new ForbiddenException({
      code: ErrorCode.FORBIDDEN,
      message: 'You do not have permission to access this appointment',
    });
  }

  private assertClientUpdateAllowed(
    appointment: Appointment,
    dto: UpdateAppointmentDto,
    currentStatusName: AppointmentStatusName,
  ): void {
    if (dto.status !== undefined && dto.status !== currentStatusName) {
      if (currentStatusName !== 'pending') {
        throw new ConflictException({
          code: ErrorCode.INVALID_STATUS_TRANSITION,
          message: `Cannot transition appointment from ${currentStatusName} to ${dto.status}`,
        });
      }

      if (dto.status !== 'cancelled') {
        throw new ForbiddenException({
          code: ErrorCode.FORBIDDEN,
          message: 'Clients can only cancel pending appointments',
        });
      }
    }

    const isModifyingDetails =
      (dto.scheduledAt !== undefined &&
        new Date(dto.scheduledAt).getTime() !==
          appointment.scheduledAt.getTime()) ||
      dto.notes !== undefined;

    if (isModifyingDetails && currentStatusName !== 'pending') {
      throw new ConflictException({
        code: ErrorCode.INVALID_STATUS_TRANSITION,
        message: `Cannot modify appointment while status is ${currentStatusName}`,
      });
    }
  }

  private assertAgentOrAdminStatusTransition(
    targetStatus: AppointmentStatusName | undefined,
    currentStatusName: AppointmentStatusName,
  ): void {
    if (targetStatus === undefined || targetStatus === currentStatusName) {
      return;
    }

    const allowed = ALLOWED_AGENT_ADMIN_TRANSITIONS[currentStatusName];
    if (!allowed.includes(targetStatus)) {
      throw new ConflictException({
        code: ErrorCode.INVALID_STATUS_TRANSITION,
        message: `Cannot transition appointment from ${currentStatusName} to ${targetStatus}`,
      });
    }
  }

  private validateScheduledAt(scheduledAtIso: string): Date {
    const scheduledDate = new Date(scheduledAtIso);
    if (Number.isNaN(scheduledDate.getTime())) {
      this.throwScheduledAtValidationError('scheduledAt must be a valid ISO 8601 date');
    }

    const nowMs = Date.now();
    const scheduledMs = scheduledDate.getTime();

    if (scheduledMs <= nowMs) {
      this.throwScheduledAtValidationError('scheduledAt must be strictly in the future');
    }

    if (scheduledMs > nowMs + SIXTY_DAYS_MS) {
      this.throwScheduledAtValidationError(
        'scheduledAt must be within 60 days from now',
      );
    }

    const manilaDate = new Date(scheduledMs + MANILA_UTC_OFFSET_MS);
    const hours = manilaDate.getUTCHours();
    const minutes = manilaDate.getUTCMinutes();
    const seconds = manilaDate.getUTCSeconds();
    const milliseconds = manilaDate.getUTCMilliseconds();

    if (seconds !== 0 || milliseconds !== 0) {
      this.throwScheduledAtValidationError(
        'scheduledAt must have zero seconds and milliseconds',
      );
    }

    if (minutes !== 0 && minutes !== 30) {
      this.throwScheduledAtValidationError(
        'scheduledAt must be on a 30-minute boundary (00 or 30)',
      );
    }

    if (hours < 8 || hours > 18 || (hours === 18 && minutes > 0)) {
      this.throwScheduledAtValidationError(
        'scheduledAt must be between 08:00 and 18:00 Asia/Manila',
      );
    }

    return scheduledDate;
  }

  private throwScheduledAtValidationError(message: string): never {
    throw new BadRequestException({
      code: ErrorCode.VALIDATION_ERROR,
      message: 'Validation failed',
      details: [{ field: 'scheduledAt', message }],
    });
  }

  private resolveStatusIdOrThrow(status: string): number {
    if (
      !Object.prototype.hasOwnProperty.call(APPOINTMENT_STATUS_IDS, status)
    ) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: [
          {
            field: 'status',
            message: `Unknown appointment status "${status}"`,
          },
        ],
      });
    }

    return APPOINTMENT_STATUS_IDS[status as AppointmentStatusName];
  }

  private resolveStatusName(appointment: Appointment): AppointmentStatusName {
    const relationName = appointment.status?.name;
    if (
      relationName &&
      Object.prototype.hasOwnProperty.call(APPOINTMENT_STATUS_IDS, relationName)
    ) {
      return relationName as AppointmentStatusName;
    }

    const mapped = ID_TO_STATUS_NAME.get(appointment.statusId);
    if (!mapped) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Unknown appointment status',
      });
    }
    return mapped;
  }

  private async ensureSlotAvailable(
    propertyId: number,
    scheduledAt: Date,
    excludeAppointmentId?: number,
  ): Promise<void> {
    const qb = this.appointmentsRepository
      .createQueryBuilder('appointment')
      .where('appointment.propertyId = :propertyId', { propertyId })
      .andWhere('appointment.scheduledAt = :scheduledAt', { scheduledAt })
      .andWhere('appointment.statusId IN (:...activeStatusIds)', {
        activeStatusIds: [
          APPOINTMENT_STATUS_IDS.pending,
          APPOINTMENT_STATUS_IDS.confirmed,
        ],
      });

    if (excludeAppointmentId !== undefined) {
      qb.andWhere('appointment.id <> :excludeAppointmentId', {
        excludeAppointmentId,
      });
    }

    const existing = await qb.getOne();
    if (existing) {
      throw new ConflictException({
        code: ErrorCode.CONFLICT,
        message: 'This viewing slot is already booked for this property',
      });
    }
  }

  private async saveWithConflictHandling(
    appointment: Appointment,
  ): Promise<Appointment> {
    try {
      return await this.appointmentsRepository.save(appointment);
    } catch (error) {
      if (isPostgresErrorCode(error, '23505')) {
        throw new ConflictException({
          code: ErrorCode.CONFLICT,
          message: 'This viewing slot is already booked for this property',
        });
      }
      throw error;
    }
  }

  private async findAppointmentWithRelationsOrFail(
    id: number,
  ): Promise<Appointment> {
    const appointment = await this.appointmentsRepository.findOne({
      where: { id },
      relations: {
        status: true,
        property: true,
        client: true,
      },
    });

    if (!appointment) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Appointment not found',
      });
    }

    return appointment;
  }

  private toResponseDto(appointment: Appointment): AppointmentResponseDto {
    return {
      id: appointment.id,
      propertyId: appointment.propertyId,
      clientId: appointment.clientId,
      status: this.resolveStatusName(appointment),
      scheduledAt: appointment.scheduledAt,
      notes: appointment.notes,
      createdAt: appointment.createdAt,
      updatedAt: appointment.updatedAt,
      property: appointment.property
        ? {
            id: appointment.property.id,
            title: appointment.property.title,
            agentId: appointment.property.agentId,
          }
        : undefined,
      client: appointment.client
        ? {
            id: appointment.client.id,
            firstName: appointment.client.firstName,
            lastName: appointment.client.lastName,
            phone: appointment.client.phone,
          }
        : undefined,
    };
  }
}
