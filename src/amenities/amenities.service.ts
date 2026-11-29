import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ErrorCode, isPostgresErrorCode } from '../common';
import { AmenityResponseDto } from './dto/amenity-response.dto';
import { CreateAmenityDto } from './dto/create-amenity.dto';
import { UpdateAmenityDto } from './dto/update-amenity.dto';
import { Amenity } from './entities/amenity.entity';

@Injectable()
export class AmenitiesService {
  constructor(
    @InjectRepository(Amenity)
    private readonly amenitiesRepository: Repository<Amenity>,
  ) {}

  async findAll(): Promise<AmenityResponseDto[]> {
    const items = await this.amenitiesRepository.find({
      select: {
        id: true,
        name: true,
        icon: true,
      },
      order: { id: 'ASC' },
    });

    return items.map((item) => this.toResponseDto(item));
  }

  async create(dto: CreateAmenityDto): Promise<AmenityResponseDto> {
    const entity = this.amenitiesRepository.create({
      name: dto.name,
      icon: dto.icon ?? null,
    });

    try {
      const saved = await this.amenitiesRepository.save(entity);
      return this.toResponseDto(saved);
    } catch (error) {
      if (isPostgresErrorCode(error, '23505')) {
        throw new ConflictException({
          code: ErrorCode.CONFLICT,
          message: 'Amenity name already exists',
        });
      }
      throw error;
    }
  }

  async update(id: number, dto: UpdateAmenityDto): Promise<AmenityResponseDto> {
    const entity = await this.amenitiesRepository.findOneBy({ id });
    if (!entity) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Amenity not found',
      });
    }

    if (dto.name !== undefined) {
      entity.name = dto.name;
    }
    if (dto.icon !== undefined) {
      entity.icon = dto.icon;
    }

    try {
      const saved = await this.amenitiesRepository.save(entity);
      return this.toResponseDto(saved);
    } catch (error) {
      if (isPostgresErrorCode(error, '23505')) {
        throw new ConflictException({
          code: ErrorCode.CONFLICT,
          message: 'Amenity name already exists',
        });
      }
      throw error;
    }
  }

  async remove(id: number): Promise<void> {
    const refs = (await this.amenitiesRepository.query(
      'SELECT 1 FROM "property_amenities" WHERE "amenity_id" = $1 LIMIT 1',
      [id],
    )) as unknown[];

    if (refs.length > 0) {
      throw new ConflictException({
        code: ErrorCode.CONFLICT,
        message: 'Amenity is in use and cannot be deleted',
      });
    }

    try {
      const result = await this.amenitiesRepository.delete({ id });
      if (!result.affected) {
        throw new NotFoundException({
          code: ErrorCode.NOT_FOUND,
          message: 'Amenity not found',
        });
      }
    } catch (error) {
      if (isPostgresErrorCode(error, '23503', '23001')) {
        throw new ConflictException({
          code: ErrorCode.CONFLICT,
          message: 'Amenity is in use and cannot be deleted',
        });
      }
      throw error;
    }
  }

  private toResponseDto(entity: Amenity): AmenityResponseDto {
    return {
      id: entity.id,
      name: entity.name,
      icon: entity.icon,
    };
  }
}
