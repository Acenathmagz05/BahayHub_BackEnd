import { unitProviders } from '../../test/unit-providers';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { DataSource, QueryFailedError } from 'typeorm';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { ErrorCode, Role as RoleName, UserStatus } from '../common';
import { Role } from '../roles/entities/role.entity';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let fixturePasswordHash: string;

  let userFindOneMock: jest.Mock;
  let userCreateMock: jest.Mock;
  let userSaveMock: jest.Mock;
  let userCreateQueryBuilderMock: jest.Mock;
  let roleFindOneMock: jest.Mock;
  let transactionMock: jest.Mock;

  let managerFindOneMock: jest.Mock;
  let managerSaveMock: jest.Mock;
  let managerUpdateMock: jest.Mock;
  let managerSoftDeleteMock: jest.Mock;
  let managerCreateQueryBuilderMock: jest.Mock;

  const adminRole: Role = {
    id: 1,
    name: RoleName.ADMIN,
    description: 'Administrator',
  };
  const agentRole: Role = {
    id: 2,
    name: RoleName.AGENT,
    description: 'Agent',
  };
  const clientRole: Role = {
    id: 3,
    name: RoleName.CLIENT,
    description: 'Client',
  };

  function makeUser(overrides: Partial<User> = {}): User {
    return {
      id: 10,
      roleId: clientRole.id,
      role: clientRole,
      firstName: 'Juan',
      lastName: 'Dela Cruz',
      email: 'juan@example.com',
      passwordHash: fixturePasswordHash,
      phone: '09171234567',
      status: UserStatus.ACTIVE,
      verifiedAt: null,
      photoUrl: null,
      title: null,
      about: null,
      createdAt: new Date('2026-11-29T00:00:00.000Z'),
      updatedAt: new Date('2026-11-29T00:00:00.000Z'),
      deletedAt: null,
      ...overrides,
    };
  }

  function createSelectQueryBuilderMock(options: {
    getOne?: jest.Mock;
    getManyAndCount?: jest.Mock;
    getCount?: jest.Mock;
  }) {
    const qb = {
      addSelect: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      innerJoinAndSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orWhere: jest.fn().mockReturnThis(),
      getOne: options.getOne ?? jest.fn(),
      getManyAndCount: options.getManyAndCount ?? jest.fn(),
      getCount: options.getCount ?? jest.fn(),
    };
    return qb;
  }

  function createUpdateQueryBuilderMock() {
    const qb = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    return qb;
  }

  beforeAll(async () => {
    fixturePasswordHash = await bcrypt.hash('CurrentPass123', 12);
  });

  beforeEach(async () => {
    userFindOneMock = jest.fn();
    userCreateMock = jest.fn((data: Partial<User>) => data as User);
    userSaveMock = jest.fn();
    userCreateQueryBuilderMock = jest.fn();
    roleFindOneMock = jest.fn();

    managerFindOneMock = jest.fn();
    managerSaveMock = jest.fn();
    managerUpdateMock = jest.fn();
    managerSoftDeleteMock = jest.fn();
    managerCreateQueryBuilderMock = jest.fn();

    const manager = {
      findOne: managerFindOneMock,
      save: managerSaveMock,
      update: managerUpdateMock,
      softDelete: managerSoftDeleteMock,
      createQueryBuilder: managerCreateQueryBuilderMock,
    };

    transactionMock = jest.fn(
      async (callback: (em: typeof manager) => Promise<unknown>) =>
        callback(manager),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ...unitProviders(),
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: userFindOneMock,
            create: userCreateMock,
            save: userSaveMock,
            createQueryBuilder: userCreateQueryBuilderMock,
          },
        },
        {
          provide: getRepositoryToken(Role),
          useValue: {
            findOne: roleFindOneMock,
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

    service = module.get<UsersService>(UsersService);
  });

  describe('findMe', () => {
    it('returns current user profile without passwordHash', async () => {
      const user = makeUser();
      userFindOneMock.mockResolvedValue(user);

      const result = await service.findMe(10);

      expect(userFindOneMock).toHaveBeenCalledWith({
        where: { id: 10 },
        relations: { role: true },
      });
      expect(result).toEqual({
        id: 10,
        roleId: clientRole.id,
        role: clientRole,
        firstName: 'Juan',
        lastName: 'Dela Cruz',
        name: 'Juan Dela Cruz',
        email: 'juan@example.com',
        phone: '09171234567',
        status: UserStatus.ACTIVE,
        about: null,
        photoUrl: null,
        prcVerified: false,
        title: null,
        verifiedAt: null,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      });
      expect('passwordHash' in result).toBe(false);
    });

    it('throws NotFoundException when user does not exist', async () => {
      userFindOneMock.mockResolvedValue(null);

      await expect(service.findMe(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateMe', () => {
    it('updates whitelisted profile fields and allows clearing phone to null', async () => {
      const user = makeUser();
      userFindOneMock.mockResolvedValue(user);
      userSaveMock.mockImplementation(async (entity: User) => entity);

      const result = await service.updateMe(10, {
        firstName: 'Maria',
        phone: null,
      });

      expect(result.firstName).toBe('Maria');
      expect(result.lastName).toBe('Dela Cruz');
      expect(result.phone).toBeNull();
      expect('passwordHash' in result).toBe(false);
    });

    it('throws NotFoundException when user is missing', async () => {
      userFindOneMock.mockResolvedValue(null);

      await expect(
        service.updateMe(999, { firstName: 'Maria' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('changePassword', () => {
    it('throws NotFoundException when user does not exist', async () => {
      const qb = createSelectQueryBuilderMock({
        getOne: jest.fn().mockResolvedValue(null),
      });
      userCreateQueryBuilderMock.mockReturnValue(qb);

      await expect(
        service.changePassword(999, {
          currentPassword: 'CurrentPass123',
          newPassword: 'NewStrongPass123',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws UnauthorizedException with INVALID_CREDENTIALS when currentPassword does not match', async () => {
      const qb = createSelectQueryBuilderMock({
        getOne: jest.fn().mockResolvedValue(makeUser()),
      });
      userCreateQueryBuilderMock.mockReturnValue(qb);

      try {
        await service.changePassword(10, {
          currentPassword: 'WrongPassword123',
          newPassword: 'NewStrongPass123',
        });
        fail('Expected UnauthorizedException');
      } catch (error) {
        expect(error).toBeInstanceOf(UnauthorizedException);
        expect((error as UnauthorizedException).getResponse()).toMatchObject({
          code: ErrorCode.INVALID_CREDENTIALS,
        });
      }
    });

    it('hashes new password with cost 12 and revokes active refresh tokens in a transaction', async () => {
      const qb = createSelectQueryBuilderMock({
        getOne: jest.fn().mockResolvedValue(makeUser()),
      });
      userCreateQueryBuilderMock.mockReturnValue(qb);

      const revokeQb = createUpdateQueryBuilderMock();
      managerCreateQueryBuilderMock.mockReturnValue(revokeQb);
      managerUpdateMock.mockResolvedValue({ affected: 1 });

      const result = await service.changePassword(10, {
        currentPassword: 'CurrentPass123',
        newPassword: 'NewStrongPass123',
      });

      expect(result).toEqual({ passwordChanged: true });
      expect(transactionMock).toHaveBeenCalledTimes(1);
      expect(managerUpdateMock).toHaveBeenCalledTimes(1);

      const [, criteria, updatePayload] = managerUpdateMock.mock.calls[0] as [
        unknown,
        { id: number },
        { passwordHash: string },
      ];
      expect(criteria).toEqual({ id: 10 });
      expect(updatePayload.passwordHash).toMatch(/^\$2[aby]\$12\$/);
      await expect(
        bcrypt.compare('NewStrongPass123', updatePayload.passwordHash),
      ).resolves.toBe(true);

      expect(revokeQb.update).toHaveBeenCalledWith(RefreshToken);
      expect(revokeQb.where).toHaveBeenCalledWith('user_id = :userId', {
        userId: 10,
      });
      expect(revokeQb.andWhere).toHaveBeenCalledWith('revoked_at IS NULL');
      expect(revokeQb.execute).toHaveBeenCalledTimes(1);
    });
  });

  describe('findAll', () => {
    it('uses default pagination without adding undefined filters', async () => {
      const user = makeUser();
      const qb = createSelectQueryBuilderMock({
        getManyAndCount: jest.fn().mockResolvedValue([[user], 1]),
      });
      userCreateQueryBuilderMock.mockReturnValue(qb);

      const result = await service.findAll({});

      expect(qb.skip).toHaveBeenCalledWith(0);
      expect(qb.take).toHaveBeenCalledWith(12);
      expect(qb.andWhere).not.toHaveBeenCalled();
      expect(result.meta).toEqual({
        page: 1,
        limit: 12,
        total: 1,
        totalPages: 1,
      });
      expect(result.data).toHaveLength(1);
      expect('passwordHash' in result.data[0]).toBe(false);
    });

    it('applies role, status, and escaped search filters with pagination', async () => {
      const qb = createSelectQueryBuilderMock({
        getManyAndCount: jest.fn().mockResolvedValue([[], 25]),
      });
      userCreateQueryBuilderMock.mockReturnValue(qb);

      const result = await service.findAll({
        page: 2,
        limit: 10,
        role: RoleName.AGENT,
        status: UserStatus.SUSPENDED,
        search: '50%_off\\test',
      });

      expect(qb.skip).toHaveBeenCalledWith(10);
      expect(qb.take).toHaveBeenCalledWith(10);
      expect(qb.andWhere).toHaveBeenCalledWith('role.name = :role', {
        role: RoleName.AGENT,
      });
      expect(qb.andWhere).toHaveBeenCalledWith('user.status = :status', {
        status: UserStatus.SUSPENDED,
      });
      expect(qb.andWhere).toHaveBeenCalledTimes(3);

      const searchBracket = qb.andWhere.mock.calls[2][0] as {
        whereFactory: (subQb: ReturnType<typeof createSelectQueryBuilderMock>) => void;
      };
      const subQb = createSelectQueryBuilderMock({});
      searchBracket.whereFactory(subQb);
      expect(subQb.where).toHaveBeenCalledWith(
        "user.firstName ILIKE :pattern ESCAPE '\\'",
        { pattern: '%50\\%\\_off\\\\test%' },
      );

      expect(result.meta).toEqual({
        page: 2,
        limit: 10,
        total: 25,
        totalPages: 3,
      });
    });
  });

  describe('create', () => {
    it('creates an agent with bcrypt cost 12 and omits passwordHash', async () => {
      roleFindOneMock.mockResolvedValue(agentRole);
      userSaveMock.mockImplementation(async (entity: User) => {
        entity.id = 20;
        entity.createdAt = new Date('2026-11-29T00:00:00.000Z');
        entity.updatedAt = new Date('2026-11-29T00:00:00.000Z');
        return entity;
      });

      const result = await service.create({
        firstName: 'Ana',
        lastName: 'Reyes',
        email: 'ana@bahayhub.ph',
        password: 'StrongPassword123',
        phone: '09171234567',
        roleName: RoleName.AGENT,
      });

      const createdArg = userCreateMock.mock.calls[0][0] as Partial<User>;
      expect(createdArg.passwordHash).toMatch(/^\$2[aby]\$12\$/);
      await expect(
        bcrypt.compare('StrongPassword123', createdArg.passwordHash!),
      ).resolves.toBe(true);

      expect(result.id).toBe(20);
      expect(result.role).toEqual(agentRole);
      expect('passwordHash' in result).toBe(false);
    });

    it('throws BadRequestException if roleName does not exist in DB', async () => {
      roleFindOneMock.mockResolvedValue(null);

      await expect(
        service.create({
          firstName: 'Ana',
          lastName: 'Reyes',
          email: 'ana@bahayhub.ph',
          password: 'StrongPassword123',
          roleName: RoleName.ADMIN,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('maps Postgres 23505 unique violation to ConflictException', async () => {
      roleFindOneMock.mockResolvedValue(agentRole);
      const uniqueError = new QueryFailedError('INSERT INTO users ...', [], {
        code: '23505',
      } as unknown as Error);
      userSaveMock.mockRejectedValue(uniqueError);

      try {
        await service.create({
          firstName: 'Ana',
          lastName: 'Reyes',
          email: 'ana@bahayhub.ph',
          password: 'StrongPassword123',
          roleName: RoleName.AGENT,
        });
        fail('Expected ConflictException');
      } catch (error) {
        expect(error).toBeInstanceOf(ConflictException);
        expect((error as ConflictException).getResponse()).toMatchObject({
          code: ErrorCode.CONFLICT,
        });
      }
    });
  });

  describe('findById', () => {
    it('returns user by id without passwordHash', async () => {
      const user = makeUser({ id: 5 });
      userFindOneMock.mockResolvedValue(user);

      const result = await service.findById(5);

      expect(result.id).toBe(5);
      expect('passwordHash' in result).toBe(false);
    });

    it('throws NotFoundException when missing or soft-deleted', async () => {
      userFindOneMock.mockResolvedValue(null);

      await expect(service.findById(5)).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('throws NotFoundException when target user is missing', async () => {
      managerFindOneMock.mockResolvedValue(null);

      await expect(
        service.update(999, { firstName: 'Updated' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('prevents demoting the last active admin', async () => {
      const admin = makeUser({
        id: 1,
        roleId: adminRole.id,
        role: adminRole,
        status: UserStatus.ACTIVE,
      });
      managerFindOneMock.mockResolvedValue(admin);
      managerCreateQueryBuilderMock.mockReturnValue(
        createSelectQueryBuilderMock({
          getCount: jest.fn().mockResolvedValue(1),
        }),
      );

      await expect(
        service.update(1, { roleName: RoleName.AGENT }),
      ).rejects.toThrow(ConflictException);
    });

    it('prevents suspending or deactivating the last active admin', async () => {
      const admin = makeUser({
        id: 1,
        roleId: adminRole.id,
        role: adminRole,
        status: UserStatus.ACTIVE,
      });
      managerFindOneMock.mockResolvedValue(admin);
      managerCreateQueryBuilderMock.mockReturnValue(
        createSelectQueryBuilderMock({
          getCount: jest.fn().mockResolvedValue(1),
        }),
      );

      await expect(
        service.update(1, { status: UserStatus.SUSPENDED }),
      ).rejects.toThrow(ConflictException);

      await expect(
        service.update(1, { status: UserStatus.INACTIVE }),
      ).rejects.toThrow(ConflictException);
    });

    it('allows updating profile fields on the last active admin', async () => {
      const admin = makeUser({
        id: 1,
        roleId: adminRole.id,
        role: adminRole,
        status: UserStatus.ACTIVE,
      });
      managerFindOneMock.mockResolvedValue(admin);
      managerSaveMock.mockImplementation(async (_entity: unknown, u: User) => u);

      const result = await service.update(1, { firstName: 'Super' });

      expect(result.firstName).toBe('Super');
      expect(managerCreateQueryBuilderMock).not.toHaveBeenCalled();
    });

    it('allows suspending an admin when at least 2 active admins exist and revokes refresh tokens', async () => {
      const admin = makeUser({
        id: 2,
        roleId: adminRole.id,
        role: adminRole,
        status: UserStatus.ACTIVE,
      });
      managerFindOneMock.mockResolvedValue(admin);
      managerSaveMock.mockImplementation(async (_entity: unknown, u: User) => u);

      const countQb = createSelectQueryBuilderMock({
        getCount: jest.fn().mockResolvedValue(2),
      });
      const revokeQb = createUpdateQueryBuilderMock();
      managerCreateQueryBuilderMock
        .mockReturnValueOnce(countQb)
        .mockReturnValueOnce(revokeQb);

      const result = await service.update(2, { status: UserStatus.SUSPENDED });

      expect(result.status).toBe(UserStatus.SUSPENDED);
      expect(revokeQb.update).toHaveBeenCalledWith(RefreshToken);
      expect(revokeQb.execute).toHaveBeenCalledTimes(1);
    });

    it('maps Postgres 23505 on email update to ConflictException', async () => {
      const user = makeUser({ id: 10 });
      managerFindOneMock.mockResolvedValue(user);
      managerSaveMock.mockRejectedValue(
        new QueryFailedError('UPDATE users ...', [], {
          code: '23505',
        } as unknown as Error),
      );

      await expect(
        service.update(10, { email: 'taken@example.com' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('remove', () => {
    it('throws NotFoundException when target user is missing', async () => {
      managerFindOneMock.mockResolvedValue(null);

      await expect(service.remove(999)).rejects.toThrow(NotFoundException);
    });

    it('prevents deleting the last active admin', async () => {
      const admin = makeUser({
        id: 1,
        roleId: adminRole.id,
        role: adminRole,
        status: UserStatus.ACTIVE,
      });
      managerFindOneMock.mockResolvedValue(admin);
      managerCreateQueryBuilderMock.mockReturnValue(
        createSelectQueryBuilderMock({
          getCount: jest.fn().mockResolvedValue(1),
        }),
      );

      await expect(service.remove(1)).rejects.toThrow(ConflictException);
      expect(managerSoftDeleteMock).not.toHaveBeenCalled();
    });

    it('soft-deletes a non-admin user and revokes active refresh tokens', async () => {
      const client = makeUser({ id: 10 });
      managerFindOneMock.mockResolvedValue(client);
      const revokeQb = createUpdateQueryBuilderMock();
      managerCreateQueryBuilderMock.mockReturnValue(revokeQb);

      await service.remove(10);

      expect(managerSoftDeleteMock).toHaveBeenCalledWith(User, { id: 10 });
      expect(revokeQb.update).toHaveBeenCalledWith(RefreshToken);
      expect(revokeQb.where).toHaveBeenCalledWith('user_id = :userId', {
        userId: 10,
      });
      expect(revokeQb.andWhere).toHaveBeenCalledWith('revoked_at IS NULL');
      expect(revokeQb.execute).toHaveBeenCalledTimes(1);
    });

    it('soft-deletes a second active admin and revokes active refresh tokens', async () => {
      const admin2 = makeUser({
        id: 2,
        roleId: adminRole.id,
        role: adminRole,
        status: UserStatus.ACTIVE,
      });
      managerFindOneMock.mockResolvedValue(admin2);

      const countQb = createSelectQueryBuilderMock({
        getCount: jest.fn().mockResolvedValue(2),
      });
      const revokeQb = createUpdateQueryBuilderMock();
      managerCreateQueryBuilderMock
        .mockReturnValueOnce(countQb)
        .mockReturnValueOnce(revokeQb);

      await service.remove(2);

      expect(managerSoftDeleteMock).toHaveBeenCalledWith(User, { id: 2 });
      expect(revokeQb.execute).toHaveBeenCalledTimes(1);
    });
  });
});
