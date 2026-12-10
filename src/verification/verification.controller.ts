import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Put,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { PaginatedResult, RequestUser } from '../common';
import { CurrentUser, MAX_DOCUMENT_BYTES, Role, Roles } from '../common';
import { AgentApplicationDto } from './dto/agent-application.dto';
import { BuyerIdDto } from './dto/buyer-id.dto';
import { QueryVerificationDto } from './dto/query-verification.dto';
import {
  DocumentDecisionDto,
  ReviewDecisionDto,
} from './dto/review-decision.dto';
import {
  AgentCredentialResponseDto,
  AgentDocumentResponseDto,
  BuyerIdCheckResponseDto,
} from './dto/verification-response.dto';
import {
  AGENT_DOCUMENT_FIELDS,
  BUYER_ID_FIELD,
  VerificationService,
} from './verification.service';
import type { UploadedFileMap } from './verification.service';

/**
 * Agent PRC applications and buyer ID checks. Every route is owner or admin
 * only; nothing here is public. Files are private Cloudinary assets and are
 * shown through 5-minute signed links.
 */
@ApiTags('Verification')
@ApiBearerAuth()
@Controller('verification')
export class VerificationController {
  constructor(private readonly verificationService: VerificationService) {}

  // -------------------------------------------------------------- own records

  @Roles(Role.AGENT)
  @Get('agent/me')
  @ApiOperation({ summary: 'My agent application and its review status' })
  @ApiOkResponse({ type: AgentCredentialResponseDto })
  myAgentApplication(
    @CurrentUser('id') userId: number,
  ): Promise<AgentCredentialResponseDto> {
    return this.verificationService.getAgentCredential(userId, true);
  }

  @Roles(Role.AGENT)
  @Put('agent/me')
  @UseInterceptors(
    FileFieldsInterceptor(AGENT_DOCUMENT_FIELDS, {
      limits: { fileSize: MAX_DOCUMENT_BYTES, files: AGENT_DOCUMENT_FIELDS.length },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary:
      'Resubmit or renew my agent application (license fields + files license, gov_id, resume, nbi, photo, ptr, cpd?, org?)',
  })
  @ApiOkResponse({ type: AgentCredentialResponseDto })
  resubmitAgentApplication(
    @CurrentUser() user: RequestUser,
    @Body() dto: AgentApplicationDto,
    @UploadedFiles() files: UploadedFileMap,
  ): Promise<AgentCredentialResponseDto> {
    return this.verificationService.submitAgentApplication(user, dto, files);
  }

  @Roles(Role.CLIENT)
  @Get('buyer/me')
  @ApiOperation({ summary: 'My buyer ID check and its review status' })
  @ApiOkResponse({ type: BuyerIdCheckResponseDto })
  myBuyerCheck(@CurrentUser('id') userId: number): Promise<BuyerIdCheckResponseDto> {
    return this.verificationService.getBuyerCheck(userId, true);
  }

  @Roles(Role.CLIENT)
  @Put('buyer/me')
  @UseInterceptors(
    FileFieldsInterceptor([BUYER_ID_FIELD], {
      limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Submit or resubmit my ID check (phone, idType, idNumber, idConsent + file idPhoto)',
  })
  @ApiOkResponse({ type: BuyerIdCheckResponseDto })
  submitBuyerCheck(
    @CurrentUser() user: RequestUser,
    @Body() dto: BuyerIdDto,
    @UploadedFiles() files: UploadedFileMap,
  ): Promise<BuyerIdCheckResponseDto> {
    return this.verificationService.submitBuyerCheck(user, dto, files);
  }

  // -------------------------------------------------------------------- admin

  @Roles(Role.ADMIN)
  @Get('summary')
  @ApiOperation({ summary: 'Counts waiting for a decision (admin badge)' })
  summary(): Promise<{ agentsPending: number; buyersPending: number }> {
    return this.verificationService.summary();
  }

  @Roles(Role.ADMIN)
  @Get('agents')
  @ApiOperation({ summary: 'Agent applications (filter by status)' })
  @ApiOkResponse({ type: [AgentCredentialResponseDto] })
  listAgents(
    @Query() query: QueryVerificationDto,
  ): Promise<PaginatedResult<AgentCredentialResponseDto[]>> {
    return this.verificationService.listAgentCredentials(query);
  }

  @Roles(Role.ADMIN)
  @Get('agents/:userId')
  @ApiOperation({ summary: 'One agent application with signed document links' })
  @ApiOkResponse({ type: AgentCredentialResponseDto })
  getAgent(
    @Param('userId', ParseIntPipe) userId: number,
  ): Promise<AgentCredentialResponseDto> {
    return this.verificationService.getAgentCredential(userId, true);
  }

  @Roles(Role.ADMIN)
  @Patch('agents/:userId')
  @ApiOperation({
    summary:
      'Approve (verified) or reject an agent application. Approval activates a pending account and sets the PRC Verified label.',
  })
  @ApiOkResponse({ type: AgentCredentialResponseDto })
  reviewAgent(
    @CurrentUser() admin: RequestUser,
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: ReviewDecisionDto,
  ): Promise<AgentCredentialResponseDto> {
    return this.verificationService.reviewAgent(admin, userId, dto);
  }

  @Roles(Role.ADMIN)
  @Patch('agents/:userId/documents/:documentId')
  @ApiOperation({ summary: 'Approve or reject one agent document' })
  @ApiOkResponse({ type: AgentDocumentResponseDto })
  reviewDocument(
    @CurrentUser() admin: RequestUser,
    @Param('userId', ParseIntPipe) userId: number,
    @Param('documentId', ParseIntPipe) documentId: number,
    @Body() dto: DocumentDecisionDto,
  ): Promise<AgentDocumentResponseDto> {
    return this.verificationService.reviewDocument(admin, userId, documentId, dto);
  }

  @Roles(Role.ADMIN)
  @Get('buyers')
  @ApiOperation({ summary: 'Buyer ID checks (filter by status)' })
  @ApiOkResponse({ type: [BuyerIdCheckResponseDto] })
  listBuyers(
    @Query() query: QueryVerificationDto,
  ): Promise<PaginatedResult<BuyerIdCheckResponseDto[]>> {
    return this.verificationService.listBuyerChecks(query);
  }

  @Roles(Role.ADMIN)
  @Get('buyers/:userId')
  @ApiOperation({ summary: 'One buyer ID check with a signed photo link' })
  @ApiOkResponse({ type: BuyerIdCheckResponseDto })
  getBuyer(
    @Param('userId', ParseIntPipe) userId: number,
  ): Promise<BuyerIdCheckResponseDto> {
    return this.verificationService.getBuyerCheck(userId, true);
  }

  @Roles(Role.ADMIN)
  @Patch('buyers/:userId')
  @ApiOperation({ summary: 'Approve (verified) or reject a buyer ID check' })
  @ApiOkResponse({ type: BuyerIdCheckResponseDto })
  reviewBuyer(
    @CurrentUser() admin: RequestUser,
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: ReviewDecisionDto,
  ): Promise<BuyerIdCheckResponseDto> {
    return this.verificationService.reviewBuyer(admin, userId, dto);
  }
}
