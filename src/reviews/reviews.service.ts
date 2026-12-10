import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ErrorCode, RequestUser, Role, UserStatus } from '../common';
import { NotificationsService } from '../notifications/notifications.service';
import { User } from '../users/entities/user.entity';
import { ReviewResponseDto, WriteReviewDto } from './dto/review.dto';
import { AgentReview } from './entities/agent-review.entity';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(AgentReview)
    private readonly reviewsRepository: Repository<AgentReview>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly notifications: NotificationsService,
  ) {}

  async findForAgent(agentId: number, viewer?: RequestUser): Promise<ReviewResponseDto[]> {
    const reviews = await this.reviewsRepository.find({
      where: { agentId },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    return reviews.map((review) => this.toResponseDto(review, viewer));
  }

  /** One review per client per agent; writing again updates it. */
  async write(
    agentId: number,
    dto: WriteReviewDto,
    author: RequestUser,
  ): Promise<ReviewResponseDto> {
    const agent = await this.usersRepository.findOne({
      where: { id: agentId },
      relations: { role: true },
    });
    if (!agent || agent.role?.name !== Role.AGENT || agent.status !== UserStatus.ACTIVE) {
      throw new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'Agent not found' });
    }
    const me = await this.usersRepository.findOneBy({ id: author.id });
    if (!me) {
      throw new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'User not found' });
    }

    let review = await this.reviewsRepository.findOneBy({ agentId, authorId: author.id });
    const isNew = review === null;
    if (!review) {
      review = this.reviewsRepository.create({ agentId, authorId: author.id });
    }
    review.authorLabel =
      `${me.firstName} ${me.lastName ? `${me.lastName[0]}.` : ''}`.trim().slice(0, 40);
    review.rating = dto.rating;
    review.body = dto.text;
    review.dealLabel = dto.deal || null;
    const saved = await this.reviewsRepository.save(review);

    if (isNew) {
      await this.notifications.notifyUser(agentId, {
        type: 'listing',
        title: `New ${dto.rating}-star review`,
        body: `${saved.authorLabel}: "${dto.text.slice(0, 70)}"`,
        link: '/agent?tab=profile',
      });
    }
    return this.toResponseDto(saved, author);
  }

  async remove(id: number, currentUser: RequestUser): Promise<void> {
    const review = await this.reviewsRepository.findOneBy({ id });
    if (!review) {
      throw new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'Review not found' });
    }
    if (currentUser.role !== Role.ADMIN && review.authorId !== currentUser.id) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'You can only delete your own review',
      });
    }
    await this.reviewsRepository.delete({ id });
  }

  private toResponseDto(review: AgentReview, viewer?: RequestUser): ReviewResponseDto {
    return {
      id: review.id,
      agentId: review.agentId,
      author: review.authorLabel,
      rating: review.rating,
      text: review.body,
      deal: review.dealLabel,
      date: new Date(review.createdAt).toISOString().slice(0, 10),
      mine: viewer !== undefined && review.authorId === viewer.id,
    };
  }
}
