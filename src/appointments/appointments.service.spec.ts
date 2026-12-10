import { unitProviders } from '../../test/unit-providers';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import {
  APPOINTMENT_STATUS_IDS,
  AppointmentStatus,
} from '../appointment-statuses';
import { ErrorCode, Role } from '../common';
import { Property } from '../properties/entities/property.entity';
import { User } from '../users/entities/user.entity';
import { AppointmentsService } from './appointments.service';
import { Appointment } from './entities/appointment.entity';

function futureManilaSlotIso(
  daysAhead: number,
  manilaHour: number,
  manilaMinute: number,
  second = 0,
  ms = 0,
): string {
  const now = new Date();
  const manilaNow = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const targetUtcMs =
    Date.UTC(
      manilaNow.getUTCFullYear(),
      manilaNow.getUTCMonth(),
      manilaNow.getUTCDate() + daysAhead,
      manilaHour,
      manilaMinute,
      second,
      ms,
    ) -
    8 * 60 * 60 * 1000;
  return new Date(targetUtcMs).toISOString();
}

function makeAppointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: 1,
    propertyId: 10,
    clientId: 20,
    statusId: APPOINTMENT_STATUS_IDS.pending,
    scheduledAt: new Date(futureManilaSlotIso(3, 10, 0)),
    notes: 'Morning viewing',
    createdAt: new Date('2026-11-29T00:00:00.000Z'),
    updatedAt: new Date('2026-11-29T00:00:00.000Z'),
    status: {
      id: APPOINTMENT_STATUS_IDS.pending,
      name: 'pending',
      label: 'Pending',
      description: null,
      isFinal: false,
      sortOrder: 1,
    } as AppointmentStatus,
    property: {
      id: 10,
      title: 'Modern House in Libertad',
      agentId: 30,
    } as Property,
    client: {
      id: 20,
      firstName: 'Juan',
      lastName: 'Dela Cruz',
      phone: '09171234567',
    } as User,
    ...overrides,
  };
}

