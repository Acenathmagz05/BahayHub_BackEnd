import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  ErrorCode,
  initialsOf,
  PaginatedResult,
  slugify,
  UserStatus,
} from '../common';
import { DealType, PaymentRecordStatus } from '../deals/entities/payment-record.entity';
import { ReviewStatus } from '../verification/verification.enums';
import {
  AgentResponseDto,
  AgentReviewSummaryDto,
  QueryAgentsDto,
} from './dto/agent.dto';
import { AgentOverviewResponseDto } from './dto/agent-overview.dto';

const round2 = (n: number): number => Math.round(n * 100) / 100;
const today = (): string => new Date().toISOString().slice(0, 10);

interface AgentRow {
  id: string;
  first_name: string;
  last_name: string;
  photo_url: string | null;
  title: string | null;
  about: string | null;
  verified_at: Date | null;
  license_type: string | null;
  years_experience: number | null;
  areas_served: string | null;
  listing_areas: string | null;
  active_listings: number;
  closed_deals: number;
  rating: string | null;
  review_count: number;
  total_count?: number;
}

const AGENT_SELECT = `
  SELECT u."id", u."first_name", u."last_name", u."photo_url", u."title", u."about", u."verified_at",
         c."license_type", c."years_experience", c."areas_served",
         (SELECT string_agg(DISTINCT COALESCE(a."locality", regexp_replace(a."barangay", '\\s+Pob\\.$', '')), ', ')
            FROM "properties" p JOIN "addresses" a ON a."id" = p."address_id"
           WHERE p."agent_id" = u."id" AND p."deleted_at" IS NULL) AS "listing_areas",
         (SELECT COUNT(*)::int FROM "properties" p
           WHERE p."agent_id" = u."id" AND p."deleted_at" IS NULL
             AND p."moderation_status" = 'published' AND p."status" IN ('available', 'reserved')) AS "active_listings",
         (SELECT COUNT(*)::int FROM "payment_records" pr
           WHERE pr."agent_id" = u."id" AND pr."status" = 'paid') AS "closed_deals",
         (SELECT ROUND(AVG(r."rating")::numeric, 1) FROM "agent_reviews" r WHERE r."agent_id" = u."id") AS "rating",
         (SELECT COUNT(*)::int FROM "agent_reviews" r WHERE r."agent_id" = u."id") AS "review_count"
    FROM "users" u
    JOIN "roles" ro ON ro."id" = u."role_id"
    LEFT JOIN "agent_credentials" c ON c."user_id" = u."id"
   WHERE ro."name" = 'agent' AND u."status" = 'active' AND u."deleted_at" IS NULL`;

const ORDER_BY: Record<string, string> = {
  recommended:
    '(u."verified_at" IS NOT NULL) DESC, "rating" DESC NULLS LAST, "active_listings" DESC, u."id" ASC',
  rating: '"rating" DESC NULLS LAST, "review_count" DESC, u."id" ASC',
  listings: '"active_listings" DESC, u."id" ASC',
  name: 'u."first_name" ASC, u."last_name" ASC',
};

/** Public agent directory (Find an Agent, /agents/:slug, listing agent cards). */
@Injectable()
export class AgentsService {
  constructor(private readonly dataSource: DataSource) {}

  async findAll(query: QueryAgentsDto): Promise<PaginatedResult<AgentResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const params: unknown[] = [];
    let where = '';
    if (query.q) {
      params.push(`%${query.q.replace(/[%_\\]/g, '\\$&')}%`);
      where += ` AND ((u."first_name" || ' ' || u."last_name") ILIKE $${params.length} OR c."areas_served" ILIKE $${params.length})`;
    }
    if (query.verifiedOnly) {
      where += ' AND u."verified_at" IS NOT NULL';
    }
    params.push(limit, (page - 1) * limit);

