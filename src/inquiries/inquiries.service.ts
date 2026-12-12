import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ActivityService } from '../activity/activity.service';
import {
  ErrorCode,
  PaginatedResult,
  RequestUser,
  Role,
  UserStatus,
} from '../common';
import { NotificationsService } from '../notifications/notifications.service';
import { ModerationStatus } from '../properties/enums/property.enum';
import { User } from '../users/entities/user.entity';
import { RouteInquiryDto } from './dto/route-inquiry.dto';
import { Property } from '../properties/entities/property.entity';
import { CreateInquiryMessageDto } from './dto/create-inquiry-message.dto';
import { CreateInquiryDto } from './dto/create-inquiry.dto';
import {
  InquiryMessageResponseDto,
  InquiryResponseDto,
} from './dto/inquiry-response.dto';
import { QueryInquiriesDto } from './dto/query-inquiries.dto';
import { UpdateInquiryStatusDto } from './dto/update-inquiry-status.dto';
import { InquiryMessage } from './entities/inquiry-message.entity';
import { Inquiry } from './entities/inquiry.entity';
import {
  InquiryRoutingStatus,
  InquiryStatus,
} from './enums/inquiry-status.enum';

const ALLOWED_STATUS_TRANSITIONS: Record<InquiryStatus, InquiryStatus[]> = {
  [InquiryStatus.NEW]: [InquiryStatus.READ, InquiryStatus.CLOSED],
  [InquiryStatus.READ]: [InquiryStatus.CLOSED],
  [InquiryStatus.REPLIED]: [InquiryStatus.CLOSED],
  [InquiryStatus.CLOSED]: [],
};

@Injectable()
export class InquiriesService {
  constructor(
    @InjectRepository(Inquiry)
    private readonly inquiriesRepository: Repository<Inquiry>,
    @InjectRepository(InquiryMessage)
    private readonly inquiryMessagesRepository: Repository<InquiryMessage>,
    @InjectRepository(Property)
    private readonly propertiesRepository: Repository<Property>,
    private readonly dataSource: DataSource,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
  ) {}