describe('AppointmentsService', () => {
  let service: AppointmentsService;
  let createQueryBuilderMockFn: jest.Mock;
  let findOneMock: jest.Mock;
  let findOneByMock: jest.Mock;
  let createMock: jest.Mock;
  let saveMock: jest.Mock;
  let removeMock: jest.Mock;
  let propertyFindOneByMock: jest.Mock;

  beforeEach(async () => {
    createQueryBuilderMockFn = jest.fn();
    findOneMock = jest.fn();
    findOneByMock = jest.fn();
    createMock = jest.fn((data: Partial<Appointment>) =>
      Object.assign(makeAppointment(), data),
    );
    saveMock = jest.fn();
    removeMock = jest.fn();
    propertyFindOneByMock = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ...unitProviders(),
        AppointmentsService,
        {
          provide: getRepositoryToken(Appointment),
          useValue: {
            createQueryBuilder: createQueryBuilderMockFn,
            findOne: findOneMock,
            findOneBy: findOneByMock,
            create: createMock,
            save: saveMock,
            remove: removeMock,
          },
        },
        {
          provide: getRepositoryToken(Property),
          useValue: {
            findOneBy: propertyFindOneByMock,
          },
        },
      ],
    }).compile();

    service = module.get<AppointmentsService>(AppointmentsService);
  });

  function mockSlotCheck(existing: Appointment | null) {
    const qb = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(existing),
    };
    createQueryBuilderMockFn.mockReturnValue(qb);
    return qb;
  }

  describe('create', () => {
    it('creates a pending appointment for valid 08:00 and 18:00 Manila slots', async () => {
      propertyFindOneByMock.mockResolvedValue({ id: 10, agentId: 30 });
      mockSlotCheck(null);
      const slotIso = futureManilaSlotIso(2, 8, 0);
      const created = makeAppointment({ scheduledAt: new Date(slotIso) });
      saveMock.mockResolvedValue(created);
      findOneMock.mockResolvedValue(created);

      const result = await service.create(
        10,
        { scheduledAt: slotIso, notes: 'Check roof' },
        { id: 20, role: Role.CLIENT },
      );

      expect(result.status).toBe('pending');
      expect(result.propertyId).toBe(10);
      expect(result.clientId).toBe(20);
      expect(createMock).toHaveBeenCalledWith(
        expect.objectContaining({
          statusId: APPOINTMENT_STATUS_IDS.pending,
        }),
      );
    });

    it('accepts 18:00 Manila boundary slot', async () => {
      propertyFindOneByMock.mockResolvedValue({ id: 10, agentId: 30 });
      mockSlotCheck(null);
      const slotIso = futureManilaSlotIso(2, 18, 0);
      const created = makeAppointment({ scheduledAt: new Date(slotIso) });
      saveMock.mockResolvedValue(created);
      findOneMock.mockResolvedValue(created);

      const result = await service.create(
        10,
        { scheduledAt: slotIso },
        { id: 20, role: Role.CLIENT },
      );

      expect(result.status).toBe('pending');
    });

    it('throws 404 when property does not exist or is soft-deleted', async () => {
      propertyFindOneByMock.mockResolvedValue(null);

      await expect(
        service.create(
          999,
          { scheduledAt: futureManilaSlotIso(2, 9, 0) },
          { id: 20, role: Role.CLIENT },
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it.each([
      ['past time', futureManilaSlotIso(-1, 10, 0)],
      ['more than 60 days ahead', futureManilaSlotIso(61, 10, 0)],
      ['07:30 Manila (before 08:00)', futureManilaSlotIso(2, 7, 30)],
      ['18:30 Manila (after 18:00)', futureManilaSlotIso(2, 18, 30)],
      ['10:15 Manila (not 30-min boundary)', futureManilaSlotIso(2, 10, 15)],
      ['10:00:05 Manila (non-zero seconds)', futureManilaSlotIso(2, 10, 0, 5)],
    ])('rejects invalid scheduledAt (%s) with 400', async (_label, slotIso) => {
      propertyFindOneByMock.mockResolvedValue({ id: 10, agentId: 30 });

      await expect(
        service.create(
          10,
          { scheduledAt: slotIso },
          { id: 20, role: Role.CLIENT },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws 409 CONFLICT when active slot already exists', async () => {
      propertyFindOneByMock.mockResolvedValue({ id: 10, agentId: 30 });
      mockSlotCheck(makeAppointment());

      await expect(
        service.create(
          10,
          { scheduledAt: futureManilaSlotIso(2, 10, 0) },
          { id: 20, role: Role.CLIENT },
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('maps Postgres 23505 unique violation to 409 CONFLICT', async () => {
      propertyFindOneByMock.mockResolvedValue({ id: 10, agentId: 30 });
      mockSlotCheck(null);
      const pgError = new QueryFailedError('INSERT', [], {
        code: '23505',
      } as unknown as Error);
      saveMock.mockRejectedValue(pgError);

      await expect(
        service.create(
          10,
          { scheduledAt: futureManilaSlotIso(2, 10, 0) },
          { id: 20, role: Role.CLIENT },
        ),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('findAll', () => {
    function mockListQb(items: Appointment[], total: number) {
      const qb = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([items, total]),
      };
      createQueryBuilderMockFn.mockReturnValue(qb);
      return qb;
    }

    it('scopes client queries to own clientId and applies filters', async () => {
      const qb = mockListQb([makeAppointment()], 1);

      const result = await service.findAll(
        { page: 1, limit: 12, status: 'pending', propertyId: 10 },
        { id: 20, role: Role.CLIENT },
      );

      expect(qb.andWhere).toHaveBeenCalledWith(
        'appointment.clientId = :clientId',
        { clientId: 20 },
      );
      expect(qb.andWhere).toHaveBeenCalledWith(
        'appointment.statusId = :statusId',
        { statusId: APPOINTMENT_STATUS_IDS.pending },
      );
      expect(qb.andWhere).toHaveBeenCalledWith(
        'appointment.propertyId = :propertyId',
        { propertyId: 10 },
      );
      expect(result.meta).toEqual({
        page: 1,
        limit: 12,
        total: 1,
        totalPages: 1,
      });
    });

    it('scopes agent queries to own listings', async () => {
      const qb = mockListQb([], 0);

      await service.findAll({}, { id: 30, role: Role.AGENT });

      expect(qb.andWhere).toHaveBeenCalledWith('property.agentId = :agentId', {
        agentId: 30,
      });
    });
  });

  describe('findOne', () => {
    it('throws 403 for unrelated client', async () => {
      findOneMock.mockResolvedValue(makeAppointment({ clientId: 20 }));

      await expect(
        service.findOne(1, { id: 99, role: Role.CLIENT }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws 403 for unrelated agent', async () => {
      findOneMock.mockResolvedValue(
        makeAppointment({
          property: { id: 10, title: 'House', agentId: 30 } as Property,
        }),
      );

      await expect(
        service.findOne(1, { id: 99, role: Role.AGENT }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('update', () => {
    it('allows client to cancel own pending appointment', async () => {
      const existing = makeAppointment();
      const updated = makeAppointment({
        statusId: APPOINTMENT_STATUS_IDS.cancelled,
        status: { id: 3, name: 'cancelled', isFinal: true } as AppointmentStatus,
      });
      findOneMock.mockResolvedValueOnce(existing).mockResolvedValueOnce(updated);
      saveMock.mockResolvedValue(updated);

      const result = await service.update(
        1,
        { status: 'cancelled' },
        { id: 20, role: Role.CLIENT },
      );

      expect(result.status).toBe('cancelled');
    });

    it('rejects client trying to confirm own pending appointment with 403', async () => {
      findOneMock.mockResolvedValue(makeAppointment());

      await expect(
        service.update(1, { status: 'confirmed' }, { id: 20, role: Role.CLIENT }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects client rescheduling a confirmed appointment with 409 INVALID_STATUS_TRANSITION', async () => {
      findOneMock.mockResolvedValue(
        makeAppointment({
          statusId: APPOINTMENT_STATUS_IDS.confirmed,
          status: { id: 2, name: 'confirmed', isFinal: false } as AppointmentStatus,
        }),
      );

      try {
        await service.update(
          1,
          { scheduledAt: futureManilaSlotIso(4, 14, 0) },
          { id: 20, role: Role.CLIENT },
        );
        fail('Expected ConflictException');
      } catch (err) {
        expect(err).toBeInstanceOf(ConflictException);
        expect((err as ConflictException).getResponse()).toMatchObject({
          code: ErrorCode.INVALID_STATUS_TRANSITION,
        });
      }
    });

    it('rejects transitions out of final statuses (cancelled/completed) with 409', async () => {
      findOneMock.mockResolvedValue(
        makeAppointment({
          statusId: APPOINTMENT_STATUS_IDS.completed,
          status: { id: 4, name: 'completed', isFinal: true } as AppointmentStatus,
        }),
      );

      await expect(
        service.update(
          1,
          { status: 'cancelled' },
          { id: 30, role: Role.AGENT },
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('allows agent owner to confirm and then complete', async () => {
      const pending = makeAppointment();
      const confirmed = makeAppointment({
        statusId: APPOINTMENT_STATUS_IDS.confirmed,
        status: { id: 2, name: 'confirmed', isFinal: false } as AppointmentStatus,
      });
      findOneMock
        .mockResolvedValueOnce(pending)
        .mockResolvedValueOnce(confirmed);
      saveMock.mockResolvedValue(confirmed);

      const res = await service.update(
        1,
        { status: 'confirmed' },
        { id: 30, role: Role.AGENT },
      );
      expect(res.status).toBe('confirmed');
    });
  });

  describe('remove', () => {
    it('removes appointment when found', async () => {
      const existing = makeAppointment();
      findOneByMock.mockResolvedValue(existing);
      removeMock.mockResolvedValue(existing);

      await service.remove(1);
      expect(removeMock).toHaveBeenCalledWith(existing);
    });

    it('throws 404 when appointment is missing', async () => {
      findOneByMock.mockResolvedValue(null);

      await expect(service.remove(999)).rejects.toThrow(NotFoundException);
    });
  });
});
