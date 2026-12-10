import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { PaginatedResult } from '../common';
import { Public } from '../common';
import { AgentsService } from './agents.service';
import { AgentResponseDto, QueryAgentsDto } from './dto/agent.dto';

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

  @Public()
  @Get(':idOrSlug')
  @ApiOperation({ summary: 'One agent profile with rating bars and latest reviews' })
  @ApiOkResponse({ type: AgentResponseDto })
  findOne(@Param('idOrSlug') idOrSlug: string): Promise<AgentResponseDto> {
    return this.agentsService.findOne(idOrSlug);
  }
}
