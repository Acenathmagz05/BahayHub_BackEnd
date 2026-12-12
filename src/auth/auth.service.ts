import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcrypt';
import {
  DataSource,
  IsNull,
  LessThan,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { ActivityService } from '../activity/activity.service';
import { ErrorCode, Role as RoleName, UserStatus } from '../common';
import { NotificationsService } from '../notifications/notifications.service';
import { AgentApplicationDto } from '../verification/dto/agent-application.dto';
import { BuyerIdDto } from '../verification/dto/buyer-id.dto';
import {
  StoredDocument,
  UploadedFileMap,
  VerificationService,
} from '../verification/verification.service';
import { Role } from '../roles/entities/role.entity';
import { User } from '../users/entities/user.entity';
import {
  AuthResponseDto,
  AuthUserDto,
  RegisterResponseDto,
} from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { RefreshToken } from './entities/refresh-token.entity';

const BCRYPT_COST = 12;
const ACCESS_TOKEN_EXPIRES_IN = '15m';
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_EXPIRES_IN = '7d';
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const JWT_ALGORITHM = 'HS256' as const;
const REUSE_GRACE_WINDOW_MS = 10_000;
const DUMMY_PASSWORD_HASH =
  '$2b$12$1/9hCCtKLStYsXB2nUFHEe.QaNMdOTQmqV4b7tK9wvpNgGr53O4WK';

interface RefreshTokenPayload {
  sub: number;
  jti: string;
}

export interface AuthSessionResult extends AuthResponseDto {
  refreshToken: string;
}

/** Pending agents may sign in to see their review status (limited session). */
function canSignIn(user: User): boolean {
  if (user.deletedAt !== null) {
    return false;
  }
  if (user.status === UserStatus.ACTIVE) {
    return true;
  }
  return (
    user.status === UserStatus.PENDING && user.role?.name === RoleName.AGENT
  );
}

/** "Maria Clara Santos" -> first "Maria Clara", last "Santos". */
export function splitFullName(fullName: string): {
  firstName: string;
  lastName: string;
} {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) {
    return { firstName: parts[0].slice(0, 60), lastName: '' };
  }
  return {
    firstName: parts.slice(0, -1).join(' ').slice(0, 60),
    lastName: parts[parts.length - 1].slice(0, 60),
  };
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(RefreshToken)
    private readonly refreshTokenRepository: Repository<RefreshToken>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
    private readonly verificationService: VerificationService,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
  ) {}

  /**
   * Creates a client (active) or an agent (pending until an admin approves).
   * No session is started: the front-end shows a success screen and the user
   * signs in manually.
   */
  async register(
    dto: RegisterDto,
    files?: UploadedFileMap,
  ): Promise<RegisterResponseDto> {
    const email = dto.email.trim().toLowerCase();
    const roleName = dto.role ?? RoleName.CLIENT;
    const isAgent = roleName === RoleName.AGENT;
    const names = dto.fullName
      ? splitFullName(dto.fullName)
      : {
          firstName: (dto.firstName ?? '').trim(),
          lastName: (dto.lastName ?? '').trim(),
        };

    const existing = await this.userRepository.findOne({
      where: { email },
      withDeleted: true,
    });
    if (existing) {
      throw new ConflictException({
        code: ErrorCode.CONFLICT,
        message: 'An account with this email already exists.',
        details: [
          { field: 'email', message: 'An account with this email already exists.' },
        ],
      });
    }

    const role = await this.roleRepository.findOne({
      where: { name: roleName },
    });
    if (!role) {
      throw new InternalServerErrorException(`${roleName} role is not seeded`);
    }

    // Validate and upload files before touching the database.
    let stored: StoredDocument[] = [];
    if (isAgent) {
      const items = this.verificationService.validateAgentFiles(files);
      stored = await this.verificationService.uploadDocuments(
        items,
        `agents/pending-${randomUUID()}`,
      );
    } else if (dto.idNumber !== undefined) {
      const { file, mime } = this.verificationService.validateBuyerFile(files);
      stored = await this.verificationService.uploadDocuments(
        [{ kind: 'id_photo', file, mime }],
        `buyers/pending-${randomUUID()}`,
      );
    }

    let savedUser: User;
    try {
      const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);
      savedUser = await this.dataSource.transaction(async (manager) => {
        const user = manager.create(User, {
          roleId: role.id,
          firstName: names.firstName,
          lastName: names.lastName,
          email,
          passwordHash,
          phone: dto.phone ?? null,
          status: isAgent ? UserStatus.PENDING : UserStatus.ACTIVE,
        });
        const persisted = await manager.save(User, user);
        persisted.role = role;

        if (isAgent) {
          await this.verificationService.saveAgentCredential(
            manager,
            persisted.id,
            this.toAgentApplication(dto),
            stored,
          );
        } else if (stored.length > 0) {
          await this.verificationService.saveBuyerCheck(
            manager,
            persisted.id,
            this.toBuyerId(dto),
            stored[0],
          );
        }
        return persisted;
      });
    } catch (error) {
      await this.verificationService.discardDocuments(stored);
      if (this.isUniqueViolationError(error)) {
        const detail = String(
          (error as { driverError?: { detail?: string } }).driverError?.detail ?? '',
        );
        if (detail.includes('prc_license_no')) {
          throw new ConflictException({
            code: ErrorCode.CONFLICT,
            message: 'This PRC license number is already registered.',
            details: [
              {
                field: 'prcLicenseNo',
                message: 'This PRC license number is already registered.',
              },
            ],
          });
        }
        throw new ConflictException({
          code: ErrorCode.CONFLICT,
          message: 'An account with this email already exists.',
          details: [
            { field: 'email', message: 'An account with this email already exists.' },
          ],
        });
      }
      throw error;
    }

    const fullName = `${savedUser.firstName} ${savedUser.lastName}`.trim();
    if (isAgent) {
      await this.verificationService.announceAgentApplication(
        savedUser.id,
        fullName,
      );
    } else {
      if (stored.length > 0) {
        await this.verificationService.announceBuyerCheck(savedUser.id, fullName);
      }
      await this.activity.log(
        savedUser.id,
        'system',
        'client.registered',
        `${fullName} created a client account`,
      );
    }

    return {
      user: this.toAuthUserDto(savedUser, role.name),
      requiresApproval: isAgent,
      message: isAgent
        ? 'Your agent account is saved and its documents are pending review by an admin. Please sign in to continue.'
        : 'Account created. Please sign in to continue.',
    };
  }

  /**
   * "Forgot password?" There is no email service, so the request notifies
   * the admins, who issue a temporary password (POST /users/:id/reset-password).
   * The answer is the same whether or not the email exists.
   */
  async forgotPassword(email: string): Promise<{ requested: true; message: string }> {
    const user = await this.userRepository.findOne({
      where: { email: email.trim().toLowerCase() },
    });
    if (user) {
      await this.notifications.notifyRole(RoleName.ADMIN, {
        type: 'system',
        title: 'Password reset requested',
        body: `${user.firstName} ${user.lastName} (${user.email}) asked for a password reset.`,
        link: `/admin?tab=agents&focus=${user.id}`,
      });
      await this.activity.log(
        user.id,
        'system',
        'password.reset_requested',
        `Password reset requested for ${user.email}`,
      );
    }
    return {
      requested: true,
      message:
        'If an account exists for this email, an administrator will contact you with a temporary password.',
    };
  }

  async login(dto: LoginDto): Promise<AuthSessionResult> {
    const email = dto.email.trim().toLowerCase();

    const user = await this.userRepository
      .createQueryBuilder('user')
      .withDeleted()
      .innerJoinAndSelect('user.role', 'role')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();

    const isAccountUsable = user !== null && canSignIn(user);

    const passwordValid = await bcrypt.compare(
      dto.password,
      isAccountUsable ? user.passwordHash : DUMMY_PASSWORD_HASH,
    );

    if (!isAccountUsable || !passwordValid) {
      throw new UnauthorizedException({
        code: ErrorCode.INVALID_CREDENTIALS,
        message: 'Invalid email or password',
      });
    }

    if (dto.role !== undefined && dto.role !== user.role.name) {
      const actual = user.role.name;
      throw new ForbiddenException({
        code: ErrorCode.ROLE_MISMATCH,
        message: `This account is ${actual === RoleName.ADMIN || actual === RoleName.AGENT ? 'an' : 'a'} ${actual} account. Use the ${actual} sign-in tab.`,
        details: [
          {
            field: 'role',
            message: `This account is ${actual === RoleName.ADMIN || actual === RoleName.AGENT ? 'an' : 'a'} ${actual} account. Use the ${actual} sign-in tab.`,
          },
        ],
      });
    }

    await this.refreshTokenRepository.delete({
      userId: user.id,
      expiresAt: LessThan(new Date()),
    });

    const { accessToken, refreshToken } = await this.issueSessionTokens(
      user.id,
      user.role.name,
    );

    return {
      accessToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshToken,
      user: this.toAuthUserDto(user, user.role.name),
    };
  }

  async refresh(
    rawRefreshToken: string | undefined,
  ): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_REVOKED,
        message: 'Refresh token is missing or revoked',
      });
    }

    const payload = await this.verifyRefreshToken(rawRefreshToken);

    const txResult = await this.dataSource.transaction<
      | { status: 'missing' }
      | { status: 'revoked' }
      | { status: 'reused'; userId: number }
      | { status: 'expired'; userId: number }
      | { status: 'user_unavailable'; userId: number }
      | {
          status: 'rotated';
          user: User;
          roleName: RoleName;
          newJti: string;
        }
    >(async (manager) => {
      const tokenRow = await manager
        .createQueryBuilder(RefreshToken, 'rt')
        .setLock('pessimistic_write')
        .where('rt.jti = :jti', { jti: payload.jti })
        .getOne();

      if (!tokenRow) {
        return { status: 'missing' };
      }

      const now = new Date();

      if (tokenRow.revokedAt !== null) {
        const msSinceRevoked = now.getTime() - tokenRow.revokedAt.getTime();
        if (
          tokenRow.replacedByJti !== null &&
          msSinceRevoked > REUSE_GRACE_WINDOW_MS
        ) {
          await manager.update(
            RefreshToken,
            { userId: tokenRow.userId, revokedAt: IsNull() },
            { revokedAt: now },
          );
          return { status: 'reused', userId: tokenRow.userId };
        }
        return { status: 'revoked' };
      }

      if (tokenRow.expiresAt <= now) {
        await manager.update(
          RefreshToken,
          { id: tokenRow.id, revokedAt: IsNull() },
          { revokedAt: now },
        );
        return { status: 'expired', userId: tokenRow.userId };
      }

      const user = await manager
        .createQueryBuilder(User, 'user')
        .withDeleted()
        .innerJoinAndSelect('user.role', 'role')
        .where('user.id = :id', { id: tokenRow.userId })
        .getOne();

      if (!user || !canSignIn(user)) {
        await manager.update(
          RefreshToken,
          { userId: tokenRow.userId, revokedAt: IsNull() },
          { revokedAt: now },
        );
        return { status: 'user_unavailable', userId: tokenRow.userId };
      }

      const newJti = randomUUID();
      const expiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);

      await manager.update(
        RefreshToken,
        { id: tokenRow.id },
        { revokedAt: now, replacedByJti: newJti },
      );

      const newToken = manager.create(RefreshToken, {
        userId: user.id,
        jti: newJti,
        expiresAt,
      });
      await manager.save(RefreshToken, newToken);

      return {
        status: 'rotated',
        user,
        roleName: user.role.name,
        newJti,
      };
    });

    if (txResult.status !== 'rotated') {
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_REVOKED,
        message: 'Refresh token is invalid or revoked',
      });
    }

    const [accessToken, refreshToken] = await Promise.all([
      this.signAccessToken(txResult.user.id, txResult.roleName),
      this.signRefreshToken(txResult.user.id, txResult.newJti),
    ]);

    return {
      accessToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshToken,
      user: this.toAuthUserDto(txResult.user, txResult.roleName),
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) {
      return;
    }

    let payload: RefreshTokenPayload;
    try {
      payload = await this.verifyRefreshToken(rawRefreshToken);
    } catch {
      return;
    }

    await this.refreshTokenRepository.update(
      { jti: payload.jti, userId: payload.sub, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  async me(userId: number): Promise<AuthUserDto> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .innerJoinAndSelect('user.role', 'role')
      .where('user.id = :id', { id: userId })
      .getOne();

    if (!user || !canSignIn(user)) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'User account is unavailable',
      });
    }

    return this.toAuthUserDto(user, user.role.name);
  }

  private async issueSessionTokens(
    userId: number,
    role: RoleName,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const jti = randomUUID();
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

    await this.refreshTokenRepository.save(
      this.refreshTokenRepository.create({
        userId,
        jti,
        expiresAt,
      }),
    );

    const [accessToken, refreshToken] = await Promise.all([
      this.signAccessToken(userId, role),
      this.signRefreshToken(userId, jti),
    ]);

    return { accessToken, refreshToken };
  }

  private signAccessToken(userId: number, role: RoleName): Promise<string> {
    return this.jwtService.signAsync(
      { sub: userId, role },
      {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: ACCESS_TOKEN_EXPIRES_IN,
        algorithm: JWT_ALGORITHM,
      },
    );
  }

  private signRefreshToken(userId: number, jti: string): Promise<string> {
    return this.jwtService.signAsync(
      { sub: userId, jti },
      {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: REFRESH_TOKEN_EXPIRES_IN,
        algorithm: JWT_ALGORITHM,
      },
    );
  }

  private async verifyRefreshToken(
    rawRefreshToken: string,
  ): Promise<RefreshTokenPayload> {
    try {
      const payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(
        rawRefreshToken,
        {
          secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
          algorithms: [JWT_ALGORITHM],
        },
      );
      if (!payload?.jti || !Number.isInteger(Number(payload.sub))) {
        throw new Error('Malformed refresh token payload');
      }
      return {
        sub: Number(payload.sub),
        jti: payload.jti,
      };
    } catch {
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_REVOKED,
        message: 'Refresh token is invalid or revoked',
      });
    }
  }

  private isUniqueViolationError(error: unknown): boolean {
    if (error instanceof QueryFailedError) {
      const driverError = error.driverError as { code?: string } | undefined;
      return driverError?.code === '23505';
    }
    if (error !== null && typeof error === 'object') {
      const errObj = error as {
        code?: string;
        driverError?: { code?: string };
      };
      return errObj.code === '23505' || errObj.driverError?.code === '23505';
    }
    return false;
  }

  private toAgentApplication(dto: RegisterDto): AgentApplicationDto {
    return {
      prcLicenseNo: dto.prcLicenseNo ?? '',
      licenseType: dto.licenseType!,
      expiryDate: dto.expiryDate ?? '',
      yearsExperience: dto.yearsExperience ?? 0,
      areasServed: dto.areasServed ?? '',
      supervisingBroker: dto.supervisingBroker,
      tin: dto.tin ?? '',
      licenseConsent: true,
    };
  }

  private toBuyerId(dto: RegisterDto): BuyerIdDto {
    return {
      phone: dto.phone ?? '',
      idType: dto.idType ?? '',
      idNumber: dto.idNumber ?? '',
      idConsent: true,
    };
  }

  private toAuthUserDto(user: User, role: RoleName): AuthUserDto {
    return {
      id: user.id,
      roleId: user.roleId,
      role,
      firstName: user.firstName,
      lastName: user.lastName,
      name: `${user.firstName} ${user.lastName}`.trim(),
      email: user.email,
      phone: user.phone,
      status: user.status,
      prcVerified: role === RoleName.AGENT && user.verifiedAt != null,
      photoUrl: user.photoUrl ?? null,
      title: user.title ?? null,
      about: user.about ?? null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
