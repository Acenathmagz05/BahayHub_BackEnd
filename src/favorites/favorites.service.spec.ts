import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { ErrorCode, Role } from '../common';
import {
  Address,
  ListingType,
  ModerationStatus,
  PropertiesService,
  Property,
  PropertyStatus,
} from '../properties';
import { PropertyType } from '../property-types/entities/property-type.entity';
import { User } from '../users/entities/user.entity';
import { Favorite } from './entities/favorite.entity';
import { FavoritesService } from './favorites.service';

function makeProperty(overrides: Partial<Property> = {}): Property {
  return {
    id: 1,
    agentId: 10,
    typeId: 1,
    addressId: 100,
    title: 'Modern House in Libertad',
    description: 'Clean house near highway',
    price: 3500000,
    reservationFee: 5000,
    listingType: ListingType.SALE,
    status: PropertyStatus.AVAILABLE,
    isNewDevelopment: false,
    slug: 'modern-house-in-libertad',
    developmentId: null,
    development: null,
    turnoverStage: null,
    hoaDuesPerSqm: null,
    tagline: null,
    badge: null,
    moderationStatus: ModerationStatus.PUBLISHED,
    moderationNote: null,
    reviewedBy: null,
    reviewedAt: null,
    viewCount: 0,
    bedrooms: 3,
    bathrooms: 2,
    floorAreaSqm: 110,
    lotAreaSqm: 150,
    createdAt: new Date('2026-11-29T00:00:00.000Z'),
    updatedAt: new Date('2026-11-29T00:00:00.000Z'),
    deletedAt: null,
    agent: {
      id: 10,
      firstName: 'Maria',
      lastName: 'Santos',
      phone: '09171234567',
    } as User,
    type: {
      id: 1,
      name: 'House & Lot',
      key: 'house-lot',
    } as PropertyType,
    address: {
      id: 100,
      street: '123 J.C. Aquino Ave',
      barangay: 'Libertad',
      city: 'Butuan City',
      province: 'Agusan del Norte',
      postalCode: '8600',
      country: 'Philippines',
    } as Address,
    amenities: [],
    images: [],
    ...overrides,
  };
}

function makeFavorite(overrides: Partial<Favorite> = {}): Favorite {
  return {
    userId: 50,
    propertyId: 1,
    createdAt: new Date('2026-11-29T08:00:00.000Z'),
    user: { id: 50 } as User,
    property: makeProperty(),
    ...overrides,
  };
}

function createQueryBuilderMock(items: Favorite[], total: number) {
  return {
    innerJoinAndSelect: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getManyAndCount: jest.fn().mockResolvedValue([items, total]),
  };
}

