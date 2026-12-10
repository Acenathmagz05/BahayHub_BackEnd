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
import { AdminAnalyticsResponseDto } from './dto/admin-analytics-response.dto';
import { AdminStatsResponseDto } from './dto/admin-stats-response.dto';

interface GroupCountRow {
  key: string;
  count: string | number;
}

const USER_ROLES = [Role.ADMIN, Role.AGENT, Role.CLIENT] as const;
const USER_STATUSES = [
  UserStatus.ACTIVE,
  UserStatus.PENDING,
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
  ReservationStatus.DECLINED,
  ReservationStatus.CANCELLED,
  ReservationStatus.EXPIRED,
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

  /**
   * Admin overview extras: waiting queues and the Analytics charts
   * (listings per location, requests per week, listings per type).
   */
  async getAnalytics(): Promise<AdminAnalyticsResponseDto> {
    const ds = this.userRepo.manager;
    const [queues] = (await ds.query(
      `SELECT
         (SELECT COUNT(*)::int FROM "agent_credentials" WHERE "status" = 'pending_review') AS "prcToReview",
         (SELECT COUNT(*)::int FROM "buyer_id_checks" WHERE "status" = 'pending_review') AS "buyerIdsToReview",
         (SELECT COUNT(*)::int FROM "properties" WHERE "moderation_status" = 'awaiting_review' AND "deleted_at" IS NULL) AS "listingsAwaitingReview",
         (SELECT COUNT(*)::int FROM "inquiries" WHERE "routing_status" <> 'resolved') AS "openClientRequests",
         (SELECT COUNT(*)::int FROM "inquiries" WHERE "assigned_agent_id" IS NULL AND "routing_status" = 'new') AS "unassignedRequests",
         (SELECT COUNT(*)::int FROM "payment_records" WHERE "status" = 'pending') AS "paymentsPending",
         (SELECT COUNT(*)::int FROM "offers" WHERE "status" IN ('pending', 'countered')) AS "openOffers",
         (SELECT COUNT(*)::int FROM "reservations_logs" WHERE "status" = 'pending' AND "expires_at" > now()) AS "pendingReservations"`,
    )) as Array<Record<string, number>>;

    const listingsByLocation = (await ds.query(
      `SELECT COALESCE(a."locality", regexp_replace(a."barangay", '\\s+Pob\\.$', '')) AS "label",
              COUNT(*)::int AS "count"
         FROM "properties" p JOIN "addresses" a ON a."id" = p."address_id"
        WHERE p."deleted_at" IS NULL AND p."moderation_status" = 'published'
        GROUP BY 1 ORDER BY 2 DESC, 1 ASC`,
    )) as Array<{ label: string; count: number }>;

    const listingsByType = (await ds.query(
      `SELECT t."name" AS "label", COUNT(p."id")::int AS "count"
         FROM "property_types" t
         LEFT JOIN "properties" p ON p."type_id" = t."id"
              AND p."deleted_at" IS NULL AND p."moderation_status" = 'published'
        GROUP BY 1 ORDER BY 2 DESC, 1 ASC`,
    )) as Array<{ label: string; count: number }>;

    const requestsPerWeek = (await ds.query(
      `WITH weeks AS (
         SELECT generate_series(date_trunc('week', now()) - interval '7 weeks',
                                date_trunc('week', now()), interval '1 week') AS "week_start"
       )
       SELECT w."week_start"::date AS "weekStart",
              (SELECT COUNT(*)::int FROM "inquiries" i
                WHERE i."created_at" >= w."week_start" AND i."created_at" < w."week_start" + interval '1 week') AS "inquiries",
              (SELECT COUNT(*)::int FROM "appointments" ap
                WHERE ap."created_at" >= w."week_start" AND ap."created_at" < w."week_start" + interval '1 week') AS "viewings",
              (SELECT COUNT(*)::int FROM "reservations_logs" r
                WHERE r."created_at" >= w."week_start" AND r."created_at" < w."week_start" + interval '1 week') AS "reservations"
         FROM weeks w ORDER BY 1`,
    )) as Array<{ weekStart: Date | string; inquiries: number; viewings: number; reservations: number }>;

    return {
      queues: {
        prcToReview: Number(queues.prcToReview),
        buyerIdsToReview: Number(queues.buyerIdsToReview),
        listingsAwaitingReview: Number(queues.listingsAwaitingReview),
        openClientRequests: Number(queues.openClientRequests),
        unassignedRequests: Number(queues.unassignedRequests),
        paymentsPending: Number(queues.paymentsPending),
        openOffers: Number(queues.openOffers),
        pendingReservations: Number(queues.pendingReservations),
      },
      listingsByLocation: listingsByLocation.map((row) => ({
        label: row.label,
        count: Number(row.count),
      })),
      listingsByType: listingsByType.map((row) => ({
        label: row.label,
        count: Number(row.count),
      })),
      requestsPerWeek: requestsPerWeek.map((row) => ({
        weekStart: new Date(row.weekStart).toISOString().slice(0, 10),
        inquiries: Number(row.inquiries),
        viewings: Number(row.viewings),
        reservations: Number(row.reservations),
      })),
    };
  }
}
