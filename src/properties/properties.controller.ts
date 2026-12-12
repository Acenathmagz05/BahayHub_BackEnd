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
  Put,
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
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { PaginatedResult, RequestUser } from '../common';
import {
  CurrentUser,
  OptionalJwtAuthGuard,
  Public,
  Role,
  Roles,
  VerifiedAgentGuard,
} from '../common';
import { CreatePropertyDto } from './dto/create-property.dto';
import { ModeratePropertyDto } from './dto/moderate-property.dto';
import {
  LocationCountDto,
  PropertyResponseDto,
  PropertyStatsResponseDto,
} from './dto/property-response.dto';
import { QueryMyPropertiesDto } from './dto/query-my-properties.dto';
import {
  QueryPropertiesDto,
  QueryReviewQueueDto,
} from './dto/query-properties.dto';
import { UpdatePropertyAmenitiesDto } from './dto/update-property-amenities.dto';
import { UpdatePropertyStatusDto } from './dto/update-property-status.dto';
import { UpdatePropertyDto } from './dto/update-property.dto';
import { PropertiesService } from './properties.service';

@ApiTags('Properties')
@Controller('properties')
export class PropertiesController {
  constructor(private readonly propertiesService: PropertiesService) {}

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get()
  @ApiOperation({
    summary:
      'Search published listings (public, optional JWT). Default status: available,reserved',
  })
  @ApiOkResponse({ type: [PropertyResponseDto] })
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  findAll(
    @Query() query: QueryPropertiesDto,
    @CurrentUser() user?: RequestUser,
  ): Promise<PaginatedResult<PropertyResponseDto[]>> {
    return this.propertiesService.findAll(query, user);
  }

  @Public()
  @Get('stats')
  @ApiOperation({ summary: 'Hero statistics computed from published listings' })
  @ApiOkResponse({ type: PropertyStatsResponseDto })
  stats(): Promise<PropertyStatsResponseDto> {
    return this.propertiesService.stats();
  }

  @Public()
  @Get('locations')
  @ApiOperation({
    summary: 'Display locations with published listings (Location filter, chips)',
  })
  @ApiOkResponse({ type: [LocationCountDto] })
  locations(): Promise<LocationCountDto[]> {
    return this.propertiesService.locations();
  }

  @ApiBearerAuth()
  @Roles(Role.AGENT)
  @Get('mine')
  @ApiOperation({
    summary: 'My listings in every status, with review status, views and inquiry counts',
  })
  @ApiOkResponse({ type: [PropertyResponseDto] })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Agent role required' })
  findMine(
    @Query() query: QueryMyPropertiesDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PaginatedResult<PropertyResponseDto[]>> {
    return this.propertiesService.findMine(query, user);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Get('review-queue')
  @ApiOperation({ summary: 'Admin listing review queue (default awaiting_review)' })
  @ApiOkResponse({ type: [PropertyResponseDto] })
  reviewQueue(
    @Query() query: QueryReviewQueueDto,
  ): Promise<PaginatedResult<PropertyResponseDto[]>> {
    return this.propertiesService.findReviewQueue(query);
  }

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get(':idOrSlug')
  @ApiParam({ name: 'idOrSlug', example: 'modern-tropical-house-with-pool' })
  @ApiOperation({
    summary: 'Listing details by id or slug (public, optional JWT); includes canReserve',
  })
  @ApiOkResponse({ type: PropertyResponseDto })
  @ApiNotFoundResponse({ description: 'Property not found' })
  findOne(
    @Param('idOrSlug') idOrSlug: string,
    @CurrentUser() user?: RequestUser,
  ): Promise<PropertyResponseDto> {
    return this.propertiesService.findOne(idOrSlug, user, true);
  }

  @ApiBearerAuth()
  @Roles(Role.AGENT, Role.ADMIN)
  @UseGuards(VerifiedAgentGuard)
  @Post()
  @ApiOperation({
    summary:
      'Create a listing. Agent listings go to admin review (or draft); admin listings publish at once.',
  })
  @ApiCreatedResponse({ type: PropertyResponseDto })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiForbiddenResponse({ description: 'Role not allowed, or agent not yet verified' })
  @ApiNotFoundResponse({ description: 'Property type or development not found' })
  create(
    @Body() dto: CreatePropertyDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PropertyResponseDto> {
    return this.propertiesService.create(dto, user);
  }

  @ApiBearerAuth()
  @Roles(Role.AGENT, Role.ADMIN)
  @UseGuards(VerifiedAgentGuard)
  @Patch(':id')
  @ApiOperation({ summary: 'Update a listing (owner agent or admin)' })
  @ApiOkResponse({ type: PropertyResponseDto })
  @ApiForbiddenResponse({ description: 'Not property owner or admin' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePropertyDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PropertyResponseDto> {
    return this.propertiesService.update(id, dto, user);
  }

  @ApiBearerAuth()
  @Roles(Role.AGENT, Role.ADMIN)
  @UseGuards(VerifiedAgentGuard)
  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send a draft or revised listing to admin review' })
  @ApiOkResponse({ type: PropertyResponseDto })
  @ApiConflictResponse({ description: 'Listing is not a draft or revision' })
  submit(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: RequestUser,
  ): Promise<PropertyResponseDto> {
    return this.propertiesService.submitForReview(id, user);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Patch(':id/moderation')
  @ApiOperation({ summary: 'Admin: publish, request revision, or reject a listing' })
  @ApiOkResponse({ type: PropertyResponseDto })
  moderate(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ModeratePropertyDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PropertyResponseDto> {
    return this.propertiesService.moderate(id, dto, user);
  }

  @ApiBearerAuth()
  @Roles(Role.AGENT, Role.ADMIN)
  @UseGuards(VerifiedAgentGuard)
  @Patch(':id/status')
  @ApiOperation({ summary: 'Update availability (owner agent or admin)' })
  @ApiOkResponse({ type: PropertyResponseDto })
  @ApiConflictResponse({
    description: 'Invalid transition or a confirmed reservation holds the listing',
  })
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePropertyStatusDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PropertyResponseDto> {
    return this.propertiesService.updateStatus(id, dto, user);
  }

  @ApiBearerAuth()
  @Roles(Role.AGENT, Role.ADMIN)
  @UseGuards(VerifiedAgentGuard)
  @Put(':id/amenities')
  @ApiOperation({ summary: 'Replace amenities on a listing (owner agent or admin)' })
  @ApiOkResponse({ type: PropertyResponseDto })
  updateAmenities(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePropertyAmenitiesDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PropertyResponseDto> {
    return this.propertiesService.updateAmenities(id, dto, user);
  }

  @ApiBearerAuth()
  @Roles(Role.AGENT, Role.ADMIN)
  @UseGuards(VerifiedAgentGuard)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete a listing (owner agent or admin)' })
  @ApiNoContentResponse({ description: 'Property soft-deleted' })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: RequestUser,
  ): Promise<void> {
    return this.propertiesService.remove(id, user);
  }
}