describe('FavoritesService', () => {
  let service: FavoritesService;
  let favoriteCreateQueryBuilderMock: jest.Mock;
  let favoriteFindOneByMock: jest.Mock;
  let favoriteCreateMock: jest.Mock;
  let favoriteSaveMock: jest.Mock;
  let favoriteDeleteMock: jest.Mock;
  let propertyFindOneByMock: jest.Mock;
  let toResponseDtoMock: jest.Mock;

  const clientUser = { id: 50, role: Role.CLIENT };

  beforeEach(async () => {
    favoriteCreateQueryBuilderMock = jest.fn();
    favoriteFindOneByMock = jest.fn();
    favoriteCreateMock = jest.fn((input: Partial<Favorite>) => input);
    favoriteSaveMock = jest.fn();
    favoriteDeleteMock = jest.fn();
    propertyFindOneByMock = jest.fn();
    toResponseDtoMock = jest.fn(
      (
        property: Property,
        options: {
          isFavorite: boolean;
          includeAgentPhone: boolean;
          includeOwnerFields: boolean;
        },
      ) => ({
        id: property.id,
        title: property.title,
        isFavorite: options.isFavorite,
        agent: {
          id: property.agent.id,
          firstName: property.agent.firstName,
          lastName: property.agent.lastName,
          ...(options.includeAgentPhone ? { phone: property.agent.phone } : {}),
        },
      }),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FavoritesService,
        {
          provide: getRepositoryToken(Favorite),
          useValue: {
            createQueryBuilder: favoriteCreateQueryBuilderMock,
            findOneBy: favoriteFindOneByMock,
            create: favoriteCreateMock,
            save: favoriteSaveMock,
            delete: favoriteDeleteMock,
          },
        },
        {
          provide: getRepositoryToken(Property),
          useValue: {
            findOneBy: propertyFindOneByMock,
          },
        },
        {
          provide: PropertiesService,
          useValue: {
            toResponseDto: toResponseDtoMock,
          },
        },
      ],
    }).compile();

    service = module.get<FavoritesService>(FavoritesService);
  });

  describe('findAll', () => {
    it('should return paginated favorites ordered by createdAt DESC with isFavorite=true', async () => {
      const favorite = makeFavorite({ propertyId: 7, property: makeProperty({ id: 7 }) });
      const qb = createQueryBuilderMock([favorite], 1);
      favoriteCreateQueryBuilderMock.mockReturnValue(qb);

      const result = await service.findAll({}, clientUser);

      expect(qb.where).toHaveBeenCalledWith('favorite.userId = :userId', {
        userId: 50,
      });
      expect(qb.andWhere).toHaveBeenCalledWith('property.deletedAt IS NULL');
      expect(qb.orderBy).toHaveBeenCalledWith('favorite.createdAt', 'DESC');
      expect(qb.skip).toHaveBeenCalledWith(0);
      expect(qb.take).toHaveBeenCalledWith(12);
      expect(toResponseDtoMock).toHaveBeenCalledWith(favorite.property, {
        isFavorite: true,
        includeAgentPhone: true,
        includeOwnerFields: false,
      });
      expect(result.meta).toEqual({
        page: 1,
        limit: 12,
        total: 1,
        totalPages: 1,
      });
      expect(result.data).toHaveLength(1);
      expect(result.data[0].isFavorite).toBe(true);
    });

    it('should apply custom page and limit', async () => {
      const qb = createQueryBuilderMock([], 0);
      favoriteCreateQueryBuilderMock.mockReturnValue(qb);

      const result = await service.findAll({ page: 2, limit: 5 }, clientUser);

      expect(qb.skip).toHaveBeenCalledWith(5);
      expect(qb.take).toHaveBeenCalledWith(5);
      expect(result.meta).toEqual({
        page: 2,
        limit: 5,
        total: 0,
        totalPages: 0,
      });
    });
  });

  describe('create', () => {
    it('should add favorite when property exists and is not favorited yet', async () => {
      const createdAt = new Date('2026-11-29T08:00:00.000Z');
      propertyFindOneByMock.mockResolvedValue(makeProperty({ id: 1 }));
      favoriteFindOneByMock.mockResolvedValue(null);
      favoriteSaveMock.mockResolvedValue(
        makeFavorite({ userId: 50, propertyId: 1, createdAt }),
      );

      const result = await service.create({ propertyId: 1 }, clientUser);

      expect(propertyFindOneByMock).toHaveBeenCalledWith({ id: 1 });
      expect(favoriteSaveMock).toHaveBeenCalled();
      expect(result).toEqual({ userId: 50, propertyId: 1, createdAt });
    });

    it('should be idempotent when already favorited', async () => {
      const createdAt = new Date('2026-11-29T08:00:00.000Z');
      propertyFindOneByMock.mockResolvedValue(makeProperty({ id: 1 }));
      favoriteFindOneByMock.mockResolvedValue(
        makeFavorite({ userId: 50, propertyId: 1, createdAt }),
      );

      const result = await service.create({ propertyId: 1 }, clientUser);

      expect(favoriteSaveMock).not.toHaveBeenCalled();
      expect(result).toEqual({ userId: 50, propertyId: 1, createdAt });
    });

    it('should handle unique constraint race condition (23505) idempotently', async () => {
      const createdAt = new Date('2026-11-29T08:00:00.000Z');
      propertyFindOneByMock.mockResolvedValue(makeProperty({ id: 1 }));
      favoriteFindOneByMock
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(
          makeFavorite({ userId: 50, propertyId: 1, createdAt }),
        );
      const uniqueError = new QueryFailedError(
        'INSERT INTO favorites',
        [],
        Object.assign(new Error('duplicate key'), { code: '23505' }),
      );
      favoriteSaveMock.mockRejectedValue(uniqueError);

      const result = await service.create({ propertyId: 1 }, clientUser);

      expect(result).toEqual({ userId: 50, propertyId: 1, createdAt });
    });

    it('should throw NotFoundException when property is missing or soft-deleted', async () => {
      propertyFindOneByMock.mockResolvedValue(null);

      await expect(service.create({ propertyId: 999 }, clientUser)).rejects.toThrow(
        NotFoundException,
      );
      await expect(
        service.create({ propertyId: 999 }, clientUser),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.NOT_FOUND },
      });
    });
  });

  describe('remove', () => {
    it('should delete favorite when it exists', async () => {
      favoriteDeleteMock.mockResolvedValue({ affected: 1 });

      await expect(service.remove(1, clientUser)).resolves.toBeUndefined();
      expect(favoriteDeleteMock).toHaveBeenCalledWith({
        userId: 50,
        propertyId: 1,
      });
    });

    it('should throw NotFoundException when favorite does not exist', async () => {
      favoriteDeleteMock.mockResolvedValue({ affected: 0 });

      await expect(service.remove(999, clientUser)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.remove(999, clientUser)).rejects.toMatchObject({
        response: { code: ErrorCode.NOT_FOUND },
      });
    });
  });
});
