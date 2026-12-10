import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, In, Repository } from 'typeorm';
import { ActivityService } from '../activity/activity.service';
import { Amenity } from '../amenities/entities/amenity.entity';
import {
  ErrorCode,
  initialsOf,
  PaginatedResult,
  RequestUser,
  Role,
  slugify,
  UserStatus,
} from '../common';
import { Development } from '../developments/entities/development.entity';
import { Favorite } from '../favorites/entities/favorite.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { PropertyType } from '../property-types/entities/property-type.entity';
import { User } from '../users/entities/user.entity';
import { CreatePropertyDto } from './dto/create-property.dto';
import { ModeratePropertyDto } from './dto/moderate-property.dto';
import {
  LocationCountDto,
  PropertyAgentResponseDto,
  PropertyResponseDto,
  PropertyStatsResponseDto,
} from './dto/property-response.dto';
import { QueryMyPropertiesDto } from './dto/query-my-properties.dto';
import {
  QueryPropertiesDto,
  QueryReviewQueueDto,
} from './dto/query-properties.dto';
import { UpdatePropertyAmenitiesDto } from './dto/update-property-amenities.dto';
import { UpdatePropertyStatusDto } from './dto/update-property-status.dto';
import { UpdatePropertyDto } from './dto/update-property.dto';
import { Address } from './entities/address.entity';
import { Property } from './entities/property.entity';
import {
  ListingType,
  ModerationStatus,
  PropertySort,
  PropertyStatus,
} from './enums/property.enum';

const ALLOWED_STATUS_TRANSITIONS: Record<PropertyStatus, PropertyStatus[]> = {
  [PropertyStatus.AVAILABLE]: [
    PropertyStatus.RESERVED,
    PropertyStatus.SOLD,
    PropertyStatus.RENTED,
  ],
  [PropertyStatus.RESERVED]: [
    PropertyStatus.AVAILABLE,
    PropertyStatus.SOLD,
    PropertyStatus.RENTED,
  ],
  [PropertyStatus.SOLD]: [],
  [PropertyStatus.RENTED]: [],
};

/** Statuses that public search shows by default (reserved shows a badge). */
const DEFAULT_PUBLIC_STATUSES = [
  PropertyStatus.AVAILABLE,
  PropertyStatus.RESERVED,
];

/** Agents may resubmit from these states; editing sends the listing back to review. */
const RESUBMIT_STATES = [
  ModerationStatus.DRAFT,
  ModerationStatus.NEEDS_REVISION,
  ModerationStatus.REJECTED,
];

type PropertyQb = ReturnType<Repository<Property>['createQueryBuilder']>;

function validationError(field: string, message: string): BadRequestException {
  return new BadRequestException({
    code: ErrorCode.VALIDATION_ERROR,
    message: 'Validation failed',
    details: [{ field, message }],
  });
}

/** Display location: the locality, or the barangay without "Pob.". */
export function displayLocation(address: Address | null | undefined): string {
  if (!address) {
    return 'Butuan City';
  }
  return (
    address.locality ??
    address.barangay?.replace(/\s+Pob\.$/, '') ??
    address.city
  );
}

