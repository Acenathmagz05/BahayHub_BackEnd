import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ActivityService } from '../activity/activity.service';
import {
  ErrorCode,
  isPostgresErrorCode,
  PaginatedResult,
  RequestUser,
  Role,
} from '../common';
import { NotificationsService } from '../notifications/notifications.service';
import { Property } from '../properties/entities/property.entity';
import { ModerationStatus, PropertyStatus } from '../properties/enums/property.enum';
import {
  CreateOfferDto,
  OfferResponseDto,
  QueryOffersDto,
  UpdateOfferDto,
} from './dto/offer.dto';
import { Offer, OfferStatus } from './entities/offer.entity';

const OPEN = [OfferStatus.PENDING, OfferStatus.COUNTERED];

/** Price offers on listings. Recorded only: no deposit or payment is taken. */
@Injectable()
export class OffersService {
  constructor(
    @InjectRepository(Offer)
    private readonly offersRepository: Repository<Offer>,
    @InjectRepository(Property)
    private readonly propertiesRepository: Repository<Property>,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
  ) {}

  async create(
    propertyId: number,
    dto: CreateOfferDto,
    buyer: RequestUser,
  ): Promise<OfferResponseDto> {
    const property = await this.propertiesRepository.findOneBy({ id: propertyId });
    if (!property || property.moderationStatus !== ModerationStatus.PUBLISHED) {
      throw new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'Property not found' });
    }
    if (property.status !== PropertyStatus.AVAILABLE && property.status !== PropertyStatus.RESERVED) {
      throw new ConflictException({
        code: ErrorCode.PROPERTY_NOT_RESERVABLE,
        message: 'This listing is no longer open to offers.',
      });
    }

    let saved: Offer;
    try {
      saved = await this.offersRepository.save(
        this.offersRepository.create({
          propertyId,
          buyerId: buyer.id,
          offeredAmount: dto.offeredAmount,
          terms: dto.terms || null,
          depositNote: dto.depositNote || null,
          status: OfferStatus.PENDING,
        }),
      );
    } catch (error) {
      if (isPostgresErrorCode(error, '23505')) {
        throw new ConflictException({
          code: ErrorCode.CONFLICT,
          message: 'You already have an open offer on this listing.',
        });
      }
      throw error;
    }

    await this.notifications.notifyUser(property.agentId, {
      type: 'offer',
      title: 'New offer',
      body: `₱${dto.offeredAmount.toLocaleString('en-PH')} offered for "${property.title}".`,
      link: `/agent?tab=offers&focus=${saved.id}`,
    });
    await this.activity.log(
      buyer.id,
      'offers',
      'offer.created',
      `Offer on "${property.title}"`,
      `/admin?tab=appts-offers&offer=${saved.id}`,
    );
    return this.findOne(saved.id, buyer);
  }

  async findAll(
    query: QueryOffersDto,
    viewer: RequestUser,
  ): Promise<PaginatedResult<OfferResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const qb = this.offersRepository
      .createQueryBuilder('offer')
      .innerJoinAndSelect('offer.property', 'property')
      .innerJoinAndSelect('property.agent', 'agent')
      .innerJoinAndSelect('offer.buyer', 'buyer')
      .withDeleted()
      .orderBy('offer.createdAt', 'DESC')
      .addOrderBy('offer.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (viewer.role === Role.CLIENT) {
      qb.andWhere('offer.buyerId = :me', { me: viewer.id });
    } else if (viewer.role === Role.AGENT) {
      qb.andWhere('property.agentId = :me', { me: viewer.id });
    }
    if (query.status !== undefined) {
      qb.andWhere('offer.status = :status', { status: query.status });
    }
    if (query.propertyId !== undefined) {
      qb.andWhere('offer.propertyId = :propertyId', { propertyId: query.propertyId });
    }
    const [items, total] = await qb.getManyAndCount();
    return {
      data: items.map((item) => this.toResponseDto(item, viewer)),
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async findOne(id: number, viewer: RequestUser): Promise<OfferResponseDto> {
    const offer = await this.findWithRelationsOrFail(id);
    this.assertCanAccess(offer, viewer);
    return this.toResponseDto(offer, viewer);
  }

  async update(
    id: number,
    dto: UpdateOfferDto,
    viewer: RequestUser,
  ): Promise<OfferResponseDto> {
    const offer = await this.findWithRelationsOrFail(id);
    this.assertCanAccess(offer, viewer);
    const from = offer.status;
    const to = dto.status;

    const invalid = (): ConflictException =>
      new ConflictException({
        code: ErrorCode.INVALID_STATUS_TRANSITION,
        message: `Cannot change a ${from} offer to ${to}`,
      });
    if (!OPEN.includes(from)) {
      throw invalid();
    }

    if (viewer.role === Role.CLIENT) {
      const buyerMoves =
        to === OfferStatus.WITHDRAWN ||
        (from === OfferStatus.COUNTERED && to === OfferStatus.ACCEPTED);
      if (!buyerMoves) {
        throw new ForbiddenException({
          code: ErrorCode.FORBIDDEN,
          message: 'Buyers can withdraw an offer or accept a counter-offer',
        });
      }
    } else {
      const agentMoves =
        from === OfferStatus.PENDING &&
        [OfferStatus.COUNTERED, OfferStatus.ACCEPTED, OfferStatus.DECLINED].includes(to);
      const declineCounter = from === OfferStatus.COUNTERED && to === OfferStatus.DECLINED;
      if (!agentMoves && !declineCounter) {
        throw invalid();
      }
    }

    offer.status = to;
    if (to === OfferStatus.COUNTERED) {
      offer.counterAmount = dto.counterAmount ?? null;
    }
    if (dto.agentNote !== undefined && viewer.role !== Role.CLIENT) {
      offer.agentNote = dto.agentNote || null;
    }
    if (to !== OfferStatus.COUNTERED) {
      offer.decidedBy = viewer.id;
      offer.decidedAt = new Date();
    }
    const { property, buyer, ...columns } = offer;
    await this.offersRepository.save(columns as Offer);

    const notifyId = viewer.role === Role.CLIENT ? property.agentId : offer.buyerId;
    await this.notifications.notifyUser(notifyId, {
      type: 'offer',
      title: `Offer ${to}`,
      body: `Offer on "${property.title}" is now ${to}${to === OfferStatus.COUNTERED && offer.counterAmount ? ` at ₱${offer.counterAmount.toLocaleString('en-PH')}` : ''}.`,
      link: viewer.role === Role.CLIENT ? `/agent?tab=offers&focus=${id}` : '/account#offers',
    });
    await this.activity.log(
      viewer.id,
      'offers',
      `offer.${to}`,
      `Offer #${id} by ${buyer.firstName} on "${property.title}" ${to}`,
      `/admin?tab=appts-offers&offer=${id}`,
    );
    return this.findOne(id, viewer);
  }

  private async findWithRelationsOrFail(id: number): Promise<Offer> {
    const offer = await this.offersRepository
      .createQueryBuilder('offer')
      .innerJoinAndSelect('offer.property', 'property')
      .innerJoinAndSelect('property.agent', 'agent')
      .innerJoinAndSelect('offer.buyer', 'buyer')
      .withDeleted()
      .where('offer.id = :id', { id })
      .getOne();
    if (!offer) {
      throw new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'Offer not found' });
    }
    return offer;
  }

  private assertCanAccess(offer: Offer, viewer: RequestUser): void {
    const allowed =
      viewer.role === Role.ADMIN ||
      (viewer.role === Role.CLIENT && offer.buyerId === viewer.id) ||
      (viewer.role === Role.AGENT && offer.property.agentId === viewer.id);
    if (!allowed) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'You do not have permission to access this offer',
      });
    }
  }

  private toResponseDto(offer: Offer, viewer: RequestUser): OfferResponseDto {
    const agent = offer.property.agent;
    return {
      id: offer.id,
      propertyId: offer.propertyId,
      property: {
        id: offer.property.id,
        title: offer.property.title,
        slug: offer.property.slug ?? String(offer.property.id),
        price: offer.property.price,
        agentId: offer.property.agentId,
        agentName: agent ? `${agent.firstName} ${agent.lastName}`.trim() : '',
      },
      buyerId: offer.buyerId,
      buyer: {
        id: offer.buyer.id,
        name: `${offer.buyer.firstName} ${offer.buyer.lastName}`.trim(),
        ...(viewer.role !== Role.CLIENT ? { phone: offer.buyer.phone } : {}),
      },
      offeredAmount: offer.offeredAmount,
      counterAmount: offer.counterAmount,
      terms: offer.terms,
      depositNote: offer.depositNote,
      agentNote: offer.agentNote,
      status: offer.status,
      decidedAt: offer.decidedAt,
      createdAt: offer.createdAt,
      updatedAt: offer.updatedAt,
    };
  }
}
