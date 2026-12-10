import { unitProviders } from '../../test/unit-providers';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ErrorCode, Role } from '../common';
import { Property } from '../properties/entities/property.entity';
import {
  ModerationStatus,
  PropertyStatus,
} from '../properties/enums/property.enum';
import { Reservation } from './entities/reservation.entity';
import { ReservationStatus } from './enums/reservation-status.enum';
import { ReservationsService } from './reservations.service';

/**
 * Rules of the decided reservations design (revision item 11). The
 * transition and race rules run against a real database in
 * test/reservations.e2e-spec.ts.
 */
describe('ReservationsService', () => {
  let service: ReservationsService;
  const client = { id: 20, role: Role.CLIENT };

  const reservationsRepo = {
    find: jest.fn(),
    update: jest.fn(),
    existsBy: jest.fn(),
    create: jest.fn((data: Partial<Reservation>) => data),
    save: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
  const propertiesRepo = { findOneBy: jest.fn() };

  const property = (overrides: Partial<Property> = {}): Property =>
    ({
      id: 5,
      agentId: 30,
      title: 'Uptown Butuan 2BR Condominium',
      status: PropertyStatus.AVAILABLE,
      moderationStatus: ModerationStatus.PUBLISHED,
      ...overrides,
    }) as Property;

  beforeEach(async () => {
    jest.clearAllMocks();
    reservationsRepo.find.mockResolvedValue([]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ...unitProviders(),
        ReservationsService,
        { provide: getRepositoryToken(Reservation), useValue: reservationsRepo },
        { provide: getRepositoryToken(Property), useValue: propertiesRepo },
        { provide: DataSource, useValue: { transaction: jest.fn(), getRepository: jest.fn() } },
        { provide: ConfigService, useValue: { get: jest.fn((_k: string, d: unknown) => d) } },
      ],
    }).compile();
    service = module.get(ReservationsService);
  });

  it('expires stale pending requests before reading', async () => {
    reservationsRepo.find.mockResolvedValue([{ id: 7 }, { id: 8 }]);
    await expect(service.expireStale()).resolves.toBe(2);
    expect(reservationsRepo.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: ReservationStatus.PENDING }),
      { status: ReservationStatus.EXPIRED },
    );
  });

  it('returns 404 for a missing or unpublished listing', async () => {
    propertiesRepo.findOneBy.mockResolvedValue(null);
    await expect(service.create(5, {}, client)).rejects.toBeInstanceOf(NotFoundException);

    propertiesRepo.findOneBy.mockResolvedValue(
      property({ moderationStatus: ModerationStatus.AWAITING_REVIEW }),
    );
    await expect(service.create(5, {}, client)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('refuses a listing that is not available or already held', async () => {
    propertiesRepo.findOneBy.mockResolvedValue(property({ status: PropertyStatus.RESERVED }));
    reservationsRepo.existsBy.mockResolvedValue(false);
    await expect(service.create(5, {}, client)).rejects.toMatchObject({
      response: { code: ErrorCode.PROPERTY_NOT_RESERVABLE },
    });

    propertiesRepo.findOneBy.mockResolvedValue(property());
    reservationsRepo.existsBy.mockResolvedValueOnce(true); // confirmed row exists
    await expect(service.create(5, {}, client)).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses a second pending request with RESERVATION_ALREADY_PENDING', async () => {
    propertiesRepo.findOneBy.mockResolvedValue(property());
    reservationsRepo.existsBy
      .mockResolvedValueOnce(false) // no confirmed reservation
      .mockResolvedValueOnce(true); // client already has a pending request
    await expect(service.create(5, {}, client)).rejects.toMatchObject({
      response: { code: ErrorCode.RESERVATION_ALREADY_PENDING },
    });
  });

  it('creates a pending request that expires after 3 days', async () => {
    propertiesRepo.findOneBy.mockResolvedValue(property());
    reservationsRepo.existsBy.mockResolvedValue(false);
    reservationsRepo.save.mockImplementation((row: Partial<Reservation>) =>
      Promise.resolve({ ...row, id: 31 }),
    );
    const qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      withDeleted: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue({
        id: 31,
        propertyId: 5,
        clientId: 20,
        appointmentId: null,
        status: ReservationStatus.PENDING,
        note: null,
        decidedBy: null,
        decidedAt: null,
        decisionNote: null,
        expiresAt: new Date(Date.now() + 3 * 86_400_000),
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    };
    reservationsRepo.createQueryBuilder.mockReturnValue(qb);

    const result = await service.create(5, { note: 'Hold it please' }, client);

    const saved = reservationsRepo.save.mock.calls[0][0] as Reservation;
    expect(saved.status).toBe(ReservationStatus.PENDING);
    expect(saved.clientId).toBe(20);
    const hold = saved.expiresAt.getTime() - Date.now();
    expect(hold).toBeGreaterThan(2.99 * 86_400_000);
    expect(hold).toBeLessThanOrEqual(3 * 86_400_000);
    expect(result.status).toBe(ReservationStatus.PENDING);
  });
});
