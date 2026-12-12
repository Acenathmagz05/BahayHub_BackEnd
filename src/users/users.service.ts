import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import {
  Brackets,
  DataSource,
  EntityManager,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import {
  assertValidDocument,
  ErrorCode,
  PaginatedResult,
  Role as RoleName,
  UserStatus,
} from '../common';
import { Role } from '../roles/entities/role.entity';
import { CloudinaryService } from '../storage/cloudinary.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import {
  ChangePasswordResponseDto,
  ResetPasswordResponseDto,
  UserResponseDto,
} from './dto/user-response.dto';
import { User } from './entities/user.entity';

const BCRYPT_COST = 12;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly rolesRepository: Repository<Role>,
    private readonly dataSource: DataSource,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  async findMe(userId: number): Promise<UserResponseDto> {
    const user = await this.usersRepository.findOne({
      where: { id: userId },
      relations: { role: true },
    });

    if (!user) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'User not found',
      });
    }

    return this.toUserResponse(user);
  }

  async updateMe(
    userId: number,
    dto: UpdateMeDto,
  ): Promise<UserResponseDto> {
    const user = await this.usersRepository.findOne({
      where: { id: userId },
      relations: { role: true },
    });

    if (!user) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'User not found',
      });
    }

    if (dto.firstName !== undefined) {
      user.firstName = dto.firstName;
    }
    if (dto.lastName !== undefined) {
      user.lastName = dto.lastName;
    }
    if (dto.phone !== undefined) {
      user.phone = dto.phone;
    }
    if (dto.title !== undefined) {
      user.title = dto.title || null;
    }
    if (dto.about !== undefined) {
      user.about = dto.about || null;
    }

    const saved = await this.usersRepository.save(user);
    return this.toUserResponse(saved);
  }

  /** Profile photo (JPG or PNG up to 2 MB), stored as a public image. */
  async updatePhoto(
    userId: number,
    file: Express.Multer.File | undefined,
  ): Promise<UserResponseDto> {
    const mime = assertValidDocument(file, 'file');
    if (mime === 'application/pdf') {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: [{ field: 'file', message: 'Use a JPG or PNG photo.' }],
      });
    }
    const user = await this.usersRepository.findOne({
      where: { id: userId },
      relations: { role: true },
    });
    if (!user) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'User not found',
      });
    }
    const uploaded = await this.cloudinaryService.uploadPublicImage(
      (file as Express.Multer.File).buffer,
      `profiles/${userId}`,
    );
    const previous = user.photoUrl;
    user.photoUrl = uploaded.imageUrl;
    let saved: User;
    try {
      saved = await this.usersRepository.save(user);
    } catch (error) {
      await this.cloudinaryService.deleteImage(uploaded.publicId);
      throw error;
    }
    if (previous) {
      await this.cloudinaryService.deleteImage(previous);
    }
    return this.toUserResponse(saved);
  }

  async removePhoto(userId: number): Promise<UserResponseDto> {
    const user = await this.usersRepository.findOne({
      where: { id: userId },
      relations: { role: true },
    });
    if (!user) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'User not found',
      });
    }
    if (user.photoUrl) {
      await this.cloudinaryService.deleteImage(user.photoUrl);
      user.photoUrl = null;
      await this.usersRepository.save(user);
    }
    return this.toUserResponse(user);
  }

  /**
   * Admin-issued temporary password (the "Forgot password?" flow has no
   * email service). Revokes the user's sessions.
   */
  async resetPassword(id: number): Promise<ResetPasswordResponseDto> {
    const user = await this.usersRepository.findOneBy({ id });
    if (!user) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'User not found',
      });
    }
    const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = randomBytes(10);
    let temporaryPassword = '';
    for (let i = 0; i < 10; i += 1) {
      temporaryPassword += alphabet[bytes[i] % alphabet.length];
    }
    // Guarantee the letter + number rule.
    temporaryPassword = `${temporaryPassword.slice(0, 8)}a${(bytes[0] % 8) + 2}`;

    const passwordHash = await bcrypt.hash(temporaryPassword, BCRYPT_COST);
    await this.dataSource.transaction(async (manager) => {
      await manager.update(User, { id }, { passwordHash });
      await this.revokeActiveRefreshTokens(manager, id);
    });
    return { temporaryPassword };
  }

  async changePassword(
    userId: number,
    dto: ChangePasswordDto,
  ): Promise<ChangePasswordResponseDto> {
    const user = await this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :userId', { userId })
      .getOne();

    if (!user) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'User not found',
      });
    }

    const isMatch = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );
    if (!isMatch) {
      throw new UnauthorizedException({
        code: ErrorCode.INVALID_CREDENTIALS,
        message: 'Current password is incorrect',
      });
    }

    const newPasswordHash = await bcrypt.hash(dto.newPassword, BCRYPT_COST);

    await this.dataSource.transaction(async (manager) => {
      await manager.update(User, { id: userId }, { passwordHash: newPasswordHash });
      await this.revokeActiveRefreshTokens(manager, userId);
    });

    return { passwordChanged: true };
  }

  async findAll(
    query: ListUsersQueryDto,
  ): Promise<PaginatedResult<UserResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    const qb = this.usersRepository
      .createQueryBuilder('user')
      .innerJoinAndSelect('user.role', 'role')
      .orderBy('user.createdAt', 'DESC')
      .addOrderBy('user.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.role !== undefined) {
      qb.andWhere('role.name = :role', { role: query.role });
    }

    if (query.status !== undefined) {
      qb.andWhere('user.status = :status', { status: query.status });
    }

    const trimmedSearch = query.search?.trim();
    if (trimmedSearch !== undefined && trimmedSearch.length > 0) {
      const escapedSearch = trimmedSearch.replace(/[\\%_]/g, '\\$&');
      const pattern = `%${escapedSearch}%`;
      qb.andWhere(
        new Brackets((subQb) => {
          subQb
            .where("user.firstName ILIKE :pattern ESCAPE '\\'", { pattern })
            .orWhere("user.lastName ILIKE :pattern ESCAPE '\\'", { pattern })
            .orWhere("user.email ILIKE :pattern ESCAPE '\\'", { pattern });
        }),
      );
    }

    const [users, total] = await qb.getManyAndCount();
    const totalPages = Math.ceil(total / limit);

    return {
      data: users.map((user) => this.toUserResponse(user)),
      meta: {
        page,
        limit,
        total,
        totalPages,
      },
    };
  }

  async create(dto: CreateUserDto): Promise<UserResponseDto> {
    const role = await this.rolesRepository.findOne({
      where: { name: dto.roleName },
    });

    if (!role) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Invalid role name',
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);

    const user = this.usersRepository.create({
      roleId: role.id,
      role,
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      passwordHash,
      phone: dto.phone ?? null,
      status: UserStatus.ACTIVE,
    });

    try {
      const saved = await this.usersRepository.save(user);
      saved.role = role;
      return this.toUserResponse(saved);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException({
          code: ErrorCode.CONFLICT,
          message: 'Email is already registered',
        });
      }
      throw error;
    }
  }

  async findById(id: number): Promise<UserResponseDto> {
    const user = await this.usersRepository.findOne({
      where: { id },
      relations: { role: true },
    });

    if (!user) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'User not found',
      });
    }

    return this.toUserResponse(user);
  }

  async update(id: number, dto: UpdateUserDto): Promise<UserResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(User, {
        where: { id },
        relations: { role: true },
      });

      if (!user) {
        throw new NotFoundException({
          code: ErrorCode.NOT_FOUND,
          message: 'User not found',
        });
      }

      const isActiveAdmin =
        user.role.name === RoleName.ADMIN && user.status === UserStatus.ACTIVE;
      const isDemoting =
        dto.roleName !== undefined && dto.roleName !== RoleName.ADMIN;
      const isDeactivating =
        dto.status !== undefined && dto.status !== UserStatus.ACTIVE;

      if (isActiveAdmin && (isDemoting || isDeactivating)) {
        const activeAdmins = await this.countActiveAdmins(manager);
        if (activeAdmins <= 1) {
          throw new ConflictException({
            code: ErrorCode.CONFLICT,
            message: 'Cannot demote or deactivate the last active admin',
          });
        }
      }

      if (dto.roleName !== undefined) {
        const role = await manager.findOne(Role, {
          where: { name: dto.roleName },
        });

        if (!role) {
          throw new BadRequestException({
            code: ErrorCode.VALIDATION_ERROR,
            message: 'Invalid role name',
          });
        }

        user.roleId = role.id;
        user.role = role;
      }

      if (dto.firstName !== undefined) {
        user.firstName = dto.firstName;
      }
      if (dto.lastName !== undefined) {
        user.lastName = dto.lastName;
      }
      if (dto.email !== undefined) {
        user.email = dto.email;
      }
      if (dto.phone !== undefined) {
        user.phone = dto.phone;
      }
      if (dto.status !== undefined) {
        user.status = dto.status;
      }
      if (dto.verified !== undefined) {
        if (user.role.name !== RoleName.AGENT) {
          throw new BadRequestException({
            code: ErrorCode.VALIDATION_ERROR,
            message: 'Validation failed',
            details: [
              { field: 'verified', message: 'Only agents can be verified' },
            ],
          });
        }
        user.verifiedAt = dto.verified ? (user.verifiedAt ?? new Date()) : null;
        if (dto.verified && user.status === UserStatus.PENDING) {
          user.status = UserStatus.ACTIVE;
        }
      }

      let saved: User;
      try {
        saved = await manager.save(User, user);
      } catch (error) {
        if (this.isUniqueViolation(error)) {
          throw new ConflictException({
            code: ErrorCode.CONFLICT,
            message: 'Email is already registered',
          });
        }
        throw error;
      }

      if (dto.status !== undefined && dto.status !== UserStatus.ACTIVE) {
        await this.revokeActiveRefreshTokens(manager, id);
      }

      saved.role = user.role;
      return this.toUserResponse(saved);
    });
  }

  async remove(id: number): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(User, {
        where: { id },
        relations: { role: true },
      });

      if (!user) {
        throw new NotFoundException({
          code: ErrorCode.NOT_FOUND,
          message: 'User not found',
        });
      }

      const isActiveAdmin =
        user.role.name === RoleName.ADMIN && user.status === UserStatus.ACTIVE;

      if (isActiveAdmin) {
        const activeAdmins = await this.countActiveAdmins(manager);
        if (activeAdmins <= 1) {
          throw new ConflictException({
            code: ErrorCode.CONFLICT,
            message: 'Cannot delete the last active admin',
          });
        }
      }

      await manager.softDelete(User, { id });
      await this.revokeActiveRefreshTokens(manager, id);
    });
  }

  private async countActiveAdmins(manager: EntityManager): Promise<number> {
    return manager
      .createQueryBuilder(User, 'u')
      .innerJoin('u.role', 'r')
      .where('r.name = :adminRole', { adminRole: RoleName.ADMIN })
      .andWhere('u.status = :activeStatus', {
        activeStatus: UserStatus.ACTIVE,
      })
      .getCount();
  }

  private async revokeActiveRefreshTokens(
    manager: EntityManager,
    userId: number,
  ): Promise<void> {
    await manager
      .createQueryBuilder()
      .update(RefreshToken)
      .set({ revokedAt: new Date() })
      .where('user_id = :userId', { userId })
      .andWhere('revoked_at IS NULL')
      .execute();
  }

  private isUniqueViolation(error: unknown): boolean {
    if (error instanceof QueryFailedError) {
      const driverError = error.driverError as { code?: string } | undefined;
      return driverError?.code === '23505';
    }
    if (error !== null && typeof error === 'object' && 'driverError' in error) {
      const driverError = (error as { driverError?: { code?: string } })
        .driverError;
      return driverError?.code === '23505';
    }
    return false;
  }

  private toUserResponse(user: User): UserResponseDto {
    return {
      id: user.id,
      roleId: user.roleId,
      role: {
        id: user.role.id,
        name: user.role.name,
        description: user.role.description,
      },
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      status: user.status,
      name: `${user.firstName} ${user.lastName}`.trim(),
      prcVerified: user.role.name === RoleName.AGENT && user.verifiedAt != null,
      verifiedAt: user.verifiedAt ?? null,
      photoUrl: user.photoUrl ?? null,
      title: user.title ?? null,
      about: user.about ?? null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
