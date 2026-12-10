import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Not, Repository } from 'typeorm';
import { ErrorCode, RequestUser, Role, UserStatus } from '../common';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeService } from '../notifications/realtime.service';
import { Property } from '../properties/entities/property.entity';
import { User } from '../users/entities/user.entity';
import { VerificationService } from '../verification/verification.service';
import {
  ConversationResponseDto,
  MessageResponseDto,
  PersonDto,
  QueryContactsDto,
  QueryMessagesDto,
  SendMessageDto,
  StartConversationDto,
} from './dto/message.dto';
import { Conversation } from './entities/conversation.entity';
import { Message } from './entities/message.entity';

/** Front-end route that opens a conversation for each role. */
function inboxLink(role: Role, conversationId: number): string {
  return role === Role.CLIENT
    ? `/messages?t=${conversationId}`
    : `/${role}?tab=messages&t=${conversationId}`;
}

/**
 * Two-person conversations. Rule (same as the front-end): people of
 * different roles only. Clients must have a verified buyer ID before they
 * start a conversation with an agent.
 */
@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Conversation)
    private readonly conversationsRepository: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messagesRepository: Repository<Message>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly realtime: RealtimeService,
    private readonly notifications: NotificationsService,
    private readonly verification: VerificationService,
  ) {}

  async listConversations(me: RequestUser): Promise<ConversationResponseDto[]> {
    const conversations = await this.conversationsRepository
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.userA', 'userA')
      .leftJoinAndSelect('c.userB', 'userB')
      .leftJoinAndSelect('userA.role', 'roleA')
      .leftJoinAndSelect('userB.role', 'roleB')
      .leftJoinAndSelect('c.property', 'property')
      .where('(c.userAId = :me OR c.userBId = :me)', { me: me.id })
      .orderBy('c.lastMessageAt', 'DESC', 'NULLS LAST')
      .addOrderBy('c.id', 'DESC')
      .getMany();

    if (conversations.length === 0) {
      return [];
    }
    const ids = conversations.map((c) => c.id);

    const lastRows = (await this.dataSource.query(
      `SELECT DISTINCT ON ("conversation_id") "id", "conversation_id", "sender_id", "body", "read_at", "created_at"
         FROM "messages" WHERE "conversation_id" = ANY($1::bigint[])
        ORDER BY "conversation_id", "created_at" DESC, "id" DESC`,
      [ids],
    )) as Array<{
      id: string;
      conversation_id: string;
      sender_id: string;
      body: string;
      read_at: Date | null;
      created_at: Date;
    }>;
    const unreadRows = (await this.dataSource.query(
      `SELECT "conversation_id", COUNT(*)::int AS "count" FROM "messages"
        WHERE "conversation_id" = ANY($1::bigint[]) AND "sender_id" <> $2 AND "read_at" IS NULL
        GROUP BY 1`,
      [ids, me.id],
    )) as Array<{ conversation_id: string; count: number }>;

    const last = new Map(lastRows.map((row) => [Number(row.conversation_id), row]));
    const unread = new Map(
      unreadRows.map((row) => [Number(row.conversation_id), Number(row.count)]),
    );

    return conversations.map((conversation) => {
      const row = last.get(conversation.id);
      return {
        id: conversation.id,
        other: this.toPerson(
          conversation.userAId === me.id ? conversation.userB : conversation.userA,
        ),
        topic: conversation.topic,
        property: conversation.property
          ? {
              id: conversation.property.id,
              title: conversation.property.title,
              slug: conversation.property.slug ?? String(conversation.property.id),
            }
          : null,
        lastMessage: row
          ? {
              id: Number(row.id),
              conversationId: conversation.id,
              senderId: Number(row.sender_id),
              body: row.body,
              read: row.read_at !== null,
              createdAt: row.created_at,
            }
          : null,
        unread: unread.get(conversation.id) ?? 0,
        lastMessageAt: conversation.lastMessageAt,
      };
    });
  }

  async unreadCount(me: RequestUser): Promise<{ count: number }> {
    const [row] = (await this.dataSource.query(
      `SELECT COUNT(*)::int AS "count" FROM "messages" m
         JOIN "conversations" c ON c."id" = m."conversation_id"
        WHERE (c."user_a_id" = $1 OR c."user_b_id" = $1)
          AND m."sender_id" <> $1 AND m."read_at" IS NULL`,
      [me.id],
    )) as Array<{ count: number }>;
    return { count: Number(row?.count ?? 0) };
  }

  /** People I may start a conversation with ("New message to..."). */
  async contacts(me: RequestUser, query: QueryContactsDto): Promise<PersonDto[]> {
    const qb = this.usersRepository
      .createQueryBuilder('user')
      .innerJoinAndSelect('user.role', 'role')
      .where('user.id <> :me', { me: me.id })
      .andWhere('user.status = :active', { active: UserStatus.ACTIVE })
      .andWhere('role.name <> :myRole', { myRole: me.role })
      .orderBy('user.firstName', 'ASC')
      .addOrderBy('user.lastName', 'ASC')
      .take(50);
    if (query.q) {
      qb.andWhere(`(user.firstName || ' ' || user.lastName) ILIKE :q`, {
        q: `%${query.q.replace(/[%_\\]/g, '\\$&')}%`,
      });
    }
    const users = await qb.getMany();
    return users.map((user) => this.toPerson(user));
  }

  async start(
    me: RequestUser,
    dto: StartConversationDto,
  ): Promise<ConversationResponseDto> {
    const other = await this.usersRepository.findOne({
      where: { id: dto.userId, status: UserStatus.ACTIVE },
      relations: { role: true },
    });
    if (!other) {
      throw new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'User not found' });
    }
    if (other.id === me.id || other.role.name === me.role) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'You can only message people with a different role.',
        details: [{ field: 'userId', message: 'You can only message people with a different role.' }],
      });
    }
    if (
      me.role === Role.CLIENT &&
      other.role.name === Role.AGENT &&
      !(await this.verification.isBuyerVerified(me.id))
    ) {
      throw new ForbiddenException({
        code: ErrorCode.BUYER_NOT_VERIFIED,
        message: 'Verify your ID in My Account before messaging agents.',
      });
    }

    let propertyId: number | null = null;
    if (dto.propertyId !== undefined) {
      const property = await this.dataSource
        .getRepository(Property)
        .findOneBy({ id: dto.propertyId });
      if (!property) {
        throw new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'Property not found' });
      }
      propertyId = property.id;
    }

    const [userAId, userBId] = me.id < other.id ? [me.id, other.id] : [other.id, me.id];
    let conversation = await this.conversationsRepository.findOne({
      where: { userAId, userBId, propertyId: propertyId ?? IsNull() },
    });
    if (!conversation) {
      conversation = await this.conversationsRepository.save(
        this.conversationsRepository.create({
          userAId,
          userBId,
          propertyId,
          topic: dto.topic || (propertyId ? 'Property inquiry' : 'Conversation'),
        }),
      );
    }

    if (dto.message) {
      await this.send(me, conversation.id, { body: dto.message });
    }
    const list = await this.listConversations(me);
    return list.find((item) => item.id === conversation!.id)!;
  }

  async listMessages(
    me: RequestUser,
    conversationId: number,
    query: QueryMessagesDto,
  ): Promise<MessageResponseDto[]> {
    await this.findMineOrFail(me, conversationId);
    const qb = this.messagesRepository
      .createQueryBuilder('m')
      .where('m.conversationId = :conversationId', { conversationId })
      .orderBy('m.createdAt', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .take(query.limit ?? 50);
    if (query.before) {
      qb.andWhere('m.createdAt < :before', { before: new Date(query.before) });
    }
    if (query.after) {
      qb.andWhere('m.createdAt > :after', { after: new Date(query.after) });
    }
    const messages = await qb.getMany();
    return messages.reverse().map((message) => this.toMessageDto(message));
  }

  async send(
    me: RequestUser,
    conversationId: number,
    dto: SendMessageDto,
  ): Promise<MessageResponseDto> {
    const conversation = await this.findMineOrFail(me, conversationId);
    const saved = await this.messagesRepository.save(
      this.messagesRepository.create({
        conversationId,
        senderId: me.id,
        body: dto.body,
      }),
    );
    await this.conversationsRepository.update(
      { id: conversationId },
      { lastMessageAt: saved.createdAt },
    );

    const dtoOut = this.toMessageDto(saved);
    const otherId =
      conversation.userAId === me.id ? conversation.userBId : conversation.userAId;
    const otherUser = conversation.userAId === me.id ? conversation.userB : conversation.userA;
    const sender = conversation.userAId === me.id ? conversation.userA : conversation.userB;

    // Live push to both sides (the sender may have other tabs open).
    this.realtime.emit(otherId, 'message', dtoOut);
    this.realtime.emit(me.id, 'message', dtoOut);

    await this.notifications.notifyUser(otherId, {
      type: 'message',
      title: `New message from ${sender.firstName} ${sender.lastName}`.trim(),
      body: dto.body.slice(0, 80),
      link: inboxLink(otherUser.role?.name ?? Role.CLIENT, conversationId),
    });
    return dtoOut;
  }

  async markRead(me: RequestUser, conversationId: number): Promise<{ updated: number }> {
    const conversation = await this.findMineOrFail(me, conversationId);
    const result = (await this.messagesRepository.update(
      { conversationId, senderId: Not(me.id), readAt: IsNull() },
      { readAt: new Date() },
    )) as { affected?: number };
    const otherId =
      conversation.userAId === me.id ? conversation.userBId : conversation.userAId;
    this.realtime.emit(otherId, 'message.read', { conversationId, readerId: me.id });
    return { updated: result.affected ?? 0 };
  }

  private async findMineOrFail(me: RequestUser, conversationId: number): Promise<Conversation> {
    const conversation = await this.conversationsRepository.findOne({
      where: { id: conversationId },
      relations: { userA: { role: true }, userB: { role: true } },
    });
    if (!conversation) {
      throw new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'Conversation not found' });
    }
    if (conversation.userAId !== me.id && conversation.userBId !== me.id) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'You are not part of this conversation',
      });
    }
    return conversation;
  }

  private toPerson(user: User): PersonDto {
    return {
      id: user.id,
      name: `${user.firstName} ${user.lastName}`.trim(),
      role: user.role?.name ?? Role.CLIENT,
      photoUrl: user.photoUrl ?? null,
    };
  }

  private toMessageDto(message: Message): MessageResponseDto {
    return {
      id: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId,
      body: message.body,
      read: message.readAt !== null,
      createdAt: message.createdAt,
    };
  }
}
