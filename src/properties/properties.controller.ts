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
} from '../common';
import { CreatePropertyDto } from './dto/create-property.dto';
import { PropertyResponseDto } from './dto/property-response.dto';
import { QueryMyPropertiesDto } from './dto/query-my-properties.dto';
import { QueryPropertiesDto } from './dto/query-properties.dto';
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
  @ApiOperation({ summary: 'Search and list properties (public, optional JWT)' })
  @ApiOkResponse({ type: [PropertyResponseDto] })
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  async findAll(
    @Query() query: QueryPropertiesDto,
    @CurrentUser() user?: RequestUser,
  ): Promise<PaginatedResult<PropertyResponseDto[]>> {
    return this.propertiesService.findAll(query, user);
  }

  @ApiBearerAuth()
  @Roles(Role.AGENT)
  @Get('mine')
  @ApiOperation({ summary: 'List logged-in agent own properties' })
  @ApiOkResponse({ type: [PropertyResponseDto] })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Agent role required' })
  async findMine(
    @Query() query: QueryMyPropertiesDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PaginatedResult<PropertyResponseDto[]>> {
    return this.propertiesService.findMine(query, user);
  }

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id')
  @ApiOperation({ summary: 'Get property details (public, optional JWT)' })
  @ApiOkResponse({ type: PropertyResponseDto })
  @ApiNotFoundResponse({ description: 'Property not found' })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user?: RequestUser,
  ): Promise<PropertyResponseDto> {
    return this.propertiesService.findOne(id, user);
  }

  @ApiBearerAuth()
  @Roles(Role.AGENT, Role.ADMIN)
  @Post()
  @ApiOperation({ summary: 'Create a property listing (agent or admin)' })
  @ApiCreatedResponse({ type: PropertyResponseDto })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Agent or admin role required' })
  @ApiNotFoundResponse({ description: 'Property type not found' })
  async create(
    @Body() dto: CreatePropertyDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PropertyResponseDto> {
    return this.propertiesService.create(dto, user);
  }

  @ApiBearerAuth()
  @Roles(Role.AGENT, Role.ADMIN)
  @Patch(':id')
  @ApiOperation({ summary: 'Update a property listing (owner agent or admin)' })
  @ApiOkResponse({ type: PropertyResponseDto })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Not property owner or admin' })
  @ApiNotFoundResponse({ description: 'Property or property type not found' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePropertyDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PropertyResponseDto> {
    return this.propertiesService.update(id, dto, user);
  }

  @ApiBearerAuth()
  @Roles(Role.AGENT, Role.ADMIN)
  @Patch(':id/status')
  @ApiOperation({ summary: 'Update property status (owner agent or admin)' })
  @ApiOkResponse({ type: PropertyResponseDto })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Not property owner or admin' })
  @ApiNotFoundResponse({ description: 'Property not found' })
  @ApiConflictResponse({
    description:
      'Invalid status transition or confirmed reservation exists for property',
  })
  async updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePropertyStatusDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PropertyResponseDto> {
    return this.propertiesService.updateStatus(id, dto, user);
  }

  @ApiBearerAuth()
  @Roles(Role.AGENT, Role.ADMIN)
  @Put(':id/amenities')
  @ApiOperation({
    summary: 'Replace amenities on a property listing (owner agent or admin)',
  })
  @ApiOkResponse({ type: PropertyResponseDto })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Not property owner or admin' })
  @ApiNotFoundResponse({ description: 'Property or amenity not found' })
  async updateAmenities(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePropertyAmenitiesDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PropertyResponseDto> {
    return this.propertiesService.updateAmenities(id, dto, user);
  }

  @ApiBearerAuth()
  @Roles(Role.AGENT, Role.ADMIN)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Soft-delete a property listing (owner agent or admin)',
  })
  @ApiNoContentResponse({ description: 'Property soft-deleted' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Not property owner or admin' })
  @ApiNotFoundResponse({ description: 'Property not found' })
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: RequestUser,
  ): Promise<void> {
    return this.propertiesService.remove(id, user);
  }
}