  async create(
    propertyId: number,
    dto: CreateInquiryDto,
    currentUser: RequestUser,
  ): Promise<InquiryResponseDto> {
    const property = await this.propertiesRepository.findOneBy({
      id: propertyId,
    });
    if (!property || property.moderationStatus !== ModerationStatus.PUBLISHED) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Property not found',
      });
    }

    const inquiry = this.inquiriesRepository.create({
      propertyId,
      clientId: currentUser.id,
      message: dto.message,
      status: InquiryStatus.NEW,
    });

    const saved = await this.inquiriesRepository.save(inquiry);
    await this.notifications.notifyUser(property.agentId, {
      type: 'inquiry',
      title: 'New client inquiry',
      body: `New inquiry about "${property.title}".`,
      link: `/agent?tab=requests&focus=${saved.id}`,
    });
    await this.notifications.notifyRole(Role.ADMIN, {
      type: 'inquiry',
      title: 'New client request',
      body: `New inquiry about "${property.title}".`,
      link: `/admin?tab=client-reqs&focus=${saved.id}`,
    });
    const reloaded = await this.findInquiryWithRelationsOrFail(saved.id);
    return this.toResponseDto(reloaded, currentUser);
  }

  async findAll(
    query: QueryInquiriesDto,
    currentUser: RequestUser,
  ): Promise<PaginatedResult<InquiryResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    const qb = this.inquiriesRepository
      .createQueryBuilder('inquiry')
      .withDeleted()
      .leftJoinAndSelect('inquiry.property', 'property')
      .leftJoinAndSelect('inquiry.client', 'client')
      .leftJoinAndSelect('inquiry.assignedAgent', 'assignedAgent');

    if (currentUser.role === Role.CLIENT) {
      qb.andWhere('inquiry.clientId = :clientId', {
        clientId: currentUser.id,
      });
    } else if (currentUser.role === Role.AGENT) {
      qb.andWhere(
        '(property.agentId = :agentId OR inquiry.assignedAgentId = :agentId)',
        { agentId: currentUser.id },
      );
    }

    if (query.status !== undefined) {
      qb.andWhere('inquiry.status = :status', { status: query.status });
    }
    if (query.routingStatus !== undefined) {
      qb.andWhere('inquiry.routingStatus = :routingStatus', {
        routingStatus: query.routingStatus,
      });
    }
    if (query.unassigned) {
      qb.andWhere('inquiry.assignedAgentId IS NULL');
    }

    if (query.propertyId !== undefined) {
      qb.andWhere('inquiry.propertyId = :propertyId', {
        propertyId: query.propertyId,
      });
    }

    qb.orderBy('inquiry.createdAt', 'DESC')
      .addOrderBy('inquiry.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();

    return {
      data: items.map((item) => this.toResponseDto(item, currentUser)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(
    id: number,
    currentUser: RequestUser,
  ): Promise<InquiryResponseDto> {
    const inquiry = await this.findInquiryWithRelationsOrFail(id);
    this.assertCanAccess(inquiry, currentUser);
    return this.toResponseDto(inquiry, currentUser);
  }

  async findMessages(
    inquiryId: number,
    currentUser: RequestUser,
  ): Promise<InquiryMessageResponseDto[]> {
    const inquiry = await this.findInquiryWithRelationsOrFail(inquiryId);
    this.assertCanAccess(inquiry, currentUser);

    const messages = await this.inquiryMessagesRepository.find({
      where: { inquiryId },
      relations: { sender: true },
      withDeleted: true,
      order: { createdAt: 'ASC', id: 'ASC' },
    });

    return messages.map((message) => this.toMessageResponseDto(message));
  }

  async createMessage(
    inquiryId: number,
    dto: CreateInquiryMessageDto,
    currentUser: RequestUser,
  ): Promise<InquiryMessageResponseDto> {
    const inquiry = await this.findInquiryWithRelationsOrFail(inquiryId);
    this.assertCanAccess(inquiry, currentUser);

    if (inquiry.status === InquiryStatus.CLOSED) {
      throw new ConflictException({
        code: ErrorCode.INVALID_STATUS_TRANSITION,
        message: 'Cannot reply to a closed inquiry',
      });
    }

    const savedMessageId = await this.dataSource.transaction(async (manager) => {
      const messageRepo = manager.getRepository(InquiryMessage);
      const inquiryRepo = manager.getRepository(Inquiry);

      const entity = messageRepo.create({
        inquiryId,
        senderId: currentUser.id,
        message: dto.message,
      });
      const saved = await messageRepo.save(entity);

      const isAgentOrAdmin =
        currentUser.role === Role.AGENT || currentUser.role === Role.ADMIN;
      if (
        isAgentOrAdmin &&
        (inquiry.status === InquiryStatus.NEW ||
          inquiry.status === InquiryStatus.READ)
      ) {
        await inquiryRepo.update(
          { id: inquiryId },
          { status: InquiryStatus.REPLIED },
        );
      }

      return saved.id;
    });

    const reloaded = await this.inquiryMessagesRepository.findOne({
      where: { id: savedMessageId },
      relations: { sender: true },
      withDeleted: true,
    });

    if (!reloaded) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Inquiry message not found',
      });
    }

    const recipients =
      currentUser.role === Role.CLIENT
        ? [inquiry.assignedAgentId ?? inquiry.property?.agentId ?? 0]
        : [inquiry.clientId];
    await this.notifications.notifyUsers(recipients, {
      type: 'inquiry',
      title: 'New reply to an inquiry',
      body: dto.message.slice(0, 80),
      link:
        currentUser.role === Role.CLIENT
          ? `/agent?tab=requests&focus=${inquiryId}`
          : `/account#inquiries`,
    });

    return this.toMessageResponseDto(reloaded);
  }

  async updateStatus(
    id: number,
    dto: UpdateInquiryStatusDto,
    currentUser: RequestUser,
  ): Promise<InquiryResponseDto> {
    const inquiry = await this.findInquiryWithRelationsOrFail(id);
    this.assertCanManage(inquiry, currentUser);

    const allowed = ALLOWED_STATUS_TRANSITIONS[inquiry.status];
    if (!allowed.includes(dto.status)) {
      throw new ConflictException({
        code: ErrorCode.INVALID_STATUS_TRANSITION,
        message: `Cannot transition inquiry from ${inquiry.status} to ${dto.status}`,
      });
    }

    inquiry.status = dto.status;
    await this.inquiriesRepository.save(inquiry);

    const reloaded = await this.findInquiryWithRelationsOrFail(id);
    return this.toResponseDto(reloaded, currentUser);
  }

  /**
   * Request routing. Admin: assign an agent, set priority and status.
   * Agent (listing owner or assignee): move the request through
   * contacted -> tour_scheduled -> resolved.
   */
  async route(
    id: number,
    dto: RouteInquiryDto,
    currentUser: RequestUser,
  ): Promise<InquiryResponseDto> {
    const inquiry = await this.findInquiryWithRelationsOrFail(id);
    this.assertCanManage(inquiry, currentUser);

    if (currentUser.role !== Role.ADMIN && (dto.assignedAgentId !== undefined || dto.priority !== undefined)) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Only an admin can assign requests or change priority',
      });
    }

    if (dto.assignedAgentId !== undefined) {
      if (dto.assignedAgentId === null) {
        inquiry.assignedAgentId = null;
      } else {
        const agent = await this.dataSource.getRepository(User).findOne({
          where: { id: dto.assignedAgentId },
          relations: { role: true },
        });
        if (!agent || agent.role?.name !== Role.AGENT || agent.status !== UserStatus.ACTIVE) {
          throw new BadRequestException({
            code: ErrorCode.VALIDATION_ERROR,
            message: 'Validation failed',
            details: [{ field: 'assignedAgentId', message: 'Must be an active agent' }],
          });
        }
        inquiry.assignedAgentId = agent.id;
        if (inquiry.routingStatus === InquiryRoutingStatus.NEW) {
          inquiry.routingStatus = InquiryRoutingStatus.ASSIGNED;
        }
      }
    }
    if (dto.priority !== undefined) {
      inquiry.priority = dto.priority;
    }
    if (dto.routingStatus !== undefined) {
      inquiry.routingStatus = dto.routingStatus;
    }

    const { property, client, assignedAgent: _assignedAgent, ...columns } =
      inquiry;
    await this.inquiriesRepository.save(columns as Inquiry);

    if (dto.assignedAgentId) {
      await this.notifications.notifyUser(dto.assignedAgentId, {
        type: 'inquiry',
        title: 'Client request assigned to you',
        body: `${client?.firstName ?? 'A client'} asked about "${property?.title ?? 'a listing'}".`,
        link: `/agent?tab=requests&focus=${id}`,
      });
    }
    await this.activity.log(
      currentUser.id,
      'inquiries',
      'inquiry.routed',
      `Request #${id} ${dto.assignedAgentId ? 'assigned' : 'updated'} (${inquiry.routingStatus})`,
      `/admin?tab=client-reqs&focus=${id}`,
    );

    const reloaded = await this.findInquiryWithRelationsOrFail(id);
    return this.toResponseDto(reloaded, currentUser);
  }

  async remove(id: number): Promise<void> {
    const inquiry = await this.inquiriesRepository.findOneBy({ id });
    if (!inquiry) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Inquiry not found',
      });
    }

    await this.inquiriesRepository.remove(inquiry);
  }

  private assertCanAccess(inquiry: Inquiry, currentUser: RequestUser): void {
    if (currentUser.role === Role.ADMIN) {
      return;
    }

    if (
      currentUser.role === Role.CLIENT &&
      inquiry.clientId === currentUser.id
    ) {
      return;
    }

    if (
      currentUser.role === Role.AGENT &&
      (inquiry.property?.agentId === currentUser.id ||
        inquiry.assignedAgentId === currentUser.id)
    ) {
      return;
    }

    throw new ForbiddenException({
      code: ErrorCode.FORBIDDEN,
      message: 'You do not have permission to access this inquiry',
    });
  }

  private assertCanManage(inquiry: Inquiry, currentUser: RequestUser): void {
    if (currentUser.role === Role.ADMIN) {
      return;
    }

    if (
      currentUser.role === Role.AGENT &&
      (inquiry.property?.agentId === currentUser.id ||
        inquiry.assignedAgentId === currentUser.id)
    ) {
      return;
    }

    throw new ForbiddenException({
      code: ErrorCode.FORBIDDEN,
      message: 'You do not have permission to update this inquiry',
    });
  }

  private async findInquiryWithRelationsOrFail(id: number): Promise<Inquiry> {
    const inquiry = await this.inquiriesRepository.findOne({
      where: { id },
      relations: {
        property: true,
        client: true,
        assignedAgent: true,
      },
      withDeleted: true,
    });

    if (!inquiry) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Inquiry not found',
      });
    }

    return inquiry;
  }

  private toResponseDto(
    inquiry: Inquiry,
    viewer?: RequestUser,
  ): InquiryResponseDto {
    const staff = viewer !== undefined && viewer.role !== Role.CLIENT;
    return {
      id: inquiry.id,
      propertyId: inquiry.propertyId,
      clientId: inquiry.clientId,
      message: inquiry.message,
      status: inquiry.status,
      priority: inquiry.priority,
      routingStatus: inquiry.routingStatus,
      assignedAgentId: inquiry.assignedAgentId,
      assignedAgent: inquiry.assignedAgent
        ? {
            id: inquiry.assignedAgent.id,
            name: `${inquiry.assignedAgent.firstName} ${inquiry.assignedAgent.lastName}`.trim(),
          }
        : null,
      clientEmail: staff ? (inquiry.client?.email ?? null) : undefined,
      createdAt: inquiry.createdAt,
      updatedAt: inquiry.updatedAt,
      property: inquiry.property
        ? {
            id: inquiry.property.id,
            title: inquiry.property.title,
            agentId: inquiry.property.agentId,
          }
        : undefined,
      client: inquiry.client
        ? {
            id: inquiry.client.id,
            firstName: inquiry.client.firstName,
            lastName: inquiry.client.lastName,
            phone: inquiry.client.phone,
          }
        : undefined,
    };
  }

  private toMessageResponseDto(
    message: InquiryMessage,
  ): InquiryMessageResponseDto {
    return {
      id: message.id,
      inquiryId: message.inquiryId,
      senderId: message.senderId,
      message: message.message,
      createdAt: message.createdAt,
      sender: message.sender
        ? {
            id: message.sender.id,
            firstName: message.sender.firstName,
            lastName: message.sender.lastName,
          }
        : undefined,
    };
  }
}
