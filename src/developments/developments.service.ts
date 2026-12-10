import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ActivityService } from '../activity/activity.service';
import {
  ErrorCode,
  isPostgresErrorCode,
  PaginatedResult,
  RequestUser,
  slugify,
} from '../common';
import { Address } from '../properties/entities/address.entity';
import { displayLocation } from '../properties/properties.service';
import { TurnoverStage } from '../properties/enums/property.enum';
import {
  CreateDevelopmentDto,
  DevelopmentResponseDto,
  DevelopmentsSummaryDto,
  QueryDevelopmentsDto,
  UpdateDevelopmentDto,
} from './dto/development.dto';
import { Development } from './entities/development.entity';

@Injectable()
export class DevelopmentsService {
  constructor(
    @InjectRepository(Development)
    private readonly developmentsRepository: Repository<Development>,
    private readonly dataSource: DataSource,
    private readonly activity: ActivityService,
  ) {}

  async findAll(
    query: QueryDevelopmentsDto,
  ): Promise<PaginatedResult<DevelopmentResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const qb = this.developmentsRepository
      .createQueryBuilder('development')
      .leftJoinAndSelect('development.address', 'address')
      .orderBy('development.createdAt', 'ASC')
      .addOrderBy('development.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.stage !== undefined) {
      qb.andWhere('development.stage = :stage', { stage: query.stage });
    }
    const [items, total] = await qb.getManyAndCount();
    const listed = await this.countListedUnits(items.map((item) => item.id));

