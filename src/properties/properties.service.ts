import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Amenity } from '../amenities/entities/amenity.entity';
import {
  ErrorCode,
  PaginatedResult,
  RequestUser,
  Role,
  UserStatus,
} from '../common';
import { Favorite } from '../favorites/entities/favorite.entity';
import { PropertyType } from '../property-types/entities/property-type.entity';
import { User } from '../users/entities/user.entity';
import { CreatePropertyDto } from './dto/create-property.dto';
import {
  PropertyAgentResponseDto,
  PropertyResponseDto,
} from './dto/property-response.dto';
import { QueryMyPropertiesDto } from './dto/query-my-properties.dto';
import { QueryPropertiesDto } from './dto/query-properties.dto';
import { UpdatePropertyAmenitiesDto } from './dto/update-property-amenities.dto';
import { UpdatePropertyStatusDto } from './dto/update-property-status.dto';
import { UpdatePropertyDto } from './dto/update-property.dto';
import { Address } from './entities/address.entity';
import { Property } from './entities/property.entity';
import { PropertySort, PropertyStatus } from './enums/property.enum';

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
    private readonly dataSource: DataSource,
  ) {}

  async findAll(
    query: QueryPropertiesDto,
    currentUser?: RequestUser,
  ): Promise<PaginatedResult<PropertyResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: [
          {
            field: 'minPrice',
            message: 'minPrice must be less than or equal to maxPrice',
          },
        ],
      });
    }

    const parsedAmenityIds = this.parseAmenityIds(query.amenityIds);
    const status = query.status ?? PropertyStatus.AVAILABLE;

    const qb = this.propertiesRepository
      .createQueryBuilder('property')
      .leftJoinAndSelect('property.address', 'address')
      .leftJoinAndSelect('property.type', 'type')
      .leftJoinAndSelect('property.agent', 'agent')
      .leftJoinAndSelect('property.amenities', 'amenities')
      .leftJoinAndSelect('property.images', 'images')
      .andWhere('property.status = :status', { status });

    if (query.q !== undefined && query.q.length > 0) {
      qb.andWhere(
        `(to_tsvector('english', coalesce(property.title, '') || ' ' || coalesce(property.description, '')) @@ plainto_tsquery('english', :q) OR property.title ILIKE :qLike OR property.description ILIKE :qLike)`,
        {
          q: query.q,
          qLike: `%${query.q}%`,
        },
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

    if (query.barangay !== undefined && query.barangay.length > 0) {
      qb.andWhere('address.barangay = :barangay', { barangay: query.barangay });
    }

    if (query.minPrice !== undefined) {
      qb.andWhere('property.price >= :minPrice', { minPrice: query.minPrice });
    }

    if (query.maxPrice !== undefined) {
      qb.andWhere('property.price <= :maxPrice', { maxPrice: query.maxPrice });
    }

    if (query.bedrooms !== undefined) {
      qb.andWhere('property.bedrooms >= :bedrooms', {
        bedrooms: query.bedrooms,
      });
    }

    if (query.bathrooms !== undefined) {
      qb.andWhere('property.bathrooms >= :bathrooms', {
        bathrooms: query.bathrooms,
      });
    }

    if (query.isNewDevelopment !== undefined) {
      qb.andWhere('property.isNewDevelopment = :isNewDevelopment', {
        isNewDevelopment: query.isNewDevelopment,
      });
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
        {
          amenityIds: parsedAmenityIds,
          amenityCount: parsedAmenityIds.length,
        },
      );
    }

    this.applySort(qb, query.sort ?? PropertySort.NEWEST);
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    const favoritePropertyIds = await this.getFavoritePropertyIds(
      currentUser?.id,
      items.map((item) => item.id),
    );
    const includeAgentPhone = Boolean(currentUser);

    return {
      data: items.map((item) =>
        this.toResponseDto(
          item,
          favoritePropertyIds.has(item.id),
          includeAgentPhone,
        ),
      ),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findMine(
    query: QueryMyPropertiesDto,
    currentUser: RequestUser,
  ): Promise<PaginatedResult<PropertyResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    const qb = this.propertiesRepository
      .createQueryBuilder('property')
      .leftJoinAndSelect('property.address', 'address')
      .leftJoinAndSelect('property.type', 'type')
      .leftJoinAndSelect('property.agent', 'agent')
      .leftJoinAndSelect('property.amenities', 'amenities')
      .leftJoinAndSelect('property.images', 'images')
      .where('property.agentId = :agentId', { agentId: currentUser.id })
      .orderBy('property.createdAt', 'DESC')
      .addOrderBy('property.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    const favoritePropertyIds = await this.getFavoritePropertyIds(
      currentUser.id,
      items.map((item) => item.id),
    );

    return {
      data: items.map((item) =>
        this.toResponseDto(item, favoritePropertyIds.has(item.id), true),
      ),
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
    currentUser?: RequestUser,
  ): Promise<PropertyResponseDto> {
    const property = await this.findPropertyWithRelationsOrFail(id);
    const favoritePropertyIds = await this.getFavoritePropertyIds(
      currentUser?.id,
      [property.id],
    );

    return this.toResponseDto(
      property,
      favoritePropertyIds.has(property.id),
      Boolean(currentUser),
    );
  }

  async create(
    dto: CreatePropertyDto,
    currentUser: RequestUser,
  ): Promise<PropertyResponseDto> {
    if (
      dto.reservationFee !== undefined &&
      dto.reservationFee !== null &&
      dto.reservationFee > dto.price
    ) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: [
          {
            field: 'reservationFee',
            message: 'reservationFee must not exceed price',
          },
        ],
      });
    }

    const targetAgentId = await this.resolveAgentIdForCreate(dto, currentUser);
    await this.assertPropertyTypeExists(dto.typeId);

    const savedId = await this.dataSource.transaction(async (manager) => {
      const addressRepo = manager.getRepository(Address);
      const propertyRepo = manager.getRepository(Property);

      const address = addressRepo.create({
        street: dto.address.street,
        barangay: dto.address.barangay,
        city: dto.address.city,
        province: dto.address.province,
        postalCode: dto.address.postalCode ?? '8600',
        country: dto.address.country ?? 'Philippines',
      });
      const savedAddress = await addressRepo.save(address);

      const property = propertyRepo.create({
        agentId: targetAgentId,
        typeId: dto.typeId,
        addressId: savedAddress.id,
        title: dto.title,
        description: dto.description,
        price: dto.price,
        reservationFee: dto.reservationFee ?? null,
        listingType: dto.listingType,
        status: PropertyStatus.AVAILABLE,
        isNewDevelopment: dto.isNewDevelopment ?? false,
        bedrooms: dto.bedrooms ?? 0,
        bathrooms: dto.bathrooms ?? 0,
        floorAreaSqm: dto.floorAreaSqm ?? null,
        lotAreaSqm: dto.lotAreaSqm ?? null,
      });
      const savedProperty = await propertyRepo.save(property);

      return savedProperty.id;
    });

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
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: [
          {
            field: 'reservationFee',
            message: 'reservationFee must not exceed price',
          },
        ],
      });
    }

    if (dto.typeId !== undefined) {
      await this.assertPropertyTypeExists(dto.typeId);
    }

    await this.dataSource.transaction(async (manager) => {
      const addressRepo = manager.getRepository(Address);
      const propertyRepo = manager.getRepository(Property);

      if (dto.address) {
        const address = property.address;
        if (dto.address.street !== undefined) {
          address.street = dto.address.street;
        }
        if (dto.address.barangay !== undefined) {
          address.barangay = dto.address.barangay;
        }
        if (dto.address.city !== undefined) {
          address.city = dto.address.city;
        }
        if (dto.address.province !== undefined) {
          address.province = dto.address.province;
        }
        if (dto.address.postalCode !== undefined) {
          address.postalCode = dto.address.postalCode;
        }
        if (dto.address.country !== undefined) {
          address.country = dto.address.country;
        }
        await addressRepo.save(address);
      }

      if (dto.title !== undefined) {
        property.title = dto.title;
      }
      if (dto.description !== undefined) {
        property.description = dto.description;
      }
      if (dto.price !== undefined) {
        property.price = dto.price;
      }
      if (dto.reservationFee !== undefined) {
        property.reservationFee = dto.reservationFee;
      }
      if (dto.listingType !== undefined) {
        property.listingType = dto.listingType;
      }
      if (dto.typeId !== undefined) {
        property.typeId = dto.typeId;
      }
      if (dto.isNewDevelopment !== undefined) {
        property.isNewDevelopment = dto.isNewDevelopment;
      }
      if (dto.bedrooms !== undefined) {
        property.bedrooms = dto.bedrooms;
      }
      if (dto.bathrooms !== undefined) {
        property.bathrooms = dto.bathrooms;
      }
      if (dto.floorAreaSqm !== undefined) {
        property.floorAreaSqm = dto.floorAreaSqm;
      }
      if (dto.lotAreaSqm !== undefined) {
        property.lotAreaSqm = dto.lotAreaSqm;
      }

      await propertyRepo.save(property);
    });

    return this.findOne(id, currentUser);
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

    const confirmedReservations = (await this.propertiesRepository.query(
      'SELECT 1 FROM "reservations" WHERE "property_id" = $1 AND "status" = $2 LIMIT 1',
      [id, 'confirmed'],
    )) as unknown[];

    if (confirmedReservations.length > 0) {
      throw new ConflictException({
        code: ErrorCode.CONFLICT,
        message:
          'Cannot change property status while a confirmed reservation exists',
      });
    }

    property.status = dto.status;
    await this.propertiesRepository.save(property);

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
      const existingAmenities = await this.amenitiesRepository.findBy({
        id: In(uniqueIds),
      });
      if (existingAmenities.length !== uniqueIds.length) {
        throw new NotFoundException({
          code: ErrorCode.NOT_FOUND,
          message: 'One or more amenities not found',
        });
      }
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        'DELETE FROM "property_amenities" WHERE "property_id" = $1',
        [id],
      );

      if (uniqueIds.length > 0) {
        const valuePlaceholders = uniqueIds
          .map((_, idx) => `($1, $${idx + 2})`)
          .join(', ');
        await manager.query(
          `INSERT INTO "property_amenities" ("property_id", "amenity_id") VALUES ${valuePlaceholders}`,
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
  }

  private async resolveAgentIdForCreate(
    dto: CreatePropertyDto,
    currentUser: RequestUser,
  ): Promise<number> {
    if (currentUser.role === Role.AGENT) {
      if (dto.agentId !== undefined) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Validation failed',
          details: [
            {
              field: 'agentId',
              message: 'Agents cannot specify agentId',
            },
          ],
        });
      }
      return currentUser.id;
    }

    if (dto.agentId === undefined) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: [
          {
            field: 'agentId',
            message: 'agentId is required when creating a listing as admin',
          },
        ],
      });
    }

    const agent = await this.usersRepository.findOne({
      where: { id: dto.agentId },
      relations: { role: true },
    });

    if (
      !agent ||
      agent.status !== UserStatus.ACTIVE ||
      agent.role?.name !== Role.AGENT
    ) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: [
          {
            field: 'agentId',
            message: 'agentId must reference an active agent user',
          },
        ],
      });
    }

    return agent.id;
  }

  private async assertPropertyTypeExists(typeId: number): Promise<void> {
    const type = await this.propertyTypesRepository.findOneBy({ id: typeId });
    if (!type) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Property type not found',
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

  private async findPropertyWithRelationsOrFail(id: number): Promise<Property> {
    const property = await this.propertiesRepository.findOne({
      where: { id },
      relations: {
        address: true,
        type: true,
        agent: true,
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

  private assertOwnership(property: Property, currentUser: RequestUser): void {
    if (
      currentUser.role !== Role.ADMIN &&
      property.agentId !== currentUser.id
    ) {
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

    const tokens = raw
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0);

    if (tokens.length === 0) {
      return [];
    }

    const ids: number[] = [];
    for (const token of tokens) {
      if (!/^\d+$/.test(token)) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Validation failed',
          details: [
            {
              field: 'amenityIds',
              message:
                'amenityIds must be a comma-separated list of positive integers',
            },
          ],
        });
      }

      const parsed = Number(token);
      if (!Number.isSafeInteger(parsed) || parsed < 1) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Validation failed',
          details: [
            {
              field: 'amenityIds',
              message:
                'amenityIds must be a comma-separated list of positive integers',
            },
          ],
        });
      }

      ids.push(parsed);
    }

    return Array.from(new Set(ids));
  }

  private applySort(
    qb: ReturnType<Repository<Property>['createQueryBuilder']>,
    sort: PropertySort,
  ): void {
    if (sort === PropertySort.PRICE_ASC) {
      qb.orderBy('property.price', 'ASC').addOrderBy('property.id', 'DESC');
      return;
    }

    if (sort === PropertySort.PRICE_DESC) {
      qb.orderBy('property.price', 'DESC').addOrderBy('property.id', 'DESC');
      return;
    }

    qb.orderBy('property.createdAt', 'DESC').addOrderBy('property.id', 'DESC');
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
      where: {
        userId,
        propertyId: In(propertyIds),
      },
    });

    return new Set<number>(favorites.map((favorite) => favorite.propertyId));
  }

  toResponseDto(
    property: Property,
    isFavorite: boolean,
    includeAgentPhone: boolean,
  ): PropertyResponseDto {
    const agent: PropertyAgentResponseDto = {
      id: property.agent.id,
      firstName: property.agent.firstName,
      lastName: property.agent.lastName,
    };

    if (includeAgentPhone) {
      agent.phone = property.agent.phone;
    }

    return {
      id: property.id,
      agentId: property.agentId,
      typeId: property.typeId,
      addressId: property.addressId,
      title: property.title,
      description: property.description,
      price: property.price,
      reservationFee: property.reservationFee,
      listingType: property.listingType,
      status: property.status,
      isNewDevelopment: property.isNewDevelopment,
      bedrooms: property.bedrooms,
      bathrooms: property.bathrooms,
      floorAreaSqm: property.floorAreaSqm,
      lotAreaSqm: property.lotAreaSqm,
      isFavorite,
      agent,
      type: {
        id: property.type.id,
        name: property.type.name,
      },
      address: {
        id: property.address.id,
        street: property.address.street,
        barangay: property.address.barangay,
        city: property.address.city,
        province: property.address.province,
        postalCode: property.address.postalCode,
        country: property.address.country,
      },
      amenities: (property.amenities ?? []).map((amenity) => ({
        id: amenity.id,
        name: amenity.name,
        icon: amenity.icon,
      })),
      images: [...(property.images ?? [])]
        .sort((a, b) => {
          if (a.isPrimary !== b.isPrimary) {
            return a.isPrimary ? -1 : 1;
          }
          if (a.sortOrder !== b.sortOrder) {
            return a.sortOrder - b.sortOrder;
          }
          return a.id - b.id;
        })
        .map((image) => ({
          id: image.id,
          propertyId: image.propertyId,
          imageUrl: image.imageUrl,
          caption: image.caption,
          isPrimary: image.isPrimary,
          sortOrder: image.sortOrder,
        })),
      createdAt: property.createdAt,
      updatedAt: property.updatedAt,
    };
  }
}
