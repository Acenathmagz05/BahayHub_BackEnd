import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Appointment } from '../appointments/entities/appointment.entity';
import { Inquiry } from '../inquiries/entities/inquiry.entity';
import { Property } from '../properties/entities/property.entity';
import { Reservation } from '../reservations/entities/reservation.entity';
import { User } from '../users/entities/user.entity';
import { AdminService } from './admin.service';

interface MockQb {
  innerJoin: jest.Mock;
  select: jest.Mock;
  addSelect: jest.Mock;
  where: jest.Mock;
  groupBy: jest.Mock;
  getRawMany: jest.Mock;
}

function createMockQueryBuilder(
  rows: Array<{ key: string; count: string | number }>,
): MockQb {
  const qb: MockQb = {
    innerJoin: jest.fn(),
    select: jest.fn(),
    addSelect: jest.fn(),
    where: jest.fn(),
    groupBy: jest.fn(),
    getRawMany: jest.fn().mockResolvedValue(rows),
  };
  qb.innerJoin.mockReturnValue(qb);
  qb.select.mockReturnValue(qb);
  qb.addSelect.mockReturnValue(qb);
  qb.where.mockReturnValue(qb);
  qb.groupBy.mockReturnValue(qb);
  return qb;
}

describe('AdminService', () => {
  let service: AdminService;
  let userCreateQbMock: jest.Mock;
  let propertyCreateQbMock: jest.Mock;
  let inquiryCreateQbMock: jest.Mock;
  let appointmentCreateQbMock: jest.Mock;
  let reservationCreateQbMock: jest.Mock;

  beforeEach(async () => {
    userCreateQbMock = jest.fn();
    propertyCreateQbMock = jest.fn();
    inquiryCreateQbMock = jest.fn();
    appointmentCreateQbMock = jest.fn();
    reservationCreateQbMock = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminService,
        {
          provide: getRepositoryToken(User),
          useValue: { createQueryBuilder: userCreateQbMock },
        },
        {
          provide: getRepositoryToken(Property),
          useValue: { createQueryBuilder: propertyCreateQbMock },
        },
        {
          provide: getRepositoryToken(Inquiry),
          useValue: { createQueryBuilder: inquiryCreateQbMock },
        },
        {
          provide: getRepositoryToken(Appointment),
          useValue: { createQueryBuilder: appointmentCreateQbMock },
        },
        {
          provide: getRepositoryToken(Reservation),
          useValue: { createQueryBuilder: reservationCreateQbMock },
        },
      ],
    }).compile();

    service = module.get<AdminService>(AdminService);
  });

  it('returns aggregated counts as JS numbers and zero-fills missing statuses', async () => {
    const userRoleQb = createMockQueryBuilder([
      { key: 'admin', count: '1' },
      { key: 'agent', count: '3' },
      { key: 'client', count: '5' },
    ]);
    const userStatusQb = createMockQueryBuilder([
      { key: 'active', count: '8' },
      { key: 'suspended', count: '1' },
    ]);
    userCreateQbMock
      .mockReturnValueOnce(userRoleQb)
      .mockReturnValueOnce(userStatusQb);

    const propertyQb = createMockQueryBuilder([
      { key: 'available', count: '10' },
      { key: 'reserved', count: '2' },
    ]);
    propertyCreateQbMock.mockReturnValueOnce(propertyQb);

    const inquiryQb = createMockQueryBuilder([
      { key: 'new', count: '4' },
      { key: 'replied', count: '3' },
    ]);
    inquiryCreateQbMock.mockReturnValueOnce(inquiryQb);

    const appointmentQb = createMockQueryBuilder([
      { key: 'pending', count: '2' },
      { key: 'completed', count: '5' },
    ]);
    appointmentCreateQbMock.mockReturnValueOnce(appointmentQb);

    const reservationQb = createMockQueryBuilder([
      { key: 'pending', count: '3' },
      { key: 'confirmed', count: '1' },
    ]);
    reservationCreateQbMock.mockReturnValueOnce(reservationQb);

    const stats = await service.getStats();

    expect(stats).toEqual({
      users: {
        total: 9,
        byRole: { admin: 1, agent: 3, client: 5 },
        byStatus: { active: 8, pending: 0, inactive: 0, suspended: 1 },
      },
      properties: {
        total: 12,
        byStatus: { available: 10, reserved: 2, sold: 0, rented: 0 },
      },
      inquiries: {
        total: 7,
        byStatus: { new: 4, read: 0, replied: 3, closed: 0 },
      },
      appointments: {
        total: 7,
        byStatus: { pending: 2, confirmed: 0, cancelled: 0, completed: 5 },
      },
      reservations: {
        total: 4,
        byStatus: {
          pending: 3,
          confirmed: 1,
          declined: 0,
          cancelled: 0,
          expired: 0,
        },
      },
    });

    expect(typeof stats.users.total).toBe('number');
    expect(typeof stats.properties.byStatus.sold).toBe('number');
    expect(typeof stats.reservations.byStatus.pending).toBe('number');

    expect(userRoleQb.where).toHaveBeenCalledWith('u.deletedAt IS NULL');
    expect(userStatusQb.where).toHaveBeenCalledWith('u.deletedAt IS NULL');
    expect(propertyQb.where).toHaveBeenCalledWith('p.deletedAt IS NULL');
    expect(appointmentQb.innerJoin).toHaveBeenCalledWith('a.status', 's');
  });

  it('zero-fills every field when all tables are empty', async () => {
    userCreateQbMock
      .mockReturnValueOnce(createMockQueryBuilder([]))
      .mockReturnValueOnce(createMockQueryBuilder([]));
    propertyCreateQbMock.mockReturnValueOnce(createMockQueryBuilder([]));
    inquiryCreateQbMock.mockReturnValueOnce(createMockQueryBuilder([]));
    appointmentCreateQbMock.mockReturnValueOnce(createMockQueryBuilder([]));
    reservationCreateQbMock.mockReturnValueOnce(createMockQueryBuilder([]));

    const stats = await service.getStats();

    expect(stats).toEqual({
      users: {
        total: 0,
        byRole: { admin: 0, agent: 0, client: 0 },
        byStatus: { active: 0, pending: 0, inactive: 0, suspended: 0 },
      },
      properties: {
        total: 0,
        byStatus: { available: 0, reserved: 0, sold: 0, rented: 0 },
      },
      inquiries: {
        total: 0,
        byStatus: { new: 0, read: 0, replied: 0, closed: 0 },
      },
      appointments: {
        total: 0,
        byStatus: { pending: 0, confirmed: 0, cancelled: 0, completed: 0 },
      },
      reservations: {
        total: 0,
        byStatus: {
          pending: 0,
          confirmed: 0,
          declined: 0,
          cancelled: 0,
          expired: 0,
        },
      },
    });
  });
});
