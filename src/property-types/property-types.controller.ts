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
import { Public, Role, Roles } from '../common';
import { CreatePropertyTypeDto } from './dto/create-property-type.dto';
import { PropertyTypeResponseDto } from './dto/property-type-response.dto';
import { UpdatePropertyTypeDto } from './dto/update-property-type.dto';
import { PropertyTypesService } from './property-types.service';

@ApiTags('Property Types')
@Controller('property-types')
export class PropertyTypesController {
  constructor(private readonly propertyTypesService: PropertyTypesService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List all property types' })
  @ApiOkResponse({ type: [PropertyTypeResponseDto] })
  async findAll(): Promise<PropertyTypeResponseDto[]> {
    return this.propertyTypesService.findAll();
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Post()
  @ApiOperation({ summary: 'Create a property type (admin only)' })
  @ApiCreatedResponse({ type: PropertyTypeResponseDto })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Admin role required' })
  @ApiConflictResponse({ description: 'Property type name already exists' })
  async create(
    @Body() dto: CreatePropertyTypeDto,
  ): Promise<PropertyTypeResponseDto> {
    return this.propertyTypesService.create(dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Patch(':id')
  @ApiOperation({ summary: 'Update a property type (admin only)' })
  @ApiOkResponse({ type: PropertyTypeResponseDto })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Admin role required' })
  @ApiNotFoundResponse({ description: 'Property type not found' })
  @ApiConflictResponse({ description: 'Property type name already exists' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePropertyTypeDto,
  ): Promise<PropertyTypeResponseDto> {
    return this.propertyTypesService.update(id, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a property type (admin only)' })
  @ApiNoContentResponse({ description: 'Property type deleted' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Admin role required' })
  @ApiNotFoundResponse({ description: 'Property type not found' })
  @ApiConflictResponse({
    description: 'Property type is in use and cannot be deleted',
  })
  async remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.propertyTypesService.remove(id);
  }
}
