import { unitProviders } from '../../test/unit-providers';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ErrorCode, Role } from '../common';
import { Property } from '../properties/entities/property.entity';
import { ModerationStatus } from '../properties/enums/property.enum';
import { User } from '../users/entities/user.entity';
import { InquiryMessage } from './entities/inquiry-message.entity';
import { Inquiry } from './entities/inquiry.entity';
import {
  InquiryPriority,
  InquiryRoutingStatus,
  InquiryStatus,
} from './enums/inquiry-status.enum';
import { InquiriesService } from './inquiries.service';

function makeInquiry(overrides: Partial<Inquiry> = {}): Inquiry {
  return {
    id: 1,
    propertyId: 10,
    clientId: 20,
    message: 'Is this property still available for viewing?',
    status: InquiryStatus.NEW,
    assignedAgentId: null,
    assignedAgent: null,
    priority: InquiryPriority.NORMAL,
    routingStatus: InquiryRoutingStatus.NEW,
    createdAt: new Date('2026-11-29T00:00:00.000Z'),
    updatedAt: new Date('2026-11-29T00:00:00.000Z'),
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

function makeMessage(overrides: Partial<InquiryMessage> = {}): InquiryMessage {
  return {
    id: 100,
    inquiryId: 1,
    senderId: 30,
    message: 'Yes, it is still available.',
    createdAt: new Date('2026-11-29T01:00:00.000Z'),
    inquiry: makeInquiry(),
    sender: {
      id: 30,
      firstName: 'Maria',
      lastName: 'Santos',
    } as User,
    ...overrides,
  };
}

describe('InquiriesService', () => {
  let service: InquiriesService;
  let inquiryCreateQueryBuilderMock: jest.Mock;
  let inquiryFindOneMock: jest.Mock;
  let inquiryFindOneByMock: jest.Mock;
  let inquiryCreateMock: jest.Mock;
  let inquirySaveMock: jest.Mock;
  let inquiryRemoveMock: jest.Mock;
  let messageFindMock: jest.Mock;
  let messageFindOneMock: jest.Mock;
  let propertyFindOneByMock: jest.Mock;
  let transactionMock: jest.Mock;

  let txMessageCreateMock: jest.Mock;
  let txMessageSaveMock: jest.Mock;
  let txInquiryUpdateMock: jest.Mock;

  beforeEach(async () => {
    inquiryCreateQueryBuilderMock = jest.fn();
    inquiryFindOneMock = jest.fn();
    inquiryFindOneByMock = jest.fn();
    inquiryCreateMock = jest.fn((data: Partial<Inquiry>) =>
      Object.assign(makeInquiry(), data),
    );
    inquirySaveMock = jest.fn();
    inquiryRemoveMock = jest.fn();
    messageFindMock = jest.fn();
    messageFindOneMock = jest.fn();
    propertyFindOneByMock = jest.fn();

    txMessageCreateMock = jest.fn((data: Partial<InquiryMessage>) =>
      Object.assign(makeMessage(), data),
    );
    txMessageSaveMock = jest.fn();
    txInquiryUpdateMock = jest.fn();

    transactionMock = jest.fn(
      async (callback: (manager: unknown) => Promise<unknown>) => {
        const manager = {
          getRepository: (entity: unknown) => {
            if (entity === InquiryMessage) {
              return {
                create: txMessageCreateMock,
                save: txMessageSaveMock,
              };
            }
            if (entity === Inquiry) {
              return {
                update: txInquiryUpdateMock,
              };
            }
            return {};
          },
        };
        return callback(manager);
      },
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ...unitProviders(),
        InquiriesService,
        {
          provide: getRepositoryToken(Inquiry),
          useValue: {
            createQueryBuilder: inquiryCreateQueryBuilderMock,
            findOne: inquiryFindOneMock,
            findOneBy: inquiryFindOneByMock,
            create: inquiryCreateMock,
            save: inquirySaveMock,
            remove: inquiryRemoveMock,
          },
        },
        {
          provide: getRepositoryToken(InquiryMessage),
          useValue: {
            find: messageFindMock,
            findOne: messageFindOneMock,
          },
        },
        {
          provide: getRepositoryToken(Property),
          useValue: {
            findOneBy: propertyFindOneByMock,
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

    service = module.get<InquiriesService>(InquiriesService);
  });

  describe('create', () => {
    it('creates an inquiry with status new for an existing property', async () => {
      propertyFindOneByMock.mockResolvedValue({
        id: 10,
        agentId: 30,
        moderationStatus: ModerationStatus.PUBLISHED,
      });
      const saved = makeInquiry();
      inquirySaveMock.mockResolvedValue(saved);
      inquiryFindOneMock.mockResolvedValue(saved);

      const result = await service.create(
        10,
        { message: 'Is this property still available for viewing?' },
        { id: 20, role: Role.CLIENT },
      );

      expect(result.status).toBe(InquiryStatus.NEW);
      expect(result.propertyId).toBe(10);
      expect(result.clientId).toBe(20);
      expect(inquiryCreateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          propertyId: 10,
          clientId: 20,
          status: InquiryStatus.NEW,
        }),
      );
    });

    it('throws 404 NOT_FOUND when property is missing or soft-deleted', async () => {
      propertyFindOneByMock.mockResolvedValue(null);

      await expect(
        service.create(
          999,
          { message: 'Is this property still available for viewing?' },
          { id: 20, role: Role.CLIENT },
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('findAll', () => {
    function setupListQueryBuilder(items: Inquiry[], total: number) {
      const qb = {
        withDeleted: jest.fn().mockReturnThis(),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([items, total]),
      };
      inquiryCreateQueryBuilderMock.mockReturnValue(qb);
      return qb;
    }

    it('scopes inquiries to own clientId for CLIENT callers', async () => {
      const qb = setupListQueryBuilder([makeInquiry()], 1);

      const result = await service.findAll(
        { page: 1, limit: 12, status: InquiryStatus.NEW, propertyId: 10 },
        { id: 20, role: Role.CLIENT },
      );

      expect(qb.andWhere).toHaveBeenCalledWith(
        'inquiry.clientId = :clientId',
        { clientId: 20 },
      );
      expect(qb.andWhere).toHaveBeenCalledWith('inquiry.status = :status', {
        status: InquiryStatus.NEW,
      });
      expect(qb.andWhere).toHaveBeenCalledWith(
        'inquiry.propertyId = :propertyId',
        { propertyId: 10 },
      );
      expect(result.meta).toEqual({
        page: 1,
        limit: 12,
        total: 1,
        totalPages: 1,
      });
    });

    it('scopes inquiries to own listings for AGENT callers', async () => {
      const qb = setupListQueryBuilder([makeInquiry()], 1);

      await service.findAll({}, { id: 30, role: Role.AGENT });

      expect(qb.andWhere).toHaveBeenCalledWith(
        '(property.agentId = :agentId OR inquiry.assignedAgentId = :agentId)',
        {
          agentId: 30,
        },
      );
    });

    it('does not scope by clientId or agentId for ADMIN callers', async () => {
      const qb = setupListQueryBuilder([makeInquiry()], 1);

      await service.findAll({}, { id: 1, role: Role.ADMIN });

      expect(qb.andWhere).not.toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('returns inquiry for involved client, listing agent, and admin', async () => {
      inquiryFindOneMock.mockResolvedValue(makeInquiry());

      await expect(
        service.findOne(1, { id: 20, role: Role.CLIENT }),
      ).resolves.toMatchObject({ id: 1 });
      await expect(
        service.findOne(1, { id: 30, role: Role.AGENT }),
      ).resolves.toMatchObject({ id: 1 });
      await expect(
        service.findOne(1, { id: 1, role: Role.ADMIN }),
      ).resolves.toMatchObject({ id: 1 });
    });

    it('throws 403 FORBIDDEN for unrelated client or unrelated agent', async () => {
      inquiryFindOneMock.mockResolvedValue(makeInquiry());

      await expect(
        service.findOne(1, { id: 99, role: Role.CLIENT }),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.findOne(1, { id: 99, role: Role.AGENT }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws 404 NOT_FOUND when inquiry does not exist', async () => {
      inquiryFindOneMock.mockResolvedValue(null);

      await expect(
        service.findOne(999, { id: 1, role: Role.ADMIN }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('findMessages', () => {
    it('returns messages ordered chronologically for authorized user', async () => {
      inquiryFindOneMock.mockResolvedValue(makeInquiry());
      messageFindMock.mockResolvedValue([makeMessage()]);

      const result = await service.findMessages(1, {
        id: 20,
        role: Role.CLIENT,
      });

      expect(messageFindMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { inquiryId: 1 },
          order: { createdAt: 'ASC', id: 'ASC' },
        }),
      );
      expect(result).toHaveLength(1);
    });
  });

  describe('createMessage', () => {
    it('rejects replies on a closed inquiry with 409 INVALID_STATUS_TRANSITION', async () => {
      inquiryFindOneMock.mockResolvedValue(
        makeInquiry({ status: InquiryStatus.CLOSED }),
      );

      try {
        await service.createMessage(
          1,
          { message: 'Follow-up question' },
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

    it('auto-transitions inquiry from new/read to replied when listing agent replies', async () => {
      inquiryFindOneMock.mockResolvedValue(
        makeInquiry({ status: InquiryStatus.NEW }),
      );
      txMessageSaveMock.mockResolvedValue(makeMessage({ id: 101 }));
      messageFindOneMock.mockResolvedValue(makeMessage({ id: 101 }));

      const result = await service.createMessage(
        1,
        { message: 'Yes, Saturday at 10 AM works.' },
        { id: 30, role: Role.AGENT },
      );

      expect(result.id).toBe(101);
      expect(txInquiryUpdateMock).toHaveBeenCalledWith(
        { id: 1 },
        { status: InquiryStatus.REPLIED },
      );
    });

    it('auto-transitions inquiry from read to replied when admin replies', async () => {
      inquiryFindOneMock.mockResolvedValue(
        makeInquiry({ status: InquiryStatus.READ }),
      );
      txMessageSaveMock.mockResolvedValue(makeMessage({ id: 102 }));
      messageFindOneMock.mockResolvedValue(makeMessage({ id: 102 }));

      await service.createMessage(
        1,
        { message: 'Admin follow-up' },
        { id: 1, role: Role.ADMIN },
      );

      expect(txInquiryUpdateMock).toHaveBeenCalledWith(
        { id: 1 },
        { status: InquiryStatus.REPLIED },
      );
    });

    it('does not auto-transition status when client replies', async () => {
      inquiryFindOneMock.mockResolvedValue(
        makeInquiry({ status: InquiryStatus.NEW }),
      );
      txMessageSaveMock.mockResolvedValue(makeMessage({ id: 103, senderId: 20 }));
      messageFindOneMock.mockResolvedValue(
        makeMessage({ id: 103, senderId: 20 }),
      );

      await service.createMessage(
        1,
        { message: 'Adding more details' },
        { id: 20, role: Role.CLIENT },
      );

      expect(txInquiryUpdateMock).not.toHaveBeenCalled();
    });
  });

  describe('updateStatus', () => {
    it.each([
      [InquiryStatus.NEW, InquiryStatus.READ],
      [InquiryStatus.NEW, InquiryStatus.CLOSED],
      [InquiryStatus.READ, InquiryStatus.CLOSED],
      [InquiryStatus.REPLIED, InquiryStatus.CLOSED],
    ] as const)('allows transition from %s to %s', async (from, to) => {
      inquiryFindOneMock
        .mockResolvedValueOnce(makeInquiry({ status: from }))
        .mockResolvedValueOnce(makeInquiry({ status: to }));
      inquirySaveMock.mockResolvedValue(makeInquiry({ status: to }));

      const result = await service.updateStatus(
        1,
        { status: to },
        { id: 30, role: Role.AGENT },
      );

      expect(result.status).toBe(to);
    });

    it.each([
      [InquiryStatus.READ, InquiryStatus.READ],
      [InquiryStatus.REPLIED, InquiryStatus.READ],
      [InquiryStatus.CLOSED, InquiryStatus.READ],
      [InquiryStatus.CLOSED, InquiryStatus.CLOSED],
    ] as const)(
      'rejects disallowed transition from %s to %s with 409',
      async (from, to) => {
        inquiryFindOneMock.mockResolvedValue(makeInquiry({ status: from }));

        try {
          await service.updateStatus(
            1,
            { status: to },
            { id: 30, role: Role.AGENT },
          );
          fail('Expected ConflictException');
        } catch (err) {
          expect(err).toBeInstanceOf(ConflictException);
          expect((err as ConflictException).getResponse()).toMatchObject({
            code: ErrorCode.INVALID_STATUS_TRANSITION,
          });
        }
      },
    );

    it('rejects non-owner agent with 403 FORBIDDEN', async () => {
      inquiryFindOneMock.mockResolvedValue(makeInquiry());

      await expect(
        service.updateStatus(
          1,
          { status: InquiryStatus.READ },
          { id: 99, role: Role.AGENT },
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('remove', () => {
    it('deletes an existing inquiry', async () => {
      const inquiry = makeInquiry();
      inquiryFindOneByMock.mockResolvedValue(inquiry);

      await service.remove(1);

      expect(inquiryRemoveMock).toHaveBeenCalledWith(inquiry);
    });

    it('throws 404 NOT_FOUND when inquiry does not exist', async () => {
      inquiryFindOneByMock.mockResolvedValue(null);

      await expect(service.remove(999)).rejects.toThrow(NotFoundException);
    });
  });
});