@Injectable()
export class PropertiesService {
  constructor(
    @InjectRepository(Property)
    private readonly propertiesRepository: Repository<Property>,
    @InjectRepository(PropertyType)
    private readonly propertyTypesRepository: Repository<PropertyType>,
    @InjectRepository(Amenity)
    private readonly amenitiesRepository: Repository<Amenity>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Favorite)
    private readonly favoritesRepository: Repository<Favorite>,
    @InjectRepository(Development)
    private readonly developmentsRepository: Repository<Development>,
    private readonly dataSource: DataSource,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
  ) {}

  // ----------------------------------------------------------------- search

  async findAll(
    query: QueryPropertiesDto,
    currentUser?: RequestUser,
  ): Promise<PaginatedResult<PropertyResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    this.assertRange(query.minPrice, query.maxPrice, 'minPrice', 'maxPrice');
    this.assertRange(query.bedrooms, query.maxBedrooms, 'bedrooms', 'maxBedrooms');
    this.assertRange(
      query.minFloorArea,
      query.maxFloorArea,
      'minFloorArea',
      'maxFloorArea',
    );

    const parsedAmenityIds = this.parseAmenityIds(query.amenityIds);
    const statuses = query.status
      ? (query.status.split(',') as PropertyStatus[])
      : DEFAULT_PUBLIC_STATUSES;

    const qb = this.baseQuery()
      .andWhere('property.moderationStatus = :published', {
        published: ModerationStatus.PUBLISHED,
      })
      .andWhere('property.status IN (:...statuses)', { statuses });

    if (query.q !== undefined && query.q.length > 0) {
      const qLike = `%${query.q.replace(/[%_\\]/g, '\\$&')}%`;
      qb.andWhere(
        new Brackets((sub: PropertyQb) => {
          sub
            .where(
              `to_tsvector('english', coalesce(property.title, '') || ' ' || coalesce(property.description, '')) @@ plainto_tsquery('english', :q)`,
              { q: query.q },
            )
            .orWhere('property.title ILIKE :qLike', { qLike })
            .orWhere('address.locality ILIKE :qLike', { qLike })
            .orWhere('address.barangay ILIKE :qLike', { qLike })
            .orWhere('address.street ILIKE :qLike', { qLike })
            .orWhere('type.name ILIKE :qLike', { qLike })
            .orWhere(
              `EXISTS (SELECT 1 FROM "property_amenities" pa2 JOIN "amenities" a2 ON a2."id" = pa2."amenity_id"
                        WHERE pa2."property_id" = property.id AND a2."name" ILIKE :qLike)`,
              { qLike },
            );
        }),
      );
    }

    if (query.listingType !== undefined) {
      qb.andWhere('property.listingType = :listingType', {
        listingType: query.listingType,
      });
    }
    if (query.typeId !== undefined) {
      qb.andWhere('property.typeId = :typeId', { typeId: query.typeId });
    }
    if (query.type !== undefined && query.type.length > 0 && query.type !== 'all') {
      qb.andWhere('(type.key = :typeName OR type.name = :typeName)', {
        typeName: query.type,
      });
    }
    if (query.location !== undefined && query.location.length > 0 && query.location !== 'all') {
      qb.andWhere(
        `COALESCE(address.locality, regexp_replace(address.barangay, '\\s+Pob\\.$', '')) = :location`,
        { location: query.location },
      );
    }
    if (query.barangay !== undefined && query.barangay.length > 0) {
      qb.andWhere(
        `(address.barangay = :barangay OR regexp_replace(address.barangay, '\\s+Pob\\.$', '') = :barangay)`,
        { barangay: query.barangay },
      );
    }
    if (query.minPrice !== undefined) {
      qb.andWhere('property.price >= :minPrice', { minPrice: query.minPrice });
    }
    if (query.maxPrice !== undefined) {
      qb.andWhere('property.price <= :maxPrice', { maxPrice: query.maxPrice });
    }
    if (query.bedrooms !== undefined) {
      qb.andWhere('property.bedrooms >= :bedrooms', { bedrooms: query.bedrooms });
    }
    if (query.maxBedrooms !== undefined) {
      qb.andWhere('property.bedrooms <= :maxBedrooms', {
        maxBedrooms: query.maxBedrooms,
      });
    }
    if (query.bathrooms !== undefined) {
      qb.andWhere('property.bathrooms >= :bathrooms', {
        bathrooms: query.bathrooms,
      });
    }
    if (query.minFloorArea !== undefined) {
      qb.andWhere('property.floorAreaSqm >= :minFloorArea', {
        minFloorArea: query.minFloorArea,
      });
    }
    if (query.maxFloorArea !== undefined) {
      qb.andWhere('property.floorAreaSqm <= :maxFloorArea', {
        maxFloorArea: query.maxFloorArea,
      });
    }
    if (query.turnoverStage !== undefined) {
      qb.andWhere('property.turnoverStage IN (:...stages)', {
        stages: query.turnoverStage.split(','),
      });
    }
    if (query.maxHoaPerSqm !== undefined) {
      qb.andWhere(
        '(property.hoaDuesPerSqm IS NULL OR property.hoaDuesPerSqm <= :maxHoa)',
        { maxHoa: query.maxHoaPerSqm },
      );
    }
    if (query.developmentId !== undefined) {
      qb.andWhere('property.developmentId = :developmentId', {
        developmentId: query.developmentId,
      });
    }
    if (query.isNewDevelopment !== undefined) {
      qb.andWhere(
        query.isNewDevelopment
          ? '(property.isNewDevelopment = true OR property.developmentId IS NOT NULL)'
          : '(property.isNewDevelopment = false AND property.developmentId IS NULL)',
      );
    }
    if (query.agentId !== undefined) {
      qb.andWhere('property.agentId = :agentId', { agentId: query.agentId });
    }
    if (parsedAmenityIds.length > 0) {
      qb.andWhere(
        `EXISTS (
          SELECT 1
          FROM "property_amenities" pa
          WHERE pa."property_id" = property.id
            AND pa."amenity_id" IN (:...amenityIds)
          GROUP BY pa."property_id"
          HAVING COUNT(DISTINCT pa."amenity_id") = :amenityCount
        )`,
        { amenityIds: parsedAmenityIds, amenityCount: parsedAmenityIds.length },
      );
    }

    this.applySort(qb, query.sort ?? PropertySort.NEWEST);
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    const favoriteIds = await this.getFavoritePropertyIds(
      currentUser?.id,
      items.map((item) => item.id),
    );

    return {
      data: items.map((item) =>
        this.toResponseDto(item, {
          isFavorite: favoriteIds.has(item.id),
          includeAgentPhone: Boolean(currentUser),
          includeOwnerFields: this.isOwnerOrAdmin(item, currentUser),
        }),
      ),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findMine(
    query: QueryMyPropertiesDto,
    currentUser: RequestUser,
  ): Promise<PaginatedResult<PropertyResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    const qb = this.baseQuery()
      .where('property.agentId = :agentId', { agentId: currentUser.id })
      .orderBy('property.createdAt', 'DESC')
      .addOrderBy('property.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    const inquiryCounts = await this.countInquiries(items.map((item) => item.id));

    return {
      data: items.map((item) => {
        const dto = this.toResponseDto(item, {
          isFavorite: false,
          includeAgentPhone: true,
          includeOwnerFields: true,
        });
        dto.inquiryCount = inquiryCounts.get(item.id) ?? 0;
        return dto;
      }),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  /** Admin listing review queue (default: awaiting review, oldest first). */
  async findReviewQueue(
    query: QueryReviewQueueDto,
  ): Promise<PaginatedResult<PropertyResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const status = query.moderationStatus ?? ModerationStatus.AWAITING_REVIEW;

    const qb = this.baseQuery()
      .where('property.moderationStatus = :status', { status })
      .orderBy('property.updatedAt', 'ASC')
      .addOrderBy('property.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return {
      data: items.map((item) =>
        this.toResponseDto(item, {
          isFavorite: false,
          includeAgentPhone: true,
          includeOwnerFields: true,
        }),
      ),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  /** Accepts the numeric id or the slug. */
  async findOne(
    idOrSlug: string | number,
    currentUser?: RequestUser,
    countView = false,
  ): Promise<PropertyResponseDto> {
    const property = await this.findPropertyWithRelationsOrFail(idOrSlug);
    const ownerView = this.isOwnerOrAdmin(property, currentUser);

    if (property.moderationStatus !== ModerationStatus.PUBLISHED && !ownerView) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Property not found',
      });
    }

    const favoriteIds = await this.getFavoritePropertyIds(currentUser?.id, [
      property.id,
    ]);
    const dto = this.toResponseDto(property, {
      isFavorite: favoriteIds.has(property.id),
      includeAgentPhone: Boolean(currentUser),
      includeOwnerFields: ownerView,
    });
    dto.canReserve = await this.computeCanReserve(property, currentUser);

    if (countView && !ownerView) {
      await this.propertiesRepository.increment({ id: property.id }, 'viewCount', 1);
    }
    return dto;
  }

  // ------------------------------------------------------------------ stats

  /** Hero statistics on Browse and Commercial (replaces placeholder numbers). */
  async stats(): Promise<PropertyStatsResponseDto> {
    const [row] = (await this.dataSource.query(
      `SELECT
         COUNT(*)::int AS "activeListings",
         COUNT(*) FILTER (WHERE p."listing_type" = 'sale')::int AS "forSale",
         COUNT(*) FILTER (WHERE p."listing_type" = 'rent')::int AS "forRent",
         COUNT(DISTINCT COALESCE(a."locality", regexp_replace(a."barangay", '\\s+Pob\\.$', '')))::int AS "neighborhoods",
         MIN(p."price") FILTER (WHERE p."listing_type" = 'sale') AS "startingPrice",
         MIN(p."price") FILTER (WHERE p."listing_type" = 'rent') AS "startingRent",
         COUNT(DISTINCT p."type_id")::int AS "propertyTypes",
         COUNT(*) FILTER (WHERE t."key" = 'commercial')::int AS "commercialCount"
       FROM "properties" p
       JOIN "addresses" a ON a."id" = p."address_id"
       JOIN "property_types" t ON t."id" = p."type_id"
       WHERE p."deleted_at" IS NULL
         AND p."moderation_status" = 'published'
         AND p."status" IN ('available', 'reserved')`,
    )) as Array<Record<string, string | number | null>>;

    const [extra] = (await this.dataSource.query(
      `SELECT
         (SELECT COUNT(*)::int FROM "developments") AS "developments",
         (SELECT COUNT(*)::int FROM "users" u JOIN "roles" r ON r."id" = u."role_id"
           WHERE r."name" = 'agent' AND u."verified_at" IS NOT NULL
             AND u."status" = 'active' AND u."deleted_at" IS NULL) AS "verifiedAgents"`,
    )) as Array<Record<string, number>>;

    const num = (value: string | number | null | undefined): number | null =>
      value === null || value === undefined ? null : Number(value);

    return {
      activeListings: Number(row.activeListings ?? 0),
      forSale: Number(row.forSale ?? 0),
      forRent: Number(row.forRent ?? 0),
      neighborhoods: Number(row.neighborhoods ?? 0),
      startingPrice: num(row.startingPrice),
      startingRent: num(row.startingRent),
      propertyTypes: Number(row.propertyTypes ?? 0),
      commercialCount: Number(row.commercialCount ?? 0),
      developments: Number(extra.developments ?? 0),
      verifiedAgents: Number(extra.verifiedAgents ?? 0),
    };
  }

  /** Display locations that have published listings (Location dropdown, chips). */
  async locations(): Promise<LocationCountDto[]> {
    const rows = (await this.dataSource.query(
      `SELECT COALESCE(a."locality", regexp_replace(a."barangay", '\\s+Pob\\.$', '')) AS "name",
              COUNT(*)::int AS "count"
         FROM "properties" p
         JOIN "addresses" a ON a."id" = p."address_id"
        WHERE p."deleted_at" IS NULL AND p."moderation_status" = 'published'
          AND p."status" IN ('available', 'reserved')
        GROUP BY 1
        HAVING COALESCE(a."locality", regexp_replace(a."barangay", '\\s+Pob\\.$', '')) IS NOT NULL
        ORDER BY 2 DESC, 1 ASC`,
    )) as Array<{ name: string; count: number }>;
    return rows.map((row) => ({ name: row.name, count: Number(row.count) }));
  }

  // ------------------------------------------------------------- mutations

  async create(
    dto: CreatePropertyDto,
    currentUser: RequestUser,
  ): Promise<PropertyResponseDto> {
    if (
      dto.reservationFee !== undefined &&
      dto.reservationFee !== null &&
      dto.reservationFee > dto.price
    ) {
      throw validationError('reservationFee', 'reservationFee must not exceed price');
    }

    const targetAgentId = await this.resolveAgentIdForCreate(dto, currentUser);
    await this.assertPropertyTypeExists(dto.typeId);
    if (dto.developmentId !== undefined && dto.developmentId !== null) {
      await this.assertDevelopmentExists(dto.developmentId);
    }

    const isAdmin = currentUser.role === Role.ADMIN;
    const moderationStatus = isAdmin
      ? ModerationStatus.PUBLISHED
      : dto.saveAsDraft
        ? ModerationStatus.DRAFT
        : ModerationStatus.AWAITING_REVIEW;
    const slug = await this.uniqueSlug(dto.title);

    const savedId = await this.dataSource.transaction(async (manager) => {
      const addressRepo = manager.getRepository(Address);
      const propertyRepo = manager.getRepository(Property);

      if ((dto.address.latitude == null) !== (dto.address.longitude == null)) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Send latitude and longitude together',
        });
      }
      const savedAddress = await addressRepo.save(
        addressRepo.create({
          street: dto.address.street,
          barangay: dto.address.barangay,
          locality:
            dto.address.locality ??
            dto.address.barangay.replace(/\s+Pob\.$/, ''),
          city: dto.address.city,
          province: dto.address.province,
          postalCode: dto.address.postalCode ?? '8600',
          country: dto.address.country ?? 'Philippines',
          latitude: dto.address.latitude ?? null,
          longitude: dto.address.longitude ?? null,
        }),
      );

      const savedProperty = await propertyRepo.save(
        propertyRepo.create({
          agentId: targetAgentId,
          typeId: dto.typeId,
          addressId: savedAddress.id,
          title: dto.title,
          slug,
          description: dto.description,
          price: dto.price,
          reservationFee: dto.reservationFee ?? null,
          listingType: dto.listingType,
          status: PropertyStatus.AVAILABLE,
          isNewDevelopment: dto.isNewDevelopment ?? dto.developmentId != null,
          developmentId: dto.developmentId ?? null,
          turnoverStage: dto.turnoverStage ?? null,
          hoaDuesPerSqm: dto.hoaDuesPerSqm ?? null,
          tagline: dto.tagline || null,
          badge: dto.badge || null,
          moderationStatus,
          reviewedBy: isAdmin ? currentUser.id : null,
          reviewedAt: isAdmin ? new Date() : null,
          bedrooms: dto.bedrooms ?? 0,
          bathrooms: dto.bathrooms ?? 0,
          floorAreaSqm: dto.floorAreaSqm ?? null,
          lotAreaSqm: dto.lotAreaSqm ?? null,
        }),
      );
      return savedProperty.id;
    });

    if (moderationStatus === ModerationStatus.AWAITING_REVIEW) {
      await this.announceForReview(savedId, dto.title, currentUser.id);
    }
    await this.activity.log(
      currentUser.id,
      'listings',
      'listing.created',
      `New listing "${dto.title}" (${moderationStatus.replace('_', ' ')})`,
      `/admin?tab=listing-review&focus=${savedId}`,
    );

    return this.findOne(savedId, currentUser);
  }

  async update(
    id: number,
    dto: UpdatePropertyDto,
    currentUser: RequestUser,
  ): Promise<PropertyResponseDto> {
    const property = await this.findPropertyWithRelationsOrFail(id);
    this.assertOwnership(property, currentUser);

    const effectivePrice = dto.price ?? property.price;
    const effectiveFee =
      dto.reservationFee !== undefined
        ? dto.reservationFee
        : property.reservationFee;
    if (
      effectiveFee !== null &&
      effectiveFee !== undefined &&
      effectiveFee > effectivePrice
    ) {
      throw validationError('reservationFee', 'reservationFee must not exceed price');
    }
    if (dto.typeId !== undefined) {
      await this.assertPropertyTypeExists(dto.typeId);
    }
    if (dto.developmentId !== undefined && dto.developmentId !== null) {
      await this.assertDevelopmentExists(dto.developmentId);
    }

    const resubmitted =
      currentUser.role === Role.AGENT &&
      RESUBMIT_STATES.includes(property.moderationStatus) &&
      property.moderationStatus !== ModerationStatus.DRAFT;

    await this.dataSource.transaction(async (manager) => {
      const addressRepo = manager.getRepository(Address);
      const propertyRepo = manager.getRepository(Property);

      if (dto.address) {
        const address = property.address;
        if (dto.address.street !== undefined) address.street = dto.address.street;
        if (dto.address.barangay !== undefined) {
          address.barangay = dto.address.barangay;
          if (dto.address.locality === undefined) {
            address.locality = dto.address.barangay.replace(/\s+Pob\.$/, '');
          }
        }
        if (dto.address.locality !== undefined) address.locality = dto.address.locality;
        if (dto.address.city !== undefined) address.city = dto.address.city;
        if (dto.address.province !== undefined) address.province = dto.address.province;
        if (dto.address.postalCode !== undefined) address.postalCode = dto.address.postalCode;
        if (dto.address.country !== undefined) address.country = dto.address.country;
        if (dto.address.latitude !== undefined) address.latitude = dto.address.latitude;
        if (dto.address.longitude !== undefined) address.longitude = dto.address.longitude;
        if ((address.latitude == null) !== (address.longitude == null)) {
          throw new BadRequestException({
            code: ErrorCode.VALIDATION_ERROR,
            message: 'Send latitude and longitude together',
          });
        }
        await addressRepo.save(address);
      }

      if (dto.title !== undefined) property.title = dto.title;
      if (dto.description !== undefined) property.description = dto.description;
      if (dto.price !== undefined) property.price = dto.price;
      if (dto.reservationFee !== undefined) property.reservationFee = dto.reservationFee;
      if (dto.listingType !== undefined) property.listingType = dto.listingType;
      if (dto.typeId !== undefined) property.typeId = dto.typeId;
      if (dto.isNewDevelopment !== undefined) property.isNewDevelopment = dto.isNewDevelopment;
      if (dto.developmentId !== undefined) property.developmentId = dto.developmentId;
      if (dto.turnoverStage !== undefined) property.turnoverStage = dto.turnoverStage;
      if (dto.hoaDuesPerSqm !== undefined) property.hoaDuesPerSqm = dto.hoaDuesPerSqm;
      if (dto.tagline !== undefined) property.tagline = dto.tagline || null;
      if (dto.badge !== undefined) property.badge = dto.badge || null;
      if (dto.bedrooms !== undefined) property.bedrooms = dto.bedrooms;
      if (dto.bathrooms !== undefined) property.bathrooms = dto.bathrooms;
      if (dto.floorAreaSqm !== undefined) property.floorAreaSqm = dto.floorAreaSqm;
      if (dto.lotAreaSqm !== undefined) property.lotAreaSqm = dto.lotAreaSqm;
      if (resubmitted) {
        property.moderationStatus = ModerationStatus.AWAITING_REVIEW;
      }

      // Relations loaded on the entity would override the changed ids on save.
      const { address: _address, type: _type, agent: _agent, development: _dev, amenities: _am, images: _img, ...columns } = property;
      await propertyRepo.save(columns as Property);
    });

    if (resubmitted) {
      await this.announceForReview(id, property.title, currentUser.id);
    }
    return this.findOne(id, currentUser);
  }

  /** Agent sends a draft (or a revised listing) to admin review. */
  async submitForReview(
    id: number,
    currentUser: RequestUser,
  ): Promise<PropertyResponseDto> {
    const property = await this.findPropertyOrFail(id);
    this.assertOwnership(property, currentUser);
    if (!RESUBMIT_STATES.includes(property.moderationStatus)) {
      throw new ConflictException({
        code: ErrorCode.INVALID_STATUS_TRANSITION,
        message: `A ${property.moderationStatus.replace('_', ' ')} listing cannot be sent to review`,
      });
    }
    property.moderationStatus = ModerationStatus.AWAITING_REVIEW;
    await this.propertiesRepository.save(property);
    await this.announceForReview(id, property.title, currentUser.id);
    return this.findOne(id, currentUser);
  }

  async moderate(
    id: number,
    dto: ModeratePropertyDto,
    admin: RequestUser,
  ): Promise<PropertyResponseDto> {
    const property = await this.findPropertyOrFail(id);
    property.moderationStatus = dto.status as ModerationStatus;
    property.moderationNote = dto.note ?? null;
    property.reviewedBy = admin.id;
    property.reviewedAt = new Date();
    await this.propertiesRepository.save(property);

    const label =
      dto.status === ModerationStatus.PUBLISHED
        ? 'published'
        : dto.status === ModerationStatus.NEEDS_REVISION
          ? 'needs revision'
          : 'rejected';
    await this.notifications.notifyUser(property.agentId, {
      type: 'listing',
      title: `Listing ${label}`,
      body:
        dto.status === ModerationStatus.PUBLISHED
          ? `"${property.title}" is now live on BahayHub.`
          : `"${property.title}": ${dto.note ?? ''}`,
      link: `/agent?tab=listings&focus=${property.id}`,
    });
    await this.activity.log(
      admin.id,
      'listings',
      `listing.${dto.status}`,
      `Listing "${property.title}" ${label}`,
      `/property/${property.slug ?? property.id}`,
    );
    return this.findOne(id, admin);
  }

  async updateStatus(
    id: number,
    dto: UpdatePropertyStatusDto,
    currentUser: RequestUser,
  ): Promise<PropertyResponseDto> {
    const property = await this.findPropertyOrFail(id);
    this.assertOwnership(property, currentUser);

    const allowedTargets = ALLOWED_STATUS_TRANSITIONS[property.status];
    if (!allowedTargets.includes(dto.status)) {
      throw new ConflictException({
        code: ErrorCode.INVALID_STATUS_TRANSITION,
        message: `Cannot transition property status from ${property.status} to ${dto.status}`,
      });
    }

    const confirmed = (await this.propertiesRepository.query(
      'SELECT 1 FROM "reservations_logs" WHERE "property_id" = $1 AND "status" = $2 LIMIT 1',
      [id, 'confirmed'],
    )) as unknown[];
    if (
      confirmed.length > 0 &&
      dto.status !== PropertyStatus.SOLD &&
      dto.status !== PropertyStatus.RENTED
    ) {
      throw new ConflictException({
        code: ErrorCode.CONFLICT,
        message:
          'A confirmed reservation holds this listing. Cancel the reservation first, or mark the listing sold or rented.',
      });
    }

    property.status = dto.status;
    await this.propertiesRepository.save(property);
    await this.activity.log(
      currentUser.id,
      'listings',
      'listing.status_changed',
      `"${property.title}" marked ${dto.status}`,
      `/property/${property.slug ?? property.id}`,
    );
    return this.findOne(id, currentUser);
  }

  async updateAmenities(
    id: number,
    dto: UpdatePropertyAmenitiesDto,
    currentUser: RequestUser,
  ): Promise<PropertyResponseDto> {
    const property = await this.findPropertyOrFail(id);
    this.assertOwnership(property, currentUser);

    const uniqueIds = Array.from(new Set(dto.amenityIds));
    if (uniqueIds.length > 0) {
      const existing = await this.amenitiesRepository.findBy({ id: In(uniqueIds) });
      if (existing.length !== uniqueIds.length) {
        throw new NotFoundException({
          code: ErrorCode.NOT_FOUND,
          message: 'One or more amenities not found',
        });
      }
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.query('DELETE FROM "property_amenities" WHERE "property_id" = $1', [id]);
      if (uniqueIds.length > 0) {
        const values = uniqueIds.map((_, idx) => `($1, $${idx + 2})`).join(', ');
        await manager.query(
          `INSERT INTO "property_amenities" ("property_id", "amenity_id") VALUES ${values}`,
          [id, ...uniqueIds],
        );
      }
    });

    return this.findOne(id, currentUser);
  }

  async remove(id: number, currentUser: RequestUser): Promise<void> {
    const property = await this.findPropertyOrFail(id);
    this.assertOwnership(property, currentUser);
    await this.propertiesRepository.softDelete(id);
    await this.activity.log(
      currentUser.id,
      'listings',
      'listing.deleted',
      `Listing "${property.title}" removed`,
    );
  }

  // ---------------------------------------------------------------- helpers

  private baseQuery(): PropertyQb {
    return this.propertiesRepository
      .createQueryBuilder('property')
      .leftJoinAndSelect('property.address', 'address')
      .leftJoinAndSelect('property.type', 'type')
      .leftJoinAndSelect('property.agent', 'agent')
      .leftJoinAndSelect('property.development', 'development')
      .leftJoinAndSelect('property.amenities', 'amenities')
      .leftJoinAndSelect('property.images', 'images');
  }

  private assertRange(
    min: number | undefined,
    max: number | undefined,
    minField: string,
    maxField: string,
  ): void {
    if (min !== undefined && max !== undefined && min > max) {
      throw validationError(minField, `${minField} must be less than or equal to ${maxField}`);
    }
  }

  private async computeCanReserve(
    property: Property,
    currentUser?: RequestUser,
  ): Promise<boolean> {
    if (
      property.status !== PropertyStatus.AVAILABLE ||
      property.moderationStatus !== ModerationStatus.PUBLISHED
    ) {
      return false;
    }
    if (currentUser && currentUser.role !== Role.CLIENT) {
      return false;
    }
    const rows = (await this.dataSource.query(
      `SELECT
         EXISTS (SELECT 1 FROM "reservations_logs" WHERE "property_id" = $1 AND "status" = 'confirmed') AS "held",
         EXISTS (SELECT 1 FROM "reservations_logs" WHERE "property_id" = $1 AND "client_id" = $2
                   AND "status" = 'pending' AND "expires_at" > now()) AS "mine"`,
      [property.id, currentUser?.id ?? 0],
    )) as Array<{ held: boolean; mine: boolean }>;
    return !rows[0]?.held && !rows[0]?.mine;
  }

  private async announceForReview(
    propertyId: number,
    title: string,
    actorId: number,
  ): Promise<void> {
    await this.notifications.notifyRole(Role.ADMIN, {
      type: 'listing',
      title: 'Listing awaiting review',
      body: `"${title}" is waiting for review.`,
      link: `/admin?tab=listing-review&focus=${propertyId}`,
    });
    await this.activity.log(
      actorId,
      'listings',
      'listing.submitted',
      `"${title}" sent to review`,
      `/admin?tab=listing-review&focus=${propertyId}`,
    );
  }

  private async uniqueSlug(title: string): Promise<string> {
    const base = slugify(title, 140);
    let candidate = base;
    for (let n = 2; n < 1000; n += 1) {
      const taken = await this.propertiesRepository.exists({
        where: { slug: candidate },
        withDeleted: true,
      });
      if (!taken) {
        return candidate;
      }
      candidate = `${base}-${n}`;
    }
    return `${base}-${Date.now()}`;
  }

  private async countInquiries(propertyIds: number[]): Promise<Map<number, number>> {
    if (propertyIds.length === 0) {
      return new Map();
    }
    const rows = (await this.dataSource.query(
      `SELECT "property_id" AS "id", COUNT(*)::int AS "count"
         FROM "inquiries" WHERE "property_id" = ANY($1::bigint[]) GROUP BY 1`,
      [propertyIds],
    )) as Array<{ id: string; count: number }>;
    return new Map(rows.map((row) => [Number(row.id), Number(row.count)]));
  }

  private async resolveAgentIdForCreate(
    dto: CreatePropertyDto,
    currentUser: RequestUser,
  ): Promise<number> {
    if (currentUser.role === Role.AGENT) {
      if (dto.agentId !== undefined) {
        throw validationError('agentId', 'Agents cannot specify agentId');
      }
      // An admin approves the application (status pending -> active) before
      // the agent can post. The PRC Verified label (verified_at) is shown
      // publicly but does not block posting.
      const me = await this.usersRepository.findOneBy({ id: currentUser.id });
      if (!me || me.status !== UserStatus.ACTIVE) {
        throw new ForbiddenException({
          code: ErrorCode.AGENT_NOT_VERIFIED,
          message:
            'Your license is under review. You can post listings after an admin approves your account.',
        });
      }
      return currentUser.id;
    }

    if (dto.agentId === undefined) {
      throw validationError('agentId', 'agentId is required when creating a listing as admin');
    }
    const agent = await this.usersRepository.findOne({
      where: { id: dto.agentId },
      relations: { role: true },
    });
    if (!agent || agent.status !== UserStatus.ACTIVE || agent.role?.name !== Role.AGENT) {
      throw validationError('agentId', 'agentId must reference an active agent user');
    }
    return agent.id;
  }

  private async assertPropertyTypeExists(typeId: number): Promise<void> {
    if (!(await this.propertyTypesRepository.existsBy({ id: typeId }))) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Property type not found',
      });
    }
  }

  private async assertDevelopmentExists(developmentId: number): Promise<void> {
    if (!(await this.developmentsRepository.existsBy({ id: developmentId }))) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Development not found',
      });
    }
  }

  private async findPropertyOrFail(id: number): Promise<Property> {
    const property = await this.propertiesRepository.findOneBy({ id });
    if (!property) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Property not found',
      });
    }
    return property;
  }

  private async findPropertyWithRelationsOrFail(
    idOrSlug: string | number,
  ): Promise<Property> {
    const asNumber = typeof idOrSlug === 'number' ? idOrSlug : Number(idOrSlug);
    const where =
      Number.isSafeInteger(asNumber) && asNumber > 0 && /^\d+$/.test(String(idOrSlug))
        ? { id: asNumber }
        : { slug: String(idOrSlug).toLowerCase() };

    const property = await this.propertiesRepository.findOne({
      where,
      relations: {
        address: true,
        type: true,
        agent: true,
        development: true,
        amenities: true,
        images: true,
      },
    });
    if (!property) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Property not found',
      });
    }
    return property;
  }

  private isOwnerOrAdmin(property: Property, currentUser?: RequestUser): boolean {
    return (
      currentUser !== undefined &&
      (currentUser.role === Role.ADMIN || property.agentId === currentUser.id)
    );
  }

  private assertOwnership(property: Property, currentUser: RequestUser): void {
    if (!this.isOwnerOrAdmin(property, currentUser)) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'You do not have permission to modify this property',
      });
    }
  }

  private parseAmenityIds(raw?: string): number[] {
    if (!raw) {
      return [];
    }
    const tokens = raw.split(',').map((part) => part.trim()).filter(Boolean);
    const ids: number[] = [];
    for (const token of tokens) {
      const parsed = Number(token);
      if (!/^\d+$/.test(token) || !Number.isSafeInteger(parsed) || parsed < 1) {
        throw validationError(
          'amenityIds',
          'amenityIds must be a comma-separated list of positive integers',
        );
      }
      ids.push(parsed);
    }
    return Array.from(new Set(ids));
  }

  private applySort(qb: PropertyQb, sort: PropertySort): void {
    if (sort === PropertySort.PRICE_ASC) {
      qb.orderBy('property.price', 'ASC').addOrderBy('property.id', 'DESC');
    } else if (sort === PropertySort.PRICE_DESC) {
      qb.orderBy('property.price', 'DESC').addOrderBy('property.id', 'DESC');
    } else if (sort === PropertySort.AREA_DESC) {
      qb.orderBy('property.floorAreaSqm', 'DESC', 'NULLS LAST').addOrderBy(
        'property.id',
        'DESC',
      );
    } else {
      qb.orderBy('property.createdAt', 'DESC').addOrderBy('property.id', 'DESC');
    }
  }

  private async getFavoritePropertyIds(
    userId: number | undefined,
    propertyIds: number[],
  ): Promise<Set<number>> {
    if (!userId || propertyIds.length === 0) {
      return new Set<number>();
    }
    const favorites = await this.favoritesRepository.find({
      select: { propertyId: true },
      where: { userId, propertyId: In(propertyIds) },
    });
    return new Set<number>(favorites.map((favorite) => favorite.propertyId));
  }

  toAgentDto(agent: User, includePhone: boolean): PropertyAgentResponseDto {
    const name = `${agent.firstName} ${agent.lastName}`.trim();
    const dto: PropertyAgentResponseDto = {
      id: agent.id,
      firstName: agent.firstName,
      lastName: agent.lastName,
      name,
      initials: initialsOf(name),
      slug: slugify(name),
      prcVerified: agent.verifiedAt != null,
      photoUrl: agent.photoUrl ?? null,
    };
    if (includePhone) {
      dto.phone = agent.phone;
    }
    return dto;
  }

  toResponseDto(
    property: Property,
    options: {
      isFavorite: boolean;
      includeAgentPhone: boolean;
      includeOwnerFields: boolean;
    },
  ): PropertyResponseDto {
    const images = [...(property.images ?? [])]
      .sort((a, b) => {
        if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
        if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
        return a.id - b.id;
      })
      .map((image) => ({
        id: image.id,
        propertyId: image.propertyId,
        imageUrl: image.imageUrl,
        caption: image.caption,
        isPrimary: image.isPrimary,
        sortOrder: image.sortOrder,
      }));

    const dto: PropertyResponseDto = {
      id: property.id,
      slug: property.slug ?? String(property.id),
      agentId: property.agentId,
      typeId: property.typeId,
      addressId: property.addressId,
      title: property.title,
      description: property.description,
      price: property.price,
      reservationFee: property.reservationFee,
      listingType: property.listingType,
      status: property.status,
      isNewDevelopment:
        property.isNewDevelopment || property.developmentId !== null,
      developmentId: property.developmentId,
      development: property.development
        ? {
            id: property.development.id,
            name: property.development.name,
            slug: property.development.slug,
          }
        : null,
      turnoverStage: property.turnoverStage,
      hoaDuesPerSqm: property.hoaDuesPerSqm,
      tagline: property.tagline,
      badge: property.badge,
      bedrooms: property.bedrooms,
      bathrooms: property.bathrooms,
      floorAreaSqm: property.floorAreaSqm,
      lotAreaSqm: property.lotAreaSqm,
      location: displayLocation(property.address),
      isFavorite: options.isFavorite,
      primaryImageUrl: images[0]?.imageUrl ?? null,
      agent: this.toAgentDto(property.agent, options.includeAgentPhone),
      type: {
        id: property.type.id,
        name: property.type.name,
        key: property.type.key ?? slugify(property.type.name, 30),
      },
      address: {
        id: property.address.id,
        street: property.address.street,
        barangay: property.address.barangay,
        locality: property.address.locality,
        city: property.address.city,
        province: property.address.province,
        postalCode: property.address.postalCode,
        country: property.address.country,
        latitude: property.address.latitude ?? null,
        longitude: property.address.longitude ?? null,
      },
      amenities: (property.amenities ?? []).map((amenity) => ({
        id: amenity.id,
        name: amenity.name,
        icon: amenity.icon,
      })),
      images,
      createdAt: property.createdAt,
      updatedAt: property.updatedAt,
    };

    if (options.includeOwnerFields) {
      dto.moderationStatus = property.moderationStatus;
      dto.moderationNote = property.moderationNote;
      dto.viewCount = property.viewCount;
    }
    return dto;
  }
}