    return {
      data: items.map((item) => this.toResponseDto(item, listed.get(item.id) ?? 0)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        summary: await this.summary(),
      },
    };
  }

  async summary(): Promise<DevelopmentsSummaryDto> {
    const [row] = (await this.dataSource.query(
      `SELECT COUNT(*)::int AS "projects",
              COALESCE(SUM("units_total"), 0)::int AS "totalUnits",
              MIN("price_from") AS "startingPrice",
              COUNT(*) FILTER (WHERE "stage" = $1)::int AS "readyForOccupancy"
         FROM "developments"`,
      [TurnoverStage.READY_FOR_OCCUPANCY],
    )) as Array<Record<string, string | number | null>>;
    return {
      projects: Number(row.projects ?? 0),
      totalUnits: Number(row.totalUnits ?? 0),
      startingPrice: row.startingPrice === null ? null : Number(row.startingPrice),
      readyForOccupancy: Number(row.readyForOccupancy ?? 0),
    };
  }

  async findOne(idOrSlug: string): Promise<DevelopmentResponseDto> {
    const development = await this.findOrFail(idOrSlug);
    const listed = await this.countListedUnits([development.id]);
    return this.toResponseDto(development, listed.get(development.id) ?? 0);
  }

  async create(
    dto: CreateDevelopmentDto,
    admin: RequestUser,
  ): Promise<DevelopmentResponseDto> {
    let id: number;
    try {
      id = await this.dataSource.transaction(async (manager) => {
        const address = await manager.getRepository(Address).save(
          manager.getRepository(Address).create({
            street: dto.address.street,
            barangay: dto.address.barangay,
            locality:
              dto.address.locality ?? dto.address.barangay.replace(/\s+Pob\.$/, ''),
            city: dto.address.city,
            province: dto.address.province,
            postalCode: dto.address.postalCode ?? '8600',
            country: dto.address.country ?? 'Philippines',
          }),
        );
        const repo = manager.getRepository(Development);
        const saved = await repo.save(
          repo.create({
            slug: slugify(dto.name),
            name: dto.name,
            developerName: dto.developerName,
            projectType: dto.projectType,
            stage: dto.stage,
            priceFrom: dto.priceFrom ?? null,
            unitsTotal: dto.unitsTotal,
            phaseLabel: dto.phaseLabel ?? null,
            completionLabel: dto.completionLabel ?? null,
            highlights: dto.highlights ?? null,
            description: dto.description ?? null,
            imageUrl: dto.imageUrl ?? null,
            featured: dto.featured ?? false,
            addressId: address.id,
          }),
        );
        return saved.id;
      });
    } catch (error) {
      throw this.mapUniqueViolation(error);
    }
    await this.activity.log(
      admin.id,
      'listings',
      'development.created',
      `Development "${dto.name}" added`,
      '/new-developments',
    );
    return this.findOne(String(id));
  }

  async update(
    id: number,
    dto: UpdateDevelopmentDto,
  ): Promise<DevelopmentResponseDto> {
    const development = await this.findOrFail(String(id));
    try {
      await this.dataSource.transaction(async (manager) => {
        if (dto.address) {
          const address = development.address;
          if (dto.address.street !== undefined) address.street = dto.address.street;
          if (dto.address.barangay !== undefined) address.barangay = dto.address.barangay;
          if (dto.address.locality !== undefined) address.locality = dto.address.locality;
          await manager.getRepository(Address).save(address);
        }
        if (dto.name !== undefined) {
          development.name = dto.name;
          development.slug = slugify(dto.name);
        }
        if (dto.developerName !== undefined) development.developerName = dto.developerName;
        if (dto.projectType !== undefined) development.projectType = dto.projectType;
        if (dto.stage !== undefined) development.stage = dto.stage;
        if (dto.priceFrom !== undefined) development.priceFrom = dto.priceFrom;
        if (dto.unitsTotal !== undefined) development.unitsTotal = dto.unitsTotal;
        if (dto.phaseLabel !== undefined) development.phaseLabel = dto.phaseLabel;
        if (dto.completionLabel !== undefined) development.completionLabel = dto.completionLabel;
        if (dto.highlights !== undefined) development.highlights = dto.highlights;
        if (dto.imageUrl !== undefined) development.imageUrl = dto.imageUrl;
        if (dto.description !== undefined) development.description = dto.description;
        if (dto.featured !== undefined) development.featured = dto.featured;
        const { address: _address, ...columns } = development;
        await manager.getRepository(Development).save(columns as Development);
      });
    } catch (error) {
      throw this.mapUniqueViolation(error);
    }
    return this.findOne(String(id));
  }

  async remove(id: number, admin: RequestUser): Promise<void> {
    const development = await this.findOrFail(String(id));
    const [usage] = (await this.dataSource.query(
      'SELECT COUNT(*)::int AS "count" FROM "properties" WHERE "development_id" = $1',
      [id],
    )) as Array<{ count: number }>;
    if (Number(usage.count) > 0) {
      throw new ConflictException({
        code: ErrorCode.CONFLICT,
        message: `This project still has ${usage.count} listing(s). Move or delete them first.`,
      });
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(Development).delete({ id });
      await manager.getRepository(Address).delete({ id: development.addressId });
    });
    await this.activity.log(
      admin.id,
      'listings',
      'development.deleted',
      `Development "${development.name}" removed`,
    );
  }

  private async findOrFail(idOrSlug: string): Promise<Development> {
    const where = /^\d+$/.test(idOrSlug)
      ? { id: Number(idOrSlug) }
      : { slug: idOrSlug.toLowerCase() };
    const development = await this.developmentsRepository.findOne({
      where,
      relations: { address: true },
    });
    if (!development) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Development not found',
      });
    }
    return development;
  }

  private async countListedUnits(ids: number[]): Promise<Map<number, number>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = (await this.dataSource.query(
      `SELECT "development_id" AS "id", COUNT(*)::int AS "count"
         FROM "properties"
        WHERE "development_id" = ANY($1::bigint[])
          AND "deleted_at" IS NULL AND "moderation_status" = 'published'
        GROUP BY 1`,
      [ids],
    )) as Array<{ id: string; count: number }>;
    return new Map(rows.map((row) => [Number(row.id), Number(row.count)]));
  }

  private mapUniqueViolation(error: unknown): unknown {
    if (isPostgresErrorCode(error, '23505')) {
      return new ConflictException({
        code: ErrorCode.CONFLICT,
        message: 'A development with this name already exists',
        details: [{ field: 'name', message: 'A development with this name already exists' }],
      });
    }
    return error;
  }

  private toResponseDto(
    development: Development,
    listedUnits: number,
  ): DevelopmentResponseDto {
    return {
      id: development.id,
      slug: development.slug,
      name: development.name,
      developerName: development.developerName,
      projectType: development.projectType,
      stage: development.stage,
      priceFrom: development.priceFrom,
      unitsTotal: development.unitsTotal,
      phaseLabel: development.phaseLabel,
      completionLabel: development.completionLabel,
      highlights: (development.highlights ?? '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      description: development.description,
      imageUrl: development.imageUrl,
      featured: development.featured,
      location: displayLocation(development.address),
      address: {
        street: development.address.street,
        barangay: development.address.barangay,
        locality: development.address.locality,
        city: development.address.city,
      },
      listedUnits,
    };
  }
}