    const rows = (await this.dataSource.query(
      `SELECT * FROM (${AGENT_SELECT}${where}) u
       ORDER BY ${ORDER_BY[query.sort ?? 'recommended'].replace(/u\."/g, '"')}
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    )) as AgentRow[];

    const [count] = (await this.dataSource.query(
      `SELECT COUNT(*)::int AS "total" FROM (${AGENT_SELECT}${where}) u`,
      params.slice(0, params.length - 2),
    )) as Array<{ total: number }>;
    const total = Number(count?.total ?? 0);

    return {
      data: rows.map((row) => this.toResponseDto(row)),
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  /** By numeric id or name slug ("anthony-adlawon"). */
  async findOne(idOrSlug: string): Promise<AgentResponseDto> {
    const rows = (await this.dataSource.query(AGENT_SELECT, [])) as AgentRow[];
    const row = /^\d+$/.test(idOrSlug)
      ? rows.find((item) => Number(item.id) === Number(idOrSlug))
      : rows.find(
          (item) =>
            slugify(`${item.first_name} ${item.last_name}`) === idOrSlug.toLowerCase(),
        );
    if (!row) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Agent not found',
      });
    }

    const dto = this.toResponseDto(row);
    const bars = (await this.dataSource.query(
      `SELECT "rating" AS "stars", COUNT(*)::int AS "count"
         FROM "agent_reviews" WHERE "agent_id" = $1 GROUP BY 1`,
      [row.id],
    )) as Array<{ stars: number; count: number }>;
    dto.ratingBars = [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: Number(bars.find((bar) => Number(bar.stars) === stars)?.count ?? 0),
    }));

    const reviews = (await this.dataSource.query(
      `SELECT "id", "author_label", "rating", "body", "deal_label", "created_at"
         FROM "agent_reviews" WHERE "agent_id" = $1
        ORDER BY "created_at" DESC LIMIT 20`,
      [row.id],
    )) as Array<{
      id: string;
      author_label: string;
      rating: number;
      body: string;
      deal_label: string | null;
      created_at: Date;
    }>;
    dto.reviews = reviews.map(
      (review): AgentReviewSummaryDto => ({
        id: Number(review.id),
        author: review.author_label,
        rating: Number(review.rating),
        text: review.body,
        deal: review.deal_label,
        date: new Date(review.created_at).toISOString().slice(0, 10),
      }),
    );
    return dto;
  }

  /**
   * Aggregated overview payload for the authenticated Agent Workspace.
   * Works for both active and pending agents so pending accounts can render
   * their "License under review" banner in a single round-trip.
   */
  async getMyOverview(agentId: number): Promise<AgentOverviewResponseDto> {
    const [agentRow] = (await this.dataSource.query(
      `SELECT u."id", u."first_name", u."last_name", u."email", u."phone",
              u."status", u."verified_at", u."photo_url", u."title", u."about"
         FROM "users" u
         JOIN "roles" ro ON ro."id" = u."role_id"
        WHERE u."id" = $1 AND ro."name" = 'agent' AND u."deleted_at" IS NULL`,
      [agentId],
    )) as Array<{
      id: string;
      first_name: string;
      last_name: string;
      email: string;
      phone: string | null;
      status: UserStatus;
      verified_at: Date | null;
      photo_url: string | null;
      title: string | null;
      about: string | null;
    }>;

    if (!agentRow) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Agent not found',
      });
    }

    const [
      credentialRows,
      attentionRows,
      earningsRows,
      weeklyRows,
      metricsRows,
      recentDealRows,
      recentActivityRows,
    ] = await Promise.all([
      this.dataSource.query(
        `SELECT c."status", c."prc_license_no", c."expiry_date", c."rejection_reason",
                (SELECT COUNT(*)::int FROM "agent_documents" d WHERE d."credential_id" = c."id") AS "documents_count"
           FROM "agent_credentials" c
          WHERE c."user_id" = $1`,
        [agentId],
      ) as Promise<
        Array<{
          status: ReviewStatus;
          prc_license_no: string;
          expiry_date: Date | string;
          rejection_reason: string | null;
          documents_count: number;
        }>
      >,
      this.dataSource.query(
        `SELECT
           (SELECT COUNT(*)::int
              FROM "inquiries" i
              JOIN "properties" p ON p."id" = i."property_id"
             WHERE (p."agent_id" = $1 OR i."assigned_agent_id" = $1)
               AND i."status" <> 'closed') AS "open_inquiries",
           (SELECT COUNT(*)::int
              FROM "messages" m
              JOIN "conversations" c ON c."id" = m."conversation_id"
             WHERE (c."user_a_id" = $1 OR c."user_b_id" = $1)
               AND m."sender_id" <> $1
               AND m."read_at" IS NULL) AS "unread_messages",
           (SELECT COUNT(*)::int
              FROM "appointments" a
              JOIN "properties" p ON p."id" = a."property_id"
              JOIN "appointment_status" s ON s."id" = a."status_id"
             WHERE p."agent_id" = $1
               AND s."name" = 'pending') AS "pending_appointments",
           (SELECT COUNT(*)::int
              FROM "offers" o
              JOIN "properties" p ON p."id" = o."property_id"
             WHERE p."agent_id" = $1
               AND o."status" = 'pending') AS "pending_offers",
           (SELECT COUNT(*)::int
              FROM "payment_records" pr
             WHERE pr."agent_id" = $1
               AND pr."status" = 'pending') AS "pending_deals"`,
        [agentId],
      ) as Promise<
        Array<{
          open_inquiries: number;
          unread_messages: number;
          pending_appointments: number;
          pending_offers: number;
          pending_deals: number;
        }>
      >,
      this.dataSource.query(
        `SELECT COALESCE(SUM(pr."commission") FILTER (WHERE pr."status" = 'paid'), 0) AS "commission_earned",
                COALESCE(SUM(pr."commission") FILTER (WHERE pr."status" = 'pending'), 0) AS "commission_pending",
                COALESCE(SUM(pr."amount") FILTER (WHERE pr."status" = 'paid'), 0) AS "paid_sales",
                COUNT(*)::int AS "deals_recorded"
           FROM "payment_records" pr
          WHERE pr."agent_id" = $1`,
        [agentId],
      ) as Promise<
        Array<{
          commission_earned: string | number;
          commission_pending: string | number;
          paid_sales: string | number;
          deals_recorded: number;
        }>
      >,
      this.dataSource.query(
        `WITH weeks AS (
           SELECT generate_series(date_trunc('week', now()) - interval '7 weeks',
                                  date_trunc('week', now()), interval '1 week')::date AS "week_start"
         )
         SELECT w."week_start", COALESCE(SUM(pr."amount"), 0) AS "amount", COUNT(pr."id")::int AS "count"
           FROM weeks w
           LEFT JOIN "payment_records" pr
             ON date_trunc('week', pr."record_date")::date = w."week_start"
            AND pr."status" = 'paid'
            AND pr."agent_id" = $1
          GROUP BY 1 ORDER BY 1`,
        [agentId],
      ) as Promise<Array<{ week_start: Date | string; amount: string | number; count: number }>>,
      this.dataSource.query(
        `SELECT
           (SELECT COUNT(*)::int FROM "properties" p
             WHERE p."agent_id" = $1 AND p."deleted_at" IS NULL
               AND p."moderation_status" = 'published'
               AND p."status" IN ('available', 'reserved')) AS "active_listings",
           (SELECT COUNT(*)::int FROM "properties" p
             WHERE p."agent_id" = $1 AND p."deleted_at" IS NULL
               AND p."moderation_status" = 'draft') AS "draft_listings",
           (SELECT COUNT(*)::int FROM "properties" p
             WHERE p."agent_id" = $1 AND p."deleted_at" IS NULL
               AND p."moderation_status" = 'awaiting_review') AS "awaiting_review_listings",
           (SELECT COUNT(*)::int FROM "payment_records" pr
             WHERE pr."agent_id" = $1 AND pr."status" = 'paid') AS "closed_deals",
           (SELECT ROUND(AVG(r."rating")::numeric, 1) FROM "agent_reviews" r
             WHERE r."agent_id" = $1) AS "rating",
           (SELECT COUNT(*)::int FROM "agent_reviews" r
             WHERE r."agent_id" = $1) AS "review_count"`,
        [agentId],
      ) as Promise<
        Array<{
          active_listings: number;
          draft_listings: number;
          awaiting_review_listings: number;
          closed_deals: number;
          rating: string | number | null;
          review_count: number;
        }>
      >,
      this.dataSource.query(
        `SELECT pr."id", pr."reference", pr."record_date", pr."deal_type",
                pr."client_name", pr."property_id", pr."property_title", pr."location",
                pr."amount", pr."commission", pr."status", pr."is_demo", pr."created_at"
           FROM "payment_records" pr
          WHERE pr."agent_id" = $1
          ORDER BY pr."record_date" DESC, pr."id" DESC
          LIMIT 5`,
        [agentId],
      ) as Promise<
        Array<{
          id: string;
          reference: string;
          record_date: Date | string;
          deal_type: DealType;
          client_name: string;
          property_id: string | null;
          property_title: string;
          location: string;
          amount: string | number;
          commission: string | number;
          status: PaymentRecordStatus;
          is_demo: boolean;
          created_at: Date;
        }>
      >,
      this.dataSource.query(
        `SELECT n."id", n."type", n."title", n."body", n."link", n."read_at", n."created_at"
           FROM "notifications" n
          WHERE n."user_id" = $1
          ORDER BY n."created_at" DESC, n."id" DESC
          LIMIT 10`,
        [agentId],
      ) as Promise<
        Array<{
          id: string;
          type: string;
          title: string;
          body: string;
          link: string | null;
          read_at: Date | null;
          created_at: Date;
        }>
      >,
    ]);

    const fullName = `${agentRow.first_name} ${agentRow.last_name}`.trim();
    const prcVerified = agentRow.verified_at !== null;
    const cred = credentialRows[0];
    const expiryDate = cred
      ? cred.expiry_date instanceof Date
        ? cred.expiry_date.toISOString().slice(0, 10)
        : String(cred.expiry_date).slice(0, 10)
      : null;

    const verification = cred && expiryDate
      ? {
          status: cred.status,
          prcLicenseNo: cred.prc_license_no,
          expiryDate,
          expired: expiryDate < today(),
          rejectionReason: cred.rejection_reason,
          documentsCount: Number(cred.documents_count ?? 0),
        }
      : null;

    const attention = attentionRows[0];
    const earnings = earningsRows[0];
    const metrics = metricsRows[0];

    return {
      agent: {
        id: Number(agentRow.id),
        slug: slugify(fullName),
        firstName: agentRow.first_name,
        lastName: agentRow.last_name,
        name: fullName,
        email: agentRow.email,
        phone: agentRow.phone,
        status: agentRow.status,
        prcVerified,
        photoUrl: agentRow.photo_url,
        title: agentRow.title,
        about: agentRow.about,
      },
      verification,
      needsAttention: {
        openInquiries: Number(attention?.open_inquiries ?? 0),
        unreadMessages: Number(attention?.unread_messages ?? 0),
        pendingAppointments: Number(attention?.pending_appointments ?? 0),
        pendingOffers: Number(attention?.pending_offers ?? 0),
        pendingDeals: Number(attention?.pending_deals ?? 0),
        licenseUnverified:
          !prcVerified ||
          agentRow.status === UserStatus.PENDING ||
          (verification !== null && verification.status !== ReviewStatus.VERIFIED),
      },
      earnings: {
        commissionEarned: round2(Number(earnings?.commission_earned ?? 0)),
        commissionPending: round2(Number(earnings?.commission_pending ?? 0)),
        paidSales: round2(Number(earnings?.paid_sales ?? 0)),
        dealsRecorded: Number(earnings?.deals_recorded ?? 0),
        weekly: weeklyRows.map((row) => ({
          weekStart:
            row.week_start instanceof Date
              ? row.week_start.toISOString().slice(0, 10)
              : String(row.week_start).slice(0, 10),
          amount: round2(Number(row.amount ?? 0)),
          count: Number(row.count ?? 0),
        })),
      },
      metrics: {
        activeListings: Number(metrics?.active_listings ?? 0),
        draftListings: Number(metrics?.draft_listings ?? 0),
        awaitingReviewListings: Number(metrics?.awaiting_review_listings ?? 0),
        closedDeals: Number(metrics?.closed_deals ?? 0),
        rating: metrics?.rating === null || metrics?.rating === undefined ? 0 : Number(metrics.rating),
        reviewCount: Number(metrics?.review_count ?? 0),
      },
      recentDeals: recentDealRows.map((row) => ({
        id: Number(row.id),
        reference: row.reference,
        recordDate:
          row.record_date instanceof Date
            ? row.record_date.toISOString().slice(0, 10)
            : String(row.record_date).slice(0, 10),
        dealType: row.deal_type,
        clientName: row.client_name,
        propertyId: row.property_id === null ? null : Number(row.property_id),
        propertyTitle: row.property_title,
        location: row.location,
        amount: round2(Number(row.amount ?? 0)),
        commission: round2(Number(row.commission ?? 0)),
        status: row.status,
        isDemo: Boolean(row.is_demo),
        createdAt: row.created_at,
      })),
      recentActivity: recentActivityRows.map((row) => ({
        id: Number(row.id),
        type: row.type,
        title: row.title,
        body: row.body,
        link: row.link,
        readAt: row.read_at,
        createdAt: row.created_at,
      })),
    };
  }

  private toResponseDto(row: AgentRow): AgentResponseDto {
    const name = `${row.first_name} ${row.last_name}`.trim();
    const licenseType = row.license_type ?? 'Agent';
    const areas = (row.areas_served || row.listing_areas || '')
      .split(',')
      .map((area) => area.trim())
      .filter(Boolean);
    const years = Number(row.years_experience ?? 0);
    return {
      id: Number(row.id),
      slug: slugify(name),
      firstName: row.first_name,
      lastName: row.last_name,
      name,
      initials: initialsOf(name),
      photoUrl: row.photo_url,
      title: row.title || `${licenseType} · Butuan City`,
      about:
        row.about ||
        `${licenseType} serving ${areas.slice(0, 3).join(', ') || 'Butuan City'}${years ? ` for ${years} years` : ''}. Helps buyers and renters find, view and close on homes across Butuan City.`,
      prcVerified: row.verified_at !== null,
      licenseType,
      yearsExperience: years,
      areasServed: areas,
      activeListings: Number(row.active_listings ?? 0),
      closedDeals: Number(row.closed_deals ?? 0),
      rating: row.rating === null ? 0 : Number(row.rating),
      reviewCount: Number(row.review_count ?? 0),
    };
  }
}
