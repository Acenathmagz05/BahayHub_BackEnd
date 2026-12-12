import { unitProviders } from '../../test/unit-providers';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Amenity } from '../amenities/entities/amenity.entity';
import { Development } from '../developments/entities/development.entity';
import { ErrorCode, Role, UserStatus } from '../common';
import { Favorite } from '../favorites/entities/favorite.entity';
import { PropertyType } from '../property-types/entities/property-type.entity';
import { User } from '../users/entities/user.entity';
import { CreatePropertyDto } from './dto/create-property.dto';
import { Address } from './entities/address.entity';
import { Property } from './entities/property.entity';
import {
  ModerationStatus,
  ListingType,
  PropertySort,
  PropertyStatus,
} from './enums/property.enum';
import { PropertiesService } from './properties.service';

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
    amenities: [{ id: 1, name: 'Parking', icon: 'car' } as Amenity],
    ...overrides,
  };
}

function createQueryBuilderMock(items: Property[], total: number) {
  const qb = {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getManyAndCount: jest.fn().mockResolvedValue([items, total]),
  };
  return qb;
}

describe('PropertiesService', () => {
  let service: PropertiesService;
  let createQueryBuilderMockFn: jest.Mock;
  let findOneMock: jest.Mock;
  let findOneByMock: jest.Mock;
  let saveMock: jest.Mock;
  let softDeleteMock: jest.Mock;
  let queryMock: jest.Mock;
  let propertyTypeFindOneByMock: jest.Mock;
  let amenityFindByMock: jest.Mock;
  let userFindOneMock: jest.Mock;
  let favoriteFindMock: jest.Mock;
  let transactionMock: jest.Mock;

  beforeEach(async () => {
    createQueryBuilderMockFn = jest.fn();
    findOneMock = jest.fn();
    findOneByMock = jest.fn();
    saveMock = jest.fn();
    softDeleteMock = jest.fn();
    queryMock = jest.fn().mockResolvedValue([]);
    propertyTypeFindOneByMock = jest.fn();
    amenityFindByMock = jest.fn();
    userFindOneMock = jest.fn();
    favoriteFindMock = jest.fn().mockResolvedValue([]);
    transactionMock = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ...unitProviders(),
        PropertiesService,
        {
          provide: getRepositoryToken(Property),
          useValue: {
            createQueryBuilder: createQueryBuilderMockFn,
            findOne: findOneMock,
            findOneBy: findOneByMock,
            exists: jest.fn().mockResolvedValue(false),
            save: saveMock,
            softDelete: softDeleteMock,
            query: queryMock,
          },
        },
        {
          provide: getRepositoryToken(PropertyType),
          useValue: {
            findOneBy: propertyTypeFindOneByMock,
            existsBy: jest.fn().mockResolvedValue(true),
          },
        },
        {
          provide: getRepositoryToken(Amenity),
          useValue: {
            findBy: amenityFindByMock,
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: userFindOneMock,
            findOneBy: jest
              .fn()
              .mockResolvedValue({ id: 10, status: UserStatus.ACTIVE }),
          },
        },
        {
          provide: getRepositoryToken(Favorite),
          useValue: {
            find: favoriteFindMock,
          },
        },
        {
          provide: getRepositoryToken(Development),
          useValue: { existsBy: jest.fn().mockResolvedValue(true) },
        },
        {
          provide: DataSource,
          useValue: {
            transaction: transactionMock,
            query: jest.fn().mockResolvedValue([{ held: false, mine: false }]),
          },
        },
      ],
    }).compile();

    service = module.get<PropertiesService>(PropertiesService);
  });

  describe('findAll', () => {
    it('should omit agent phone and return isFavorite=false for guests', async () => {
      const qb = createQueryBuilderMock([makeProperty()], 1);
      createQueryBuilderMockFn.mockReturnValue(qb);

      const result = await service.findAll({});

      expect(result.meta).toEqual({
        page: 1,
        limit: 12,
        total: 1,
        totalPages: 1,
      });
      expect(result.data[0].isFavorite).toBe(false);
      expect(result.data[0].agent).toEqual({
        id: 10,
        firstName: 'Maria',
        lastName: 'Santos',
        name: 'Maria Santos',
        initials: 'MS',
        slug: 'maria-santos',
        prcVerified: false,
        photoUrl: null,
      });
      expect('phone' in result.data[0].agent).toBe(false);
      expect('canPayOnline' in result.data[0]).toBe(false);
      expect(favoriteFindMock).not.toHaveBeenCalled();
    });

    it('should include agent phone and isFavorite for authenticated users', async () => {
      const qb = createQueryBuilderMock([makeProperty({ id: 7 })], 1);
      createQueryBuilderMockFn.mockReturnValue(qb);
      favoriteFindMock.mockResolvedValue([{ propertyId: 7 }]);

      const result = await service.findAll(
        {
          q: 'Libertad',
          listingType: ListingType.SALE,
          typeId: 1,
          barangay: 'Libertad',
          minPrice: 1000000,
          maxPrice: 5000000,
          bedrooms: 2,
          bathrooms: 1,
          amenityIds: '1,2',
          isNewDevelopment: true,
          sort: PropertySort.PRICE_ASC,
        },
        { id: 99, role: Role.CLIENT },
      );

      expect(result.data[0].isFavorite).toBe(true);
      expect(result.data[0].agent.phone).toBe('09171234567');
      expect(qb.orderBy).toHaveBeenCalledWith('property.price', 'ASC');
    });

    it('should throw BadRequestException when minPrice exceeds maxPrice', async () => {
      await expect(
        service.findAll({ minPrice: 5000000, maxPrice: 1000000 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when amenityIds contains non-integer values', async () => {
      await expect(
        service.findAll({ amenityIds: '1,abc' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('findMine', () => {
    it('should return paginated listings owned by the logged-in agent', async () => {
      const qb = createQueryBuilderMock([makeProperty({ agentId: 10 })], 1);
      createQueryBuilderMockFn.mockReturnValue(qb);

      const result = await service.findMine(
        { page: 1, limit: 10 },
        { id: 10, role: Role.AGENT },
      );

      expect(qb.where).toHaveBeenCalledWith('property.agentId = :agentId', {
        agentId: 10,
      });
      expect(result.data).toHaveLength(1);
      expect(result.data[0].agent.phone).toBe('09171234567');
    });
  });

  describe('findOne', () => {
    it('should throw NotFoundException when property is missing', async () => {
      findOneMock.mockResolvedValue(null);

      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });

    it('should return detail with privacy applied for authenticated user', async () => {
      findOneMock.mockResolvedValue(makeProperty({ id: 5 }));
      favoriteFindMock.mockResolvedValue([{ propertyId: 5 }]);

      const result = await service.findOne(5, { id: 50, role: Role.CLIENT });

      expect(result.isFavorite).toBe(true);
      expect(result.agent.phone).toBe('09171234567');
    });
  });

  describe('create', () => {
    const makeCreateDto = (
      overrides: Partial<CreatePropertyDto> = {},
    ): CreatePropertyDto => ({
      title: 'Modern House in Libertad',
      description: 'Clean house near highway',
      price: 3500000,
      reservationFee: 5000,
      listingType: ListingType.SALE,
      typeId: 1,
      address: {
        street: '123 J.C. Aquino Ave',
        barangay: 'Libertad',
        city: 'Butuan City',
        province: 'Agusan del Norte',
      },
      ...overrides,
    });

    it('should reject agent caller passing agentId', async () => {
      await expect(
        service.create(makeCreateDto({ agentId: 10 }), {
          id: 10,
          role: Role.AGENT,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject admin caller without agentId', async () => {
      await expect(
        service.create(makeCreateDto(), { id: 1, role: Role.ADMIN }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject admin caller with non-active or non-agent agentId', async () => {
      userFindOneMock.mockResolvedValue({
        id: 20,
        status: UserStatus.ACTIVE,
        role: { name: Role.CLIENT },
      });

      await expect(
        service.create(makeCreateDto({ agentId: 20 }), {
          id: 1,
          role: Role.ADMIN,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject reservationFee greater than price', async () => {
      await expect(
        service.create(
          makeCreateDto({ price: 1000, reservationFee: 2000 }),
          { id: 10, role: Role.AGENT },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should create address and property in one transaction for agent', async () => {
      propertyTypeFindOneByMock.mockResolvedValue({ id: 1, name: 'House' });
      const addressSave = jest.fn().mockResolvedValue({ id: 100 });
      const propertySave = jest.fn().mockResolvedValue({ id: 1 });

      transactionMock.mockImplementation(
        async (cb: (manager: unknown) => Promise<number>) =>
          cb({
            getRepository: (entity: unknown) => {
              if (entity === Address) {
                return {
                  create: (data: unknown) => data,
                  save: addressSave,
                };
              }
              return {
                create: (data: unknown) => data,
                save: propertySave,
              };
            },
          }),
      );
      findOneMock.mockResolvedValue(makeProperty({ id: 1 }));

      const result = await service.create(makeCreateDto(), {
        id: 10,
        role: Role.AGENT,
      });

      expect(addressSave).toHaveBeenCalledTimes(1);
      expect(propertySave).toHaveBeenCalledTimes(1);
      expect(result.id).toBe(1);
    });
  });

  describe('update', () => {
    it('should throw ForbiddenException when non-owner agent updates', async () => {
      findOneMock.mockResolvedValue(makeProperty({ agentId: 10 }));

      await expect(
        service.update(1, { title: 'Updated Title' }, { id: 99, role: Role.AGENT }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw BadRequestException when updated reservationFee exceeds price', async () => {
      findOneMock.mockResolvedValue(makeProperty({ agentId: 10, price: 5000 }));

      await expect(
        service.update(
          1,
          { reservationFee: 6000 },
          { id: 10, role: Role.AGENT },
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('updateStatus', () => {
    it('should throw INVALID_STATUS_TRANSITION on disallowed transition', async () => {
      findOneByMock.mockResolvedValue(
        makeProperty({ agentId: 10, status: PropertyStatus.SOLD }),
      );

      await expect(
        service.updateStatus(
          1,
          { status: PropertyStatus.AVAILABLE },
          { id: 10, role: Role.AGENT },
        ),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.INVALID_STATUS_TRANSITION },
      });
    });

    it('should throw CONFLICT when a confirmed reservation exists', async () => {
      findOneByMock.mockResolvedValue(
        makeProperty({ agentId: 10, status: PropertyStatus.RESERVED }),
      );
      queryMock.mockResolvedValue([{ '?column?': 1 }]);

      await expect(
        service.updateStatus(
          1,
          { status: PropertyStatus.AVAILABLE },
          { id: 10, role: Role.AGENT },
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should update status when transition is valid and no confirmed reservation exists', async () => {
      const property = makeProperty({
        agentId: 10,
        status: PropertyStatus.AVAILABLE,
      });
      findOneByMock.mockResolvedValue(property);
      queryMock.mockResolvedValue([]);
      saveMock.mockResolvedValue(
        makeProperty({ status: PropertyStatus.RESERVED }),
      );
      findOneMock.mockResolvedValue(
        makeProperty({ status: PropertyStatus.RESERVED }),
      );

      const result = await service.updateStatus(
        1,
        { status: PropertyStatus.RESERVED },
        { id: 10, role: Role.AGENT },
      );

      expect(result.status).toBe(PropertyStatus.RESERVED);
    });
  });

  describe('updateAmenities', () => {
    it('should throw NotFoundException if any amenityId does not exist', async () => {
      findOneByMock.mockResolvedValue(makeProperty({ agentId: 10 }));
      amenityFindByMock.mockResolvedValue([{ id: 1 }]);

      await expect(
        service.updateAmenities(
          1,
          { amenityIds: [1, 999] },
          { id: 10, role: Role.AGENT },
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should replace property amenities in a transaction', async () => {
      findOneByMock.mockResolvedValue(makeProperty({ agentId: 10 }));
      amenityFindByMock.mockResolvedValue([{ id: 1 }, { id: 2 }]);
      const managerQuery = jest.fn().mockResolvedValue([]);
      transactionMock.mockImplementation(
        async (cb: (manager: { query: jest.Mock }) => Promise<void>) =>
          cb({ query: managerQuery }),
      );
      findOneMock.mockResolvedValue(makeProperty());

      await service.updateAmenities(
        1,
        { amenityIds: [1, 2] },
        { id: 10, role: Role.AGENT },
      );

      expect(managerQuery).toHaveBeenCalledTimes(2);
    });
  });

  describe('remove', () => {
    it('should soft delete property for owner agent', async () => {
      findOneByMock.mockResolvedValue(makeProperty({ id: 1, agentId: 10 }));
      softDeleteMock.mockResolvedValue({ affected: 1 });

      await expect(
        service.remove(1, { id: 10, role: Role.AGENT }),
      ).resolves.toBeUndefined();
      expect(softDeleteMock).toHaveBeenCalledWith(1);
    });

    it('should throw ForbiddenException when non-owner agent deletes', async () => {
      findOneByMock.mockResolvedValue(makeProperty({ id: 1, agentId: 10 }));

      await expect(
        service.remove(1, { id: 22, role: Role.AGENT }),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
