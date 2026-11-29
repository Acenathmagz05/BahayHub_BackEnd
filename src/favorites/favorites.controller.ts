import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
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
import { CurrentUser, Role, Roles } from '../common';
import { PropertyResponseDto } from '../properties/dto/property-response.dto';
import { CreateFavoriteDto } from './dto/create-favorite.dto';
import { FavoriteResponseDto } from './dto/favorite-response.dto';
import { QueryFavoritesDto } from './dto/query-favorites.dto';
import { FavoritesService } from './favorites.service';

@ApiTags('Favorites')
@ApiBearerAuth()
@Roles(Role.CLIENT)
@Controller('favorites')
export class FavoritesController {
  constructor(private readonly favoritesService: FavoritesService) {}

  @Get()
  @ApiOperation({ summary: 'List logged-in client favorited properties' })
  @ApiOkResponse({ type: [PropertyResponseDto] })
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Client role required' })
  async findAll(
    @Query() query: QueryFavoritesDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PaginatedResult<PropertyResponseDto[]>> {
    return this.favoritesService.findAll(query, user);
  }

  @Post()
  @ApiOperation({ summary: 'Add a property to client favorites (idempotent)' })
  @ApiCreatedResponse({ type: FavoriteResponseDto })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Client role required' })
  @ApiNotFoundResponse({ description: 'Property not found' })
  async create(
    @Body() dto: CreateFavoriteDto,
    @CurrentUser() user: RequestUser,
  ): Promise<FavoriteResponseDto> {
    return this.favoritesService.create(dto, user);
  }

  @Delete(':propertyId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a property from client favorites' })
  @ApiNoContentResponse({ description: 'Favorite removed' })
  @ApiBadRequestResponse({ description: 'Invalid propertyId parameter' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Client role required' })
  @ApiNotFoundResponse({ description: 'Favorite not found' })
  async remove(
    @Param('propertyId', ParseIntPipe) propertyId: number,
    @CurrentUser() user: RequestUser,
  ): Promise<void> {
    return this.favoritesService.remove(propertyId, user);
  }
}
