import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { APPOINTMENT_STATUS_IDS } from './appointment-statuses.constants';
import { AppointmentStatusesService } from './appointment-statuses.service';
import { AppointmentStatus } from './entities/appointment-status.entity';

describe('AppointmentStatusesService', () => {
  let service: AppointmentStatusesService;
  let findMock: jest.Mock;

  beforeEach(async () => {
    findMock = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AppointmentStatusesService,
        {
          provide: getRepositoryToken(AppointmentStatus),
          useValue: {
            find: findMock,
          },
        },
      ],
    }).compile();

    service = module.get<AppointmentStatusesService>(
      AppointmentStatusesService,
    );
  });

  it('should return all appointment statuses ordered by sortOrder ASC', async () => {
    const statuses: AppointmentStatus[] = [
      {
        id: APPOINTMENT_STATUS_IDS.pending,
        name: 'pending',
        label: 'Pending',
        description: 'Viewing request awaiting agent confirmation',
        isFinal: false,
        sortOrder: 1,
      },
      {
        id: APPOINTMENT_STATUS_IDS.confirmed,
        name: 'confirmed',
        label: 'Confirmed',
        description: 'Viewing appointment confirmed by the agent',
        isFinal: false,
        sortOrder: 2,
      },
    ];
    findMock.mockResolvedValue(statuses);

    const result = await service.findAll();

    expect(findMock).toHaveBeenCalledWith({
      select: {
        id: true,
        name: true,
        label: true,
        description: true,
        isFinal: true,
        sortOrder: true,
      },
      order: { sortOrder: 'ASC' },
    });
    expect(result).toEqual(statuses);
  });

  it('should expose expected APPOINTMENT_STATUS_IDS constants', () => {
    expect(APPOINTMENT_STATUS_IDS).toEqual({
      pending: 1,
      confirmed: 2,
      cancelled: 3,
      completed: 4,
    });
  });
});
