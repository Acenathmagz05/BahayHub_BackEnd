import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Appointment } from '../appointments/entities/appointment.entity';
import { APPOINTMENT_STATUS_IDS } from '../appointment-statuses';
import { Role, UserStatus } from '../common';
import { Inquiry } from '../inquiries/entities/inquiry.entity';
import { InquiryStatus } from '../inquiries/enums/inquiry-status.enum';
import { Property } from '../properties/entities/property.entity';
import { PropertyStatus } from '../properties/enums/property.enum';
import { Reservation } from '../reservations/entities/reservation.entity';
import { ReservationStatus } from '../reservations/enums/reservation-status.enum';
import { User } from '../users/entities/user.entity';
import { AdminStatsResponseDto } from './dto/admin-stats-response.dto';

interface GroupCountRow {
  key: string;
  count: string | number;
}

const USER_ROLES = [Role.ADMIN, Role.AGENT, Role.CLIENT] as const;
const USER_STATUSES = [
  UserStatus.ACTIVE,
  UserStatus.INACTIVE,
  UserStatus.SUSPENDED,
] as const;
const PROPERTY_STATUSES = [
  PropertyStatus.AVAILABLE,
  PropertyStatus.RESERVED,
  PropertyStatus.SOLD,
  PropertyStatus.RENTED,
] as const;
const INQUIRY_STATUSES = [
  InquiryStatus.NEW,
  InquiryStatus.READ,
  InquiryStatus.REPLIED,
  InquiryStatus.CLOSED,
] as const;
const APPOINTMENT_STATUSES = Object.keys(
  APPOINTMENT_STATUS_IDS,
) as Array<keyof typeof APPOINTMENT_STATUS_IDS>;
const RESERVATION_STATUSES = [
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
  ReservationStatus.CANCELLED,
  ReservationStatus.COMPLETED,
] as const;

function aggregateByKeys<K extends string>(
  rows: GroupCountRow[],
  keys: readonly K[],
): { total: number; counts: Record<K, number> } {
  const counts = Object.fromEntries(keys.map((key) => [key, 0])) as Record<
    K,
    number
  >;
  let total = 0;

  for (const row of rows) {
    const count = Number(row.count);
    total += count;
    if (Object.prototype.hasOwnProperty.call(counts, row.key)) {
      counts[row.key as K] = count;
    }
  }

  return { total, counts };
}

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Property)
    private readonly propertyRepo: Repository<Property>,
    @InjectRepository(Inquiry)
    private readonly inquiryRepo: Repository<Inquiry>,
    @InjectRepository(Appointment)
    private readonly appointmentRepo: Repository<Appointment>,
    @InjectRepository(Reservation)
    private readonly reservationRepo: Repository<Reservation>,
  ) {}

  async getStats(): Promise<AdminStatsResponseDto> {
    const [
      userRoleRows,
      userStatusRows,
      propertyStatusRows,
      inquiryStatusRows,
      appointmentStatusRows,
      reservationStatusRows,
    ] = await Promise.all([
      this.userRepo
        .createQueryBuilder('u')
        .innerJoin('u.role', 'r')
        .select('r.name', 'key')
        .addSelect('COUNT(*)', 'count')
        .where('u.deletedAt IS NULL')
        .groupBy('r.name')
        .getRawMany<GroupCountRow>(),
      this.userRepo
        .createQueryBuilder('u')
        .select('u.status', 'key')
        .addSelect('COUNT(*)', 'count')
        .where('u.deletedAt IS NULL')
        .groupBy('u.status')
        .getRawMany<GroupCountRow>(),
      this.propertyRepo
        .createQueryBuilder('p')
        .select('p.status', 'key')
        .addSelect('COUNT(*)', 'count')
        .where('p.deletedAt IS NULL')
        .groupBy('p.status')
        .getRawMany<GroupCountRow>(),
      this.inquiryRepo
        .createQueryBuilder('i')
        .select('i.status', 'key')
        .addSelect('COUNT(*)', 'count')
        .groupBy('i.status')
        .getRawMany<GroupCountRow>(),
      this.appointmentRepo
        .createQueryBuilder('a')
        .innerJoin('a.status', 's')
        .select('s.name', 'key')
        .addSelect('COUNT(*)', 'count')
        .groupBy('s.name')
        .getRawMany<GroupCountRow>(),
      this.reservationRepo
        .createQueryBuilder('r')
        .select('r.status', 'key')
        .addSelect('COUNT(*)', 'count')
        .groupBy('r.status')
        .getRawMany<GroupCountRow>(),
    ]);

    const usersByRole = aggregateByKeys(userRoleRows, USER_ROLES);
    const usersByStatus = aggregateByKeys(userStatusRows, USER_STATUSES);
    const properties = aggregateByKeys(propertyStatusRows, PROPERTY_STATUSES);
    const inquiries = aggregateByKeys(inquiryStatusRows, INQUIRY_STATUSES);
    const appointments = aggregateByKeys(
      appointmentStatusRows,
      APPOINTMENT_STATUSES,
    );
    const reservations = aggregateByKeys(
      reservationStatusRows,
      RESERVATION_STATUSES,
    );

    return {
      users: {
        total: usersByStatus.total,
        byRole: usersByRole.counts,
        byStatus: usersByStatus.counts,
      },
      properties: {
        total: properties.total,
        byStatus: properties.counts,
      },
      inquiries: {
        total: inquiries.total,
        byStatus: inquiries.counts,
      },
      appointments: {
        total: appointments.total,
        byStatus: appointments.counts,
      },
      reservations: {
        total: reservations.total,
        byStatus: reservations.counts,
      },
    };
  }
}
