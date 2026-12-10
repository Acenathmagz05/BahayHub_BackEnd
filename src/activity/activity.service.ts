import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaginatedResult } from '../common';
import { ActivityLogResponseDto } from './dto/activity-log-response.dto';
import { QueryActivityDto } from './dto/query-activity.dto';
import { ActivityCategory, ActivityLog } from './entities/activity-log.entity';

@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(
    @InjectRepository(ActivityLog)
    private readonly activityRepository: Repository<ActivityLog>,
  ) {}

  /** Best effort: a failed log write never breaks the request that caused it. */
  async log(
    actorId: number | null,
    category: ActivityCategory,
    action: string,
    message: string,
    link?: string | null,
  ): Promise<void> {
    try {
      await this.activityRepository.save(
        this.activityRepository.create({
          actorId,
          category,
          action: action.slice(0, 60),
          message: message.slice(0, 255),
          link: link ? link.slice(0, 255) : null,
        }),
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Activity log write failed (${action}): ${reason}`);
    }
  }

  async findAll(
    query: QueryActivityDto,
  ): Promise<PaginatedResult<ActivityLogResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.activityRepository
      .createQueryBuilder('log')
      .orderBy('log.createdAt', 'DESC')
      .addOrderBy('log.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.category !== undefined) {
      qb.andWhere('log.category = :category', { category: query.category });
    }

    const [items, total] = await qb.getManyAndCount();
    return {
      data: items.map((item) => ({
        id: item.id,
        actorId: item.actorId,
        category: item.category,
        action: item.action,
        message: item.message,
        link: item.link,
        createdAt: item.createdAt,
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }
}
