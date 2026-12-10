import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ActivityService } from '../activity/activity.service';
import {
  ErrorCode,
  isPostgresErrorCode,
  PaginatedResult,
  RequestUser,
  Role,
  UserStatus,
} from '../common';
import { NotificationsService } from '../notifications/notifications.service';
import { User } from '../users/entities/user.entity';
import {
  CreatePaymentRecordDto,
  DealSummaryDto,
  DealTotalsDto,
  PaymentRecordResponseDto,
  QueryPaymentRecordsDto,
  UpdatePaymentRecordDto,
} from './dto/payment-record.dto';
import {
  DealType,
  PaymentRecord,
  PaymentRecordStatus,
} from './entities/payment-record.entity';

const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Payment log, My deals and commission screens. These are records typed in
 * by agents and admins, labelled as demo. BahayHub has no payment gateway
 * and never moves money. Kept separate from reservations_logs.
 */
@Injectable()
export class DealsService {
  constructor(
    @InjectRepository(PaymentRecord)
    private readonly recordsRepository: Repository<PaymentRecord>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
  ) {}

  get commissionRate(): number {
    return Number(this.configService.get<number>('COMMISSION_RATE', 0.1));
  }

  async findAll(
    query: QueryPaymentRecordsDto,
    viewer: RequestUser,
  ): Promise<PaginatedResult<PaymentRecordResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const qb = this.recordsRepository
      .createQueryBuilder('record')
      .innerJoinAndSelect('record.agent', 'agent')
      .orderBy('record.recordDate', 'DESC')
      .addOrderBy('record.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    this.scope(qb, viewer, query.agentId);
    if (query.status !== undefined) {
      qb.andWhere('record.status = :status', { status: query.status });
    }
    if (query.dealType !== undefined) {
      qb.andWhere('record.dealType = :dealType', { dealType: query.dealType });
    }
    if (query.from !== undefined) {
      qb.andWhere('record.recordDate >= :from', { from: query.from.slice(0, 10) });
    }
    if (query.to !== undefined) {
      qb.andWhere('record.recordDate <= :to', { to: query.to.slice(0, 10) });
    }
    const [items, total] = await qb.getManyAndCount();
    return {
      data: items.map((item) => this.toResponseDto(item)),
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async summary(viewer: RequestUser): Promise<DealSummaryDto> {
    const agentFilter = viewer.role === Role.AGENT ? viewer.id : null;
    const params = agentFilter ? [agentFilter] : [];
    const where = agentFilter ? 'WHERE pr."agent_id" = $1' : '';

    const totalsRows = (await this.dataSource.query(
      `SELECT pr."deal_type" AS "type", pr."status" AS "status",
              COUNT(*)::int AS "count", COALESCE(SUM(pr."amount"), 0) AS "amount",
              COALESCE(SUM(pr."commission"), 0) AS "commission"
         FROM "payment_records" pr ${where}
        GROUP BY 1, 2`,
      params,
    )) as Array<{ type: DealType; status: PaymentRecordStatus; count: number; amount: string; commission: string }>;

    const totals = (type?: DealType): DealTotalsDto => {
      const rows = totalsRows.filter((row) => !type || row.type === type);
      const sum = (status: PaymentRecordStatus, key: 'amount' | 'commission'): number =>
        round2(rows.filter((r) => r.status === status).reduce((n, r) => n + Number(r[key]), 0));
      const count = (status?: PaymentRecordStatus): number =>
        rows.filter((r) => !status || r.status === status).reduce((n, r) => n + Number(r.count), 0);
      return {
        count: count(),
        paidAmount: sum(PaymentRecordStatus.PAID, 'amount'),
        earned: sum(PaymentRecordStatus.PAID, 'commission'),
        pendingAmount: sum(PaymentRecordStatus.PENDING, 'amount'),
        pendingCommission: sum(PaymentRecordStatus.PENDING, 'commission'),
        paidCount: count(PaymentRecordStatus.PAID),
        pendingCount: count(PaymentRecordStatus.PENDING),
      };
    };

    const weeklyRows = (await this.dataSource.query(
      `WITH weeks AS (
         SELECT generate_series(date_trunc('week', now()) - interval '7 weeks',
                                date_trunc('week', now()), interval '1 week')::date AS "week_start"
       )
       SELECT w."week_start", COALESCE(SUM(pr."amount"), 0) AS "amount", COUNT(pr."id")::int AS "count"
         FROM weeks w
         LEFT JOIN "payment_records" pr
           ON date_trunc('week', pr."record_date")::date = w."week_start"
          AND pr."status" = 'paid'
          ${agentFilter ? 'AND pr."agent_id" = $1' : ''}
        GROUP BY 1 ORDER BY 1`,
      params,
    )) as Array<{ week_start: Date | string; amount: string; count: number }>;

    const byAgentRows = (await this.dataSource.query(
      `SELECT u."id" AS "agentId", u."first_name" || ' ' || u."last_name" AS "agentName",
              COUNT(pr."id") FILTER (WHERE pr."status" = 'paid')::int AS "paidCount",
              COALESCE(SUM(pr."amount") FILTER (WHERE pr."status" = 'paid'), 0) AS "paidAmount",
              COALESCE(SUM(pr."commission") FILTER (WHERE pr."status" = 'paid'), 0) AS "earned",
              COALESCE(SUM(pr."commission") FILTER (WHERE pr."status" = 'pending'), 0) AS "pendingCommission"
         FROM "payment_records" pr JOIN "users" u ON u."id" = pr."agent_id"
         ${where}
        GROUP BY 1, 2 ORDER BY "earned" DESC, "agentName" ASC`,
      params,
    )) as Array<Record<string, string | number>>;

    return {
      all: totals(),
      sale: totals(DealType.SALE),
      rent: totals(DealType.RENT),
      commissionRate: this.commissionRate,
      weekly: weeklyRows.map((row) => ({
        weekStart: new Date(row.week_start).toISOString().slice(0, 10),
        amount: round2(Number(row.amount)),
        count: Number(row.count),
      })),
      byAgent: byAgentRows.map((row) => ({
        agentId: Number(row.agentId),
        agentName: String(row.agentName),
        paidCount: Number(row.paidCount),
        paidAmount: round2(Number(row.paidAmount)),
        earned: round2(Number(row.earned)),
        pendingCommission: round2(Number(row.pendingCommission)),
      })),
    };
  }

  async create(
    dto: CreatePaymentRecordDto,
    viewer: RequestUser,
  ): Promise<PaymentRecordResponseDto> {
    let agentId: number;
    if (viewer.role === Role.AGENT) {
      if (dto.agentId !== undefined && dto.agentId !== viewer.id) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Validation failed',
          details: [{ field: 'agentId', message: 'Agents record their own deals' }],
        });
      }
      agentId = viewer.id;
    } else {
      if (dto.agentId === undefined) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Validation failed',
          details: [{ field: 'agentId', message: 'agentId is required' }],
        });
      }
      const agent = await this.usersRepository.findOne({
        where: { id: dto.agentId },
        relations: { role: true },
      });
      if (!agent || agent.role?.name !== Role.AGENT || agent.status !== UserStatus.ACTIVE) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Validation failed',
          details: [{ field: 'agentId', message: 'agentId must be an active agent' }],
        });
      }
      agentId = agent.id;
    }

    const amount =
      dto.dealType === DealType.RENT
        ? round2((dto.monthlyRent ?? 0) * (dto.leaseMonths ?? 0))
        : round2(dto.amount ?? 0);

    let saved: PaymentRecord | null = null;
    for (let attempt = 0; attempt < 3 && !saved; attempt += 1) {
      const [next] = (await this.dataSource.query(
        `SELECT COALESCE(MAX(CAST(substring("reference" FROM 5) AS integer)), 0) + 1 AS "n"
           FROM "payment_records" WHERE "reference" ~ '^PAY-[0-9]+$'`,
      )) as Array<{ n: number }>;
      try {
        saved = await this.recordsRepository.save(
          this.recordsRepository.create({
            reference: `PAY-${String(Number(next.n) + attempt).padStart(4, '0')}`,
            recordDate: dto.recordDate,
            dealType: dto.dealType,
            clientName: dto.clientName,
            propertyId: dto.propertyId ?? null,
            propertyTitle: dto.propertyTitle,
            location: dto.location,
            agentId,
            amount,
            monthlyRent: dto.dealType === DealType.RENT ? (dto.monthlyRent ?? null) : null,
            leaseMonths: dto.dealType === DealType.RENT ? (dto.leaseMonths ?? null) : null,
            commission: round2(amount * this.commissionRate),
            status: PaymentRecordStatus.PENDING,
            notes: dto.notes || null,
            isDemo: true,
            recordedBy: viewer.id,
          }),
        );
      } catch (error) {
        if (!isPostgresErrorCode(error, '23505')) {
          throw error;
        }
      }
    }
    if (!saved) {
      throw new BadRequestException({
        code: ErrorCode.CONFLICT,
        message: 'Could not allocate a reference number. Please try again.',
      });
    }

    await this.notifications.notifyRole(Role.ADMIN, {
      type: 'payment',
      title: 'Payment recorded',
      body: `${saved.reference} for ${saved.clientName} is waiting for approval.`,
      link: `/admin?tab=payments&focus=${saved.reference}`,
    });
    await this.activity.log(
      viewer.id,
      'payments',
      'payment.recorded',
      `Recorded ${saved.reference} (${saved.dealType})`,
      `/admin?tab=payments&focus=${saved.reference}`,
    );
    return this.findOne(saved.id, viewer);
  }

  async findOne(id: number, viewer: RequestUser): Promise<PaymentRecordResponseDto> {
    const record = await this.recordsRepository.findOne({
      where: { id },
      relations: { agent: true },
    });
    if (!record) {
      throw new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'Record not found' });
    }
    if (viewer.role === Role.AGENT && record.agentId !== viewer.id) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'You can only view your own deals',
      });
    }
    return this.toResponseDto(record);
  }

  async update(
    id: number,
    dto: UpdatePaymentRecordDto,
    admin: RequestUser,
  ): Promise<PaymentRecordResponseDto> {
    const record = await this.recordsRepository.findOneBy({ id });
    if (!record) {
      throw new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'Record not found' });
    }
    const statusChanged = dto.status !== undefined && dto.status !== record.status;
    if (dto.status !== undefined) record.status = dto.status;
    if (dto.notes !== undefined) record.notes = dto.notes || null;
    if (dto.recordDate !== undefined) record.recordDate = dto.recordDate;
    if (dto.clientName !== undefined) record.clientName = dto.clientName;
    await this.recordsRepository.save(record);

    if (statusChanged) {
      await this.notifications.notifyUser(record.agentId, {
        type: 'payment',
        title: `Payment marked ${record.status}`,
        body: `${record.reference} for ${record.clientName} is now ${record.status}.`,
        link: `/agent?tab=deals&focus=${record.reference}`,
      });
      await this.activity.log(
        admin.id,
        'payments',
        `payment.${record.status}`,
        `${record.reference} marked ${record.status}`,
        `/admin?tab=payments&focus=${record.reference}`,
      );
    }
    return this.findOne(id, admin);
  }

  async remove(id: number, admin: RequestUser): Promise<void> {
    const record = await this.recordsRepository.findOneBy({ id });
    if (!record) {
      throw new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'Record not found' });
    }
    await this.recordsRepository.delete({ id });
    await this.activity.log(
      admin.id,
      'payments',
      'payment.deleted',
      `${record.reference} deleted`,
    );
  }

  private scope(
    qb: ReturnType<Repository<PaymentRecord>['createQueryBuilder']>,
    viewer: RequestUser,
    agentId?: number,
  ): void {
    if (viewer.role === Role.AGENT) {
      qb.andWhere('record.agentId = :me', { me: viewer.id });
    } else if (agentId !== undefined) {
      qb.andWhere('record.agentId = :agentId', { agentId });
    }
  }

  private toResponseDto(record: PaymentRecord): PaymentRecordResponseDto {
    return {
      id: record.id,
      reference: record.reference,
      recordDate: String(record.recordDate).slice(0, 10),
      dealType: record.dealType,
      clientName: record.clientName,
      propertyId: record.propertyId,
      propertyTitle: record.propertyTitle,
      location: record.location,
      agentId: record.agentId,
      agentName: record.agent ? `${record.agent.firstName} ${record.agent.lastName}`.trim() : '',
      amount: record.amount,
      monthlyRent: record.monthlyRent,
      leaseMonths: record.leaseMonths,
      commission: record.commission,
      status: record.status,
      notes: record.notes,
      isDemo: record.isDemo,
      createdAt: record.createdAt,
    };
  }
}
