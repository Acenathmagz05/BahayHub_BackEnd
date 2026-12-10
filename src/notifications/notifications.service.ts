import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { ErrorCode, PaginatedResult, Role, UserStatus } from '../common';
import { NotificationResponseDto } from './dto/notification-response.dto';
import { QueryNotificationsDto } from './dto/query-notifications.dto';
import { Notification } from './entities/notification.entity';
import { RealtimeService } from './realtime.service';

export interface NotifyPayload {
  type: string;
  title: string;
  body?: string;
  link?: string | null;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notificationsRepository: Repository<Notification>,
    private readonly realtime: RealtimeService,
    private readonly dataSource: DataSource,
  ) {}

  /** Best effort: saves the notice and pushes it to the user's open stream. */
  async notifyUser(userId: number, payload: NotifyPayload): Promise<void> {
    await this.notifyUsers([userId], payload);
  }

  async notifyUsers(userIds: number[], payload: NotifyPayload): Promise<void> {
    const unique = Array.from(new Set(userIds)).filter((id) => id > 0);
    if (unique.length === 0) {
      return;
    }

    try {
      const rows = unique.map((userId) =>
        this.notificationsRepository.create({
          userId,
          type: payload.type.slice(0, 30),
          title: payload.title.slice(0, 120),
          body: (payload.body ?? '').slice(0, 255),
          link: payload.link ? payload.link.slice(0, 255) : null,
        }),
      );
      const saved = await this.notificationsRepository.save(rows);
      for (const notification of saved) {
        this.realtime.emit(
          notification.userId,
          'notification',
          this.toResponseDto(notification),
        );
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Notification write failed (${payload.type}): ${reason}`);
    }
  }

  /** Every active user with the role, e.g. all admins. */
  async notifyRole(role: Role, payload: NotifyPayload): Promise<void> {
    const rows = (await this.dataSource.query(
      `SELECT u."id" FROM "users" u
         JOIN "roles" r ON r."id" = u."role_id"
        WHERE r."name" = $1 AND u."status" = $2 AND u."deleted_at" IS NULL`,
      [role, UserStatus.ACTIVE],
    )) as Array<{ id: string }>;
    await this.notifyUsers(
      rows.map((row) => Number(row.id)),
      payload,
    );
  }

  async findAll(
    userId: number,
    query: QueryNotificationsDto,
  ): Promise<PaginatedResult<NotificationResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.notificationsRepository
      .createQueryBuilder('n')
      .where('n.userId = :userId', { userId })
      .orderBy('n.createdAt', 'DESC')
      .addOrderBy('n.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.unreadOnly) {
      qb.andWhere('n.readAt IS NULL');
    }
    if (query.since !== undefined) {
      qb.andWhere('n.createdAt > :since', { since: new Date(query.since) });
    }

    const [items, total] = await qb.getManyAndCount();
    const unread = await this.unreadCount(userId);

    return {
      data: items.map((item) => this.toResponseDto(item)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        unread: unread.count,
      },
    };
  }

  async unreadCount(userId: number): Promise<{ count: number }> {
    const count = await this.notificationsRepository.count({
      where: { userId, readAt: IsNull() },
    });
    return { count };
  }

  async markRead(id: number, userId: number): Promise<NotificationResponseDto> {
    const notification = await this.notificationsRepository.findOneBy({
      id,
      userId,
    });
    if (!notification) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Notification not found',
      });
    }
    if (notification.readAt === null) {
      notification.readAt = new Date();
      await this.notificationsRepository.save(notification);
    }
    return this.toResponseDto(notification);
  }

  async markAllRead(userId: number): Promise<{ updated: number }> {
    const result = (await this.notificationsRepository.update(
      { userId, readAt: IsNull() },
      { readAt: new Date() },
    )) as { affected?: number };
    return { updated: result.affected ?? 0 };
  }

  toResponseDto(notification: Notification): NotificationResponseDto {
    return {
      id: notification.id,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      link: notification.link,
      read: notification.readAt !== null,
      readAt: notification.readAt,
      createdAt: notification.createdAt,
    };
  }
}
