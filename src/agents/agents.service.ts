import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ErrorCode, initialsOf, PaginatedResult, slugify } from '../common';
import {
  AgentResponseDto,
  AgentReviewSummaryDto,
  QueryAgentsDto,
} from './dto/agent.dto';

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
