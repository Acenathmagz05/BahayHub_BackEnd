import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { PaginatedResult } from '../common';
import { CurrentUser, Public, Role, Roles } from '../common';
import { AgentsService } from './agents.service';
import { AgentResponseDto, QueryAgentsDto } from './dto/agent.dto';
import { AgentOverviewResponseDto } from './dto/agent-overview.dto';

@ApiTags('Agents')
@Controller('agents')
export class AgentsController {
  constructor(private readonly agentsService: AgentsService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary:
      'Public agent directory: name, verified label, rating, listings, closed deals, areas. No contact or license data.',
  })
  @ApiOkResponse({ type: [AgentResponseDto] })
  findAll(@Query() query: QueryAgentsDto): Promise<PaginatedResult<AgentResponseDto[]>> {
    return this.agentsService.findAll(query);
  }

  /**
   * Declared before `:idOrSlug` so "me" is never parsed as a public slug.
   * Allows PENDING agents so their workspace can render "License under review"
   * in a single round-trip.
   */
  @ApiBearerAuth()
  @Roles(Role.AGENT)
  @Get('me/overview')
  @ApiOperation({
    summary:
      'Authenticated agent workspace overview (profile, verification, attention counts, earnings, metrics, recent deals & activity)',
  })
  @ApiOkResponse({ type: AgentOverviewResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Agent role required' })
  @ApiNotFoundResponse({ description: 'Agent not found' })
  myOverview(@CurrentUser('id') agentId: number): Promise<AgentOverviewResponseDto> {
    return this.agentsService.getMyOverview(agentId);
  }

  @Public()
  @Get(':idOrSlug')
  @ApiOperation({ summary: 'One agent profile with rating bars and latest reviews' })
  @ApiOkResponse({ type: AgentResponseDto })
  findOne(@Param('idOrSlug') idOrSlug: string): Promise<AgentResponseDto> {
    return this.agentsService.findOne(idOrSlug);
  }
}
