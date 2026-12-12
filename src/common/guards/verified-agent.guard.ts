import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';
import { DataSource } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { ErrorCode } from '../enums/error-code.enum';
import { Role } from '../enums/role.enum';
import { UserStatus } from '../enums/user-status.enum';
import { RequestUser } from '../interfaces/request-user.interface';

/**
 * Blocks authenticated AGENT accounts whose status is still PENDING from
 * calling operational/write endpoints. Clients, admins, and active agents
 * pass through unchanged.
 */
@Injectable()
export class VerifiedAgentGuard implements CanActivate {
  constructor(private readonly dataSource: DataSource) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: RequestUser }>();

    if (!request.user || request.user.role !== Role.AGENT) {
      return true;
    }

    const user = await this.dataSource.getRepository(User).findOne({
      where: { id: request.user.id },
      select: { id: true, status: true },
    });

    if (!user || user.status === UserStatus.PENDING) {
      throw new ForbiddenException({
        code: ErrorCode.AGENT_NOT_VERIFIED,
        message:
          'Your agent account is pending admin approval. You can access this feature once verified.',
      });
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Your account is not active.',
      });
    }

    return true;
  }
}
