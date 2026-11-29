import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, QueryFailedError } from 'typeorm';
import { ErrorCode, Role } from '../common';
import { Property } from '../properties/entities/property.entity';
import { ListingType, PropertyStatus } from '../properties/enums/property.enum';
import { User } from '../users/entities/user.entity';
import { Reservation } from './entities/reservation.entity';
import { ReservationStatus } from './enums/reservation-status.enum';
import { ReservationsService } from './reservations.service';

function makeProperty(overrides: Partial<Property> = {}): Property {
  return {
    id: 10,
    agentId: 30,
    title: 'Modern House in Libertad',
    listingType: ListingType.SALE,
    status: PropertyStatus.AVAILABLE,
    ...overrides,
  } as Property;
}

function makeReservation(overrides: Partial<Reservation> = {}): Reservation {
  return {
    id: 1,
    propertyId: 10,
    clientId: 20,
    status: ReservationStatus.PENDING,
    notes: 'Interested in reserving',
    confirmedAt: null,
    cancelledAt: null,
    completedAt: null,
    cancelReason: null,
    createdAt: new Date('2026-11-29T00:00:00.000Z'),
    updatedAt: new Date('2026-11-29T00:00:00.000Z'),
    property: makeProperty(),
    client: {
      id: 20,
      firstName: 'Juan',
      lastName: 'Dela Cruz',
      phone: '09171234567',
    } as User,
    ...overrides,
  };
}

