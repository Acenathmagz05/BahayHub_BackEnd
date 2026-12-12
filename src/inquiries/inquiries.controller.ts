import {
  Body,
  Controller,
  Delete,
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
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { PaginatedResult, RequestUser } from '../common';
import { CurrentUser, Role, Roles, VerifiedAgentGuard } from '../common';
import { CreateInquiryMessageDto } from './dto/create-inquiry-message.dto';
import { CreateInquiryDto } from './dto/create-inquiry.dto';
import {
  InquiryMessageResponseDto,
  InquiryResponseDto,
} from './dto/inquiry-response.dto';
import { QueryInquiriesDto } from './dto/query-inquiries.dto';
import { UpdateInquiryStatusDto } from './dto/update-inquiry-status.dto';
import { RouteInquiryDto } from './dto/route-inquiry.dto';
import { InquiriesService } from './inquiries.service';

@ApiTags('Inquiries')
@ApiBearerAuth()
@Controller()
export class InquiriesController {
  constructor(private readonly inquiriesService: InquiriesService) {}

  @Roles(Role.CLIENT)
  @UseGuards(VerifiedAgentGuard)
  @Post('properties/:id/inquiries')
  @ApiOperation({ summary: 'Submit a property inquiry (client)' })
  @ApiCreatedResponse({ type: InquiryResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid inquiry payload' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Client role required' })
  @ApiNotFoundResponse({ description: 'Property not found' })
  async create(
    @Param('id', ParseIntPipe) propertyId: number,
    @Body() dto: CreateInquiryDto,
    @CurrentUser() user: RequestUser,
  ): Promise<InquiryResponseDto> {
    return this.inquiriesService.create(propertyId, dto, user);
  }

  @Get('inquiries')
  @ApiOperation({
    summary: 'List inquiries (client: own, agent: own listings, admin: all)',
  })
  @ApiOkResponse({ type: [InquiryResponseDto] })
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async findAll(
    @Query() query: QueryInquiriesDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PaginatedResult<InquiryResponseDto[]>> {
    return this.inquiriesService.findAll(query, user);
  }

  @Get('inquiries/:id')
  @ApiOperation({
    summary: 'Get inquiry details (involved client, listing agent, or admin)',
  })
  @ApiOkResponse({ type: InquiryResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Not authorized to view inquiry' })
  @ApiNotFoundResponse({ description: 'Inquiry not found' })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: RequestUser,
  ): Promise<InquiryResponseDto> {
    return this.inquiriesService.findOne(id, user);
  }

  @Get('inquiries/:id/messages')
  @ApiOperation({
    summary: 'List messages in an inquiry thread chronologically',
  })
  @ApiOkResponse({ type: [InquiryMessageResponseDto] })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({
    description: 'Not authorized to view inquiry messages',
  })
  @ApiNotFoundResponse({ description: 'Inquiry not found' })
  async findMessages(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: RequestUser,
  ): Promise<InquiryMessageResponseDto[]> {
    return this.inquiriesService.findMessages(id, user);
  }

  @UseGuards(VerifiedAgentGuard)
  @Post('inquiries/:id/messages')
  @ApiOperation({
    summary:
      'Post a reply in an inquiry thread (auto-transitions new/read to replied for agent/admin)',
  })
  @ApiCreatedResponse({ type: InquiryMessageResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid message payload' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Not authorized to reply to inquiry' })
  @ApiNotFoundResponse({ description: 'Inquiry not found' })
  @ApiConflictResponse({ description: 'Cannot reply to a closed inquiry' })
  async createMessage(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateInquiryMessageDto,
    @CurrentUser() user: RequestUser,
  ): Promise<InquiryMessageResponseDto> {
    return this.inquiriesService.createMessage(id, dto, user);
  }

  @Roles(Role.AGENT, Role.ADMIN)
  @UseGuards(VerifiedAgentGuard)
  @Patch('inquiries/:id')
  @ApiOperation({
    summary: 'Update inquiry status (read or closed; agent owner or admin)',
  })
  @ApiOkResponse({ type: InquiryResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid status payload' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Not authorized to update inquiry' })
  @ApiNotFoundResponse({ description: 'Inquiry not found' })
  @ApiConflictResponse({ description: 'Invalid inquiry status transition' })
  async updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateInquiryStatusDto,
    @CurrentUser() user: RequestUser,
  ): Promise<InquiryResponseDto> {
    return this.inquiriesService.updateStatus(id, dto, user);
  }

  @Roles(Role.AGENT, Role.ADMIN)
  @UseGuards(VerifiedAgentGuard)
  @Patch('inquiries/:id/route')
  @ApiOperation({
    summary:
      'Request routing. Admin: assign agent, priority, status. Agent (owner or assignee): progress status.',
  })
  @ApiOkResponse({ type: InquiryResponseDto })
  async route(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RouteInquiryDto,
    @CurrentUser() user: RequestUser,
  ): Promise<InquiryResponseDto> {
    return this.inquiriesService.route(id, dto, user);
  }

  @Roles(Role.ADMIN)
  @UseGuards(VerifiedAgentGuard)
  @Delete('inquiries/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an inquiry (admin only)' })
  @ApiNoContentResponse({ description: 'Inquiry deleted' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Admin role required' })
  @ApiNotFoundResponse({ description: 'Inquiry not found' })
  async remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.inquiriesService.remove(id);
  }
}
