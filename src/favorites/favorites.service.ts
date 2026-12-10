import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  ErrorCode,
  isPostgresErrorCode,
  PaginatedResult,
  RequestUser,
} from '../common';
import { PropertiesService, Property } from '../properties';
import { PropertyResponseDto } from '../properties/dto/property-response.dto';
import { CreateFavoriteDto } from './dto/create-favorite.dto';
import { FavoriteResponseDto } from './dto/favorite-response.dto';
import { QueryFavoritesDto } from './dto/query-favorites.dto';
import { Favorite } from './entities/favorite.entity';

@Injectable()
export class FavoritesService {
  constructor(
    @InjectRepository(Favorite)
    private readonly favoritesRepository: Repository<Favorite>,
    @InjectRepository(Property)
    private readonly propertiesRepository: Repository<Property>,
    private readonly propertiesService: PropertiesService,
  ) {}

  async findAll(
    query: QueryFavoritesDto,
    currentUser: RequestUser,
  ): Promise<PaginatedResult<PropertyResponseDto[]>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    const qb = this.favoritesRepository
      .createQueryBuilder('favorite')
      .innerJoinAndSelect('favorite.property', 'property')
      .leftJoinAndSelect('property.address', 'address')
      .leftJoinAndSelect('property.type', 'type')
      .leftJoinAndSelect('property.agent', 'agent')
      .leftJoinAndSelect('property.development', 'development')
      .leftJoinAndSelect('property.amenities', 'amenities')
      .leftJoinAndSelect('property.images', 'images')
      .where('favorite.userId = :userId', { userId: currentUser.id })
      .andWhere('property.deletedAt IS NULL')
      .orderBy('favorite.createdAt', 'DESC')
      .addOrderBy('favorite.propertyId', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();

    return {
      data: items.map((favorite) =>
        this.propertiesService.toResponseDto(favorite.property, {
          isFavorite: true,
          includeAgentPhone: true,
          includeOwnerFields: false,
        }),
      ),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async create(
    dto: CreateFavoriteDto,
    currentUser: RequestUser,
  ): Promise<FavoriteResponseDto> {
    const property = await this.propertiesRepository.findOneBy({
      id: dto.propertyId,
    });
    if (!property) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Property not found',
      });
    }

    const existing = await this.favoritesRepository.findOneBy({
      userId: currentUser.id,
      propertyId: dto.propertyId,
    });
    if (existing) {
      return this.toFavoriteResponseDto(existing);
    }

    try {
      const favorite = this.favoritesRepository.create({
        userId: currentUser.id,
        propertyId: dto.propertyId,
      });
      const saved = await this.favoritesRepository.save(favorite);
      return this.toFavoriteResponseDto(saved);
    } catch (error) {
      if (isPostgresErrorCode(error, '23505')) {
        const raced = await this.favoritesRepository.findOneBy({
          userId: currentUser.id,
          propertyId: dto.propertyId,
        });
        if (raced) {
          return this.toFavoriteResponseDto(raced);
        }
      }
      throw error;
    }
  }

  async remove(propertyId: number, currentUser: RequestUser): Promise<void> {
    const result = await this.favoritesRepository.delete({
      userId: currentUser.id,
      propertyId,
    });

    if (!result.affected) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Favorite not found',
      });
    }
  }

  private toFavoriteResponseDto(favorite: Favorite): FavoriteResponseDto {
    return {
      userId: favorite.userId,
      propertyId: favorite.propertyId,
      createdAt: favorite.createdAt,
    };
  }
}