describe('ReservationsService', () => {
  let service: ReservationsService;
  let resFindOneMock: jest.Mock;
  let resCreateMock: jest.Mock;
  let resSaveMock: jest.Mock;
  let resCreateQbMock: jest.Mock;
  let propFindOneByMock: jest.Mock;
  let transactionMock: jest.Mock;

  beforeEach(async () => {
    resFindOneMock = jest.fn();
    resCreateMock = jest.fn((data: Partial<Reservation>) =>
      Object.assign(makeReservation(), data),
    );
    resSaveMock = jest.fn();
    resCreateQbMock = jest.fn();
    propFindOneByMock = jest.fn();
    transactionMock = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReservationsService,
        {
          provide: getRepositoryToken(Reservation),
          useValue: {
            findOne: resFindOneMock,
            create: resCreateMock,
            save: resSaveMock,
            createQueryBuilder: resCreateQbMock,
          },
        },
        {
          provide: getRepositoryToken(Property),
          useValue: {
            findOneBy: propFindOneByMock,
          },
        },
        {
          provide: DataSource,
          useValue: {
            transaction: transactionMock,
          },
        },
      ],
    }).compile();

    service = module.get<ReservationsService>(ReservationsService);
  });

  describe('create', () => {
    it('should create a pending reservation when property is available and no active reservation exists', async () => {
      propFindOneByMock.mockResolvedValue(makeProperty());
      resFindOneMock
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(makeReservation());
      resSaveMock.mockResolvedValue(makeReservation({ id: 1 }));

      const result = await service.create(
        10,
        { notes: 'Interested in reserving' },
        { id: 20, role: Role.CLIENT },
      );

      expect(result.status).toBe(ReservationStatus.PENDING);
      expect(result.propertyId).toBe(10);
      expect(result.clientId).toBe(20);
    });

    it('should throw NOT_FOUND if property does not exist', async () => {
      propFindOneByMock.mockResolvedValue(null);

      await expect(
        service.create(999, {}, { id: 20, role: Role.CLIENT }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw PROPERTY_NOT_RESERVABLE if property is not available', async () => {
      propFindOneByMock.mockResolvedValue(
        makeProperty({ status: PropertyStatus.RESERVED }),
      );

      await expect(
        service.create(10, {}, { id: 20, role: Role.CLIENT }),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.PROPERTY_NOT_RESERVABLE },
      });
    });

    it('should throw RESERVATION_ALREADY_ACTIVE if client already has pending or confirmed reservation', async () => {
      propFindOneByMock.mockResolvedValue(makeProperty());
      resFindOneMock.mockResolvedValue(makeReservation());

      await expect(
        service.create(10, {}, { id: 20, role: Role.CLIENT }),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.RESERVATION_ALREADY_ACTIVE },
      });
    });

    it('should map Postgres 23505 on create to RESERVATION_ALREADY_ACTIVE', async () => {
      propFindOneByMock.mockResolvedValue(makeProperty());
      resFindOneMock.mockResolvedValue(null);
      resSaveMock.mockRejectedValue(
        new QueryFailedError('INSERT', [], { code: '23505' } as never),
      );

      await expect(
        service.create(10, {}, { id: 20, role: Role.CLIENT }),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.RESERVATION_ALREADY_ACTIVE },
      });
    });
  });

  describe('findAll', () => {
    it('should scope query to clientId for CLIENT role and apply filters', async () => {
      const qb = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[makeReservation()], 1]),
      };
      resCreateQbMock.mockReturnValue(qb);

      const result = await service.findAll(
        { page: 1, limit: 12, status: ReservationStatus.PENDING, propertyId: 10 },
        { id: 20, role: Role.CLIENT },
      );

      expect(qb.andWhere).toHaveBeenCalledWith(
        'reservation.clientId = :clientId',
        { clientId: 20 },
      );
      expect(qb.andWhere).toHaveBeenCalledWith(
        'reservation.status = :status',
        { status: ReservationStatus.PENDING },
      );
      expect(qb.andWhere).toHaveBeenCalledWith(
        'reservation.propertyId = :propertyId',
        { propertyId: 10 },
      );
      expect(result.meta).toEqual({
        page: 1,
        limit: 12,
        total: 1,
        totalPages: 1,
      });
    });

    it('should scope query to agentId for AGENT role', async () => {
      const qb = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      };
      resCreateQbMock.mockReturnValue(qb);

      await service.findAll({}, { id: 30, role: Role.AGENT });

      expect(qb.andWhere).toHaveBeenCalledWith('property.agentId = :agentId', {
        agentId: 30,
      });
    });
  });

  describe('findOne', () => {
    it('should allow involved client, listing agent, and admin, and reject others with FORBIDDEN', async () => {
      resFindOneMock.mockResolvedValue(makeReservation());

      await expect(
        service.findOne(1, { id: 20, role: Role.CLIENT }),
      ).resolves.toMatchObject({ id: 1 });
      await expect(
        service.findOne(1, { id: 30, role: Role.AGENT }),
      ).resolves.toMatchObject({ id: 1 });
      await expect(
        service.findOne(1, { id: 99, role: Role.ADMIN }),
      ).resolves.toMatchObject({ id: 1 });

      await expect(
        service.findOne(1, { id: 21, role: Role.CLIENT }),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.findOne(1, { id: 31, role: Role.AGENT }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('update', () => {
    function setupTx(
      reservation: Reservation | null,
      property: Property | null,
      saveResImpl?: jest.Mock,
      savePropImpl?: jest.Mock,
      updateExecImpl?: jest.Mock,
    ) {
      const resLockQb = {
        setLock: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(reservation),
      };
      const resUpdateQb = {
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        execute: updateExecImpl ?? jest.fn().mockResolvedValue({ affected: 1 }),
      };
      const propLockQb = {
        setLock: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(property),
      };

      const resRepo = {
        createQueryBuilder: jest
          .fn()
          .mockReturnValueOnce(resLockQb)
          .mockReturnValueOnce(resUpdateQb),
        save: saveResImpl ?? jest.fn().mockImplementation((r) => Promise.resolve(r)),
      };
      const propRepo = {
        createQueryBuilder: jest.fn().mockReturnValue(propLockQb),
        findOneBy: jest.fn().mockResolvedValue(property),
        save: savePropImpl ?? jest.fn().mockImplementation((p) => Promise.resolve(p)),
      };

      transactionMock.mockImplementation(
        async (cb: (manager: unknown) => Promise<unknown>) =>
          cb({
            getRepository: (entity: unknown) =>
              entity === Reservation ? resRepo : propRepo,
          }),
      );

      return { resRepo, propRepo, resUpdateQb };
    }

    it('should confirm pending reservation, lock property, and set property status to reserved', async () => {
      const reservation = makeReservation({ status: ReservationStatus.PENDING });
      const property = makeProperty({ status: PropertyStatus.AVAILABLE });
      const saveRes = jest.fn().mockResolvedValue(reservation);
      const saveProp = jest.fn().mockResolvedValue(property);
      setupTx(reservation, property, saveRes, saveProp);

      resFindOneMock.mockResolvedValue(
        makeReservation({
          status: ReservationStatus.CONFIRMED,
          confirmedAt: new Date(),
          property: makeProperty({ status: PropertyStatus.RESERVED }),
        }),
      );

      const result = await service.update(
        1,
        { status: ReservationStatus.CONFIRMED },
        { id: 30, role: Role.AGENT },
      );

      expect(saveProp).toHaveBeenCalledWith(
        expect.objectContaining({ status: PropertyStatus.RESERVED }),
      );
      expect(saveRes).toHaveBeenCalledWith(
        expect.objectContaining({
          status: ReservationStatus.CONFIRMED,
          confirmedAt: expect.any(Date) as Date,
        }),
      );
      expect(result.status).toBe(ReservationStatus.CONFIRMED);
    });

    it('should throw PROPERTY_ALREADY_RESERVED when confirming on non-available property', async () => {
      const reservation = makeReservation({ status: ReservationStatus.PENDING });
      const property = makeProperty({ status: PropertyStatus.RESERVED });
      setupTx(reservation, property);

      await expect(
        service.update(
          1,
          { status: ReservationStatus.CONFIRMED },
          { id: 30, role: Role.AGENT },
        ),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.PROPERTY_ALREADY_RESERVED },
      });
    });

    it('should map Postgres 23505 during confirm to PROPERTY_ALREADY_RESERVED', async () => {
      const reservation = makeReservation({ status: ReservationStatus.PENDING });
      const property = makeProperty({ status: PropertyStatus.AVAILABLE });
      const saveRes = jest
        .fn()
        .mockRejectedValue(
          new QueryFailedError('UPDATE', [], { code: '23505' } as never),
        );
      setupTx(reservation, property, saveRes);

      await expect(
        service.update(
          1,
          { status: ReservationStatus.CONFIRMED },
          { id: 30, role: Role.AGENT },
        ),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.PROPERTY_ALREADY_RESERVED },
      });
    });

    it('should allow client to cancel own pending reservation', async () => {
      const reservation = makeReservation({ status: ReservationStatus.PENDING });
      const property = makeProperty({ status: PropertyStatus.AVAILABLE });
      const saveRes = jest.fn().mockResolvedValue(reservation);
      setupTx(reservation, property, saveRes);

      resFindOneMock.mockResolvedValue(
        makeReservation({
          status: ReservationStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelReason: 'Changed mind',
        }),
      );

      const result = await service.update(
        1,
        { status: ReservationStatus.CANCELLED, cancelReason: 'Changed mind' },
        { id: 20, role: Role.CLIENT },
      );

      expect(saveRes).toHaveBeenCalledWith(
        expect.objectContaining({
          status: ReservationStatus.CANCELLED,
          cancelledAt: expect.any(Date) as Date,
          cancelReason: 'Changed mind',
        }),
      );
      expect(result.status).toBe(ReservationStatus.CANCELLED);
    });

    it('should forbid client from confirming or cancelling another client reservation', async () => {
      const reservation = makeReservation({ status: ReservationStatus.PENDING });
      const property = makeProperty();
      setupTx(reservation, property);

      await expect(
        service.update(
          1,
          { status: ReservationStatus.CONFIRMED },
          { id: 20, role: Role.CLIENT },
        ),
      ).rejects.toThrow(ForbiddenException);

      setupTx(reservation, property);
      await expect(
        service.update(
          1,
          { status: ReservationStatus.CANCELLED },
          { id: 21, role: Role.CLIENT },
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should return property to available when agent cancels confirmed reservation', async () => {
      const reservation = makeReservation({
        status: ReservationStatus.CONFIRMED,
        confirmedAt: new Date(),
      });
      const property = makeProperty({ status: PropertyStatus.RESERVED });
      const saveProp = jest.fn().mockResolvedValue(property);
      const saveRes = jest.fn().mockResolvedValue(reservation);
      setupTx(reservation, property, saveRes, saveProp);

      resFindOneMock.mockResolvedValue(
        makeReservation({
          status: ReservationStatus.CANCELLED,
          cancelledAt: new Date(),
          property: makeProperty({ status: PropertyStatus.AVAILABLE }),
        }),
      );

      await service.update(
        1,
        { status: ReservationStatus.CANCELLED, cancelReason: 'Backed out' },
        { id: 30, role: Role.AGENT },
      );

      expect(saveProp).toHaveBeenCalledWith(
        expect.objectContaining({ status: PropertyStatus.AVAILABLE }),
      );
    });

    it('should complete confirmed reservation, set sold/rented, and auto-cancel other pending ones', async () => {
      const reservation = makeReservation({
        status: ReservationStatus.CONFIRMED,
        confirmedAt: new Date(),
      });
      const property = makeProperty({
        listingType: ListingType.RENT,
        status: PropertyStatus.RESERVED,
      });
      const saveProp = jest.fn().mockResolvedValue(property);
      const saveRes = jest.fn().mockResolvedValue(reservation);
      const updateExec = jest.fn().mockResolvedValue({ affected: 2 });
      const { resUpdateQb } = setupTx(
        reservation,
        property,
        saveRes,
        saveProp,
        updateExec,
      );

      resFindOneMock.mockResolvedValue(
        makeReservation({
          status: ReservationStatus.COMPLETED,
          completedAt: new Date(),
          property: makeProperty({
            listingType: ListingType.RENT,
            status: PropertyStatus.RENTED,
          }),
        }),
      );

      await service.update(
        1,
        { status: ReservationStatus.COMPLETED },
        { id: 30, role: Role.AGENT },
      );

      expect(saveProp).toHaveBeenCalledWith(
        expect.objectContaining({ status: PropertyStatus.RENTED }),
      );
      expect(resUpdateQb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          status: ReservationStatus.CANCELLED,
          cancelReason: 'Property no longer available',
        }),
      );
      expect(updateExec).toHaveBeenCalled();
    });

    it('should throw INVALID_STATUS_TRANSITION when transitioning out of cancelled or completed', async () => {
      setupTx(
        makeReservation({ status: ReservationStatus.CANCELLED }),
        makeProperty(),
      );

      await expect(
        service.update(
          1,
          { status: ReservationStatus.CONFIRMED },
          { id: 30, role: Role.AGENT },
        ),
      ).rejects.toMatchObject({
        response: { code: ErrorCode.INVALID_STATUS_TRANSITION },
      });

      setupTx(
        makeReservation({ status: ReservationStatus.COMPLETED }),
        makeProperty(),
      );

      await expect(
        service.update(
          1,
          { status: ReservationStatus.CANCELLED },
          { id: 30, role: Role.ADMIN },
        ),
      ).rejects.toThrow(ConflictException);
    });
  });
});
