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
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { PaginatedResult, RequestUser } from '../common';
import { CurrentUser, Public, Role, Roles } from '../common';
import { DevelopmentsService } from './developments.service';
import {
  CreateDevelopmentDto,
  DevelopmentResponseDto,
  QueryDevelopmentsDto,
  UpdateDevelopmentDto,
} from './dto/development.dto';

@ApiTags('Developments')
@Controller('developments')
export class DevelopmentsController {
  constructor(private readonly developmentsService: DevelopmentsService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary:
      'New-development projects; meta.summary has projects, totalUnits, startingPrice, readyForOccupancy',
  })
  @ApiOkResponse({ type: [DevelopmentResponseDto] })
  findAll(
    @Query() query: QueryDevelopmentsDto,
  ): Promise<PaginatedResult<DevelopmentResponseDto[]>> {
    return this.developmentsService.findAll(query);
  }

  @Public()
  @Get(':idOrSlug')
  @ApiOperation({ summary: 'One project by id or slug, with its listed units count' })
  @ApiOkResponse({ type: DevelopmentResponseDto })
  findOne(@Param('idOrSlug') idOrSlug: string): Promise<DevelopmentResponseDto> {
    return this.developmentsService.findOne(idOrSlug);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Post()
  @ApiOperation({ summary: 'Create a project with its address (admin)' })
  @ApiOkResponse({ type: DevelopmentResponseDto })
  create(
    @Body() dto: CreateDevelopmentDto,
    @CurrentUser() admin: RequestUser,
  ): Promise<DevelopmentResponseDto> {
    return this.developmentsService.create(dto, admin);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Patch(':id')
  @ApiOperation({ summary: 'Update a project (admin)' })
  @ApiOkResponse({ type: DevelopmentResponseDto })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDevelopmentDto,
  ): Promise<DevelopmentResponseDto> {
    return this.developmentsService.update(id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a project (admin)' })
  @ApiConflictResponse({ description: 'Listings still reference the project' })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() admin: RequestUser,
  ): Promise<void> {
    return this.developmentsService.remove(id, admin);
  }
}
