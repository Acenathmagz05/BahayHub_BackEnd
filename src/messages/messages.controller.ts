import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { RequestUser } from '../common';
import { CurrentUser, VerifiedAgentGuard } from '../common';
import {
  ConversationResponseDto,
  MessageResponseDto,
  PersonDto,
  QueryContactsDto,
  QueryMessagesDto,
  SendMessageDto,
  StartConversationDto,
} from './dto/message.dto';
import { MessagesService } from './messages.service';

/**
 * Messages for every signed-in role. Live updates arrive on
 * GET /api/events (event "message"); when the stream is down, poll
 * GET /conversations and GET /conversations/:id/messages?after=.
 */
@ApiTags('Messages')
@ApiBearerAuth()
@Controller('conversations')
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Get()
  @ApiOperation({ summary: 'My conversations, latest first, with unread counts' })
  @ApiOkResponse({ type: [ConversationResponseDto] })
  list(@CurrentUser() me: RequestUser): Promise<ConversationResponseDto[]> {
    return this.messagesService.listConversations(me);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Unread messages across all my conversations' })
  unreadCount(@CurrentUser() me: RequestUser): Promise<{ count: number }> {
    return this.messagesService.unreadCount(me);
  }

  @UseGuards(VerifiedAgentGuard)
  @Get('contacts')
  @ApiOperation({ summary: 'People I can message (different role, active)' })
  @ApiOkResponse({ type: [PersonDto] })
  contacts(
    @CurrentUser() me: RequestUser,
    @Query() query: QueryContactsDto,
  ): Promise<PersonDto[]> {
    return this.messagesService.contacts(me, query);
  }

  @UseGuards(VerifiedAgentGuard)
  @Post()
  @ApiOperation({
    summary: 'Open (or reuse) a conversation with a user, optionally about a listing, with a first message',
  })
  @ApiOkResponse({ type: ConversationResponseDto })
  start(
    @CurrentUser() me: RequestUser,
    @Body() dto: StartConversationDto,
  ): Promise<ConversationResponseDto> {
    return this.messagesService.start(me, dto);
  }

  @Get(':id/messages')
  @ApiOperation({ summary: 'Messages in a conversation, oldest first' })
  @ApiOkResponse({ type: [MessageResponseDto] })
  messages(
    @CurrentUser() me: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: QueryMessagesDto,
  ): Promise<MessageResponseDto[]> {
    return this.messagesService.listMessages(me, id, query);
  }

  @UseGuards(VerifiedAgentGuard)
  @Post(':id/messages')
  @ApiOperation({ summary: 'Send a message (1 to 500 characters)' })
  @ApiOkResponse({ type: MessageResponseDto })
  send(
    @CurrentUser() me: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SendMessageDto,
  ): Promise<MessageResponseDto> {
    return this.messagesService.send(me, id, dto);
  }

  @Patch(':id/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark the other person\'s messages as read' })
  markRead(
    @CurrentUser() me: RequestUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ updated: number }> {
    return this.messagesService.markRead(me, id);
  }
}
