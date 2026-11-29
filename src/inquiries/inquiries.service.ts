import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ErrorCode, PaginatedResult, RequestUser, Role } from '../common';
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
import { InquiryStatus } from './enums/inquiry-status.enum';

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
  ) {}

  async create(
    propertyId: number,
    dto: CreateInquiryDto,
    currentUser: RequestUser,
  ): Promise<InquiryResponseDto> {
    const property = await this.propertiesRepository.findOneBy({
      id: propertyId,
    });
    if (!property) {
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
    const reloaded = await this.findInquiryWithRelationsOrFail(saved.id);
    return this.toResponseDto(reloaded);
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
      .leftJoinAndSelect('inquiry.client', 'client');

    if (currentUser.role === Role.CLIENT) {
      qb.andWhere('inquiry.clientId = :clientId', {
        clientId: currentUser.id,
      });
    } else if (currentUser.role === Role.AGENT) {
      qb.andWhere('property.agentId = :agentId', {
        agentId: currentUser.id,
      });
    }

    if (query.status !== undefined) {
      qb.andWhere('inquiry.status = :status', { status: query.status });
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
      data: items.map((item) => this.toResponseDto(item)),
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
    return this.toResponseDto(inquiry);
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
    return this.toResponseDto(reloaded);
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
      inquiry.property?.agentId === currentUser.id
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
      inquiry.property?.agentId === currentUser.id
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

  private toResponseDto(inquiry: Inquiry): InquiryResponseDto {
    return {
      id: inquiry.id,
      propertyId: inquiry.propertyId,
      clientId: inquiry.clientId,
      message: inquiry.message,
      status: inquiry.status,
      createdAt: inquiry.createdAt,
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
