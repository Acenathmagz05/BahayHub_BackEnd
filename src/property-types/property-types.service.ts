import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ErrorCode, isPostgresErrorCode, slugify } from '../common';
import { CreatePropertyTypeDto } from './dto/create-property-type.dto';
import { PropertyTypeResponseDto } from './dto/property-type-response.dto';
import { UpdatePropertyTypeDto } from './dto/update-property-type.dto';
import { PropertyType } from './entities/property-type.entity';

@Injectable()
export class PropertyTypesService {
  constructor(
    @InjectRepository(PropertyType)
    private readonly propertyTypesRepository: Repository<PropertyType>,
  ) {}

  async findAll(): Promise<PropertyTypeResponseDto[]> {
    const items = await this.propertyTypesRepository.find({
      select: {
        id: true,
        name: true,
        key: true,
      },
      order: { id: 'ASC' },
    });

    return items.map((item) => this.toResponseDto(item));
  }

  async create(dto: CreatePropertyTypeDto): Promise<PropertyTypeResponseDto> {
    const entity = this.propertyTypesRepository.create({
      name: dto.name,
      key: slugify(dto.name, 30),
    });

    try {
      const saved = await this.propertyTypesRepository.save(entity);
      return this.toResponseDto(saved);
    } catch (error) {
      if (isPostgresErrorCode(error, '23505')) {
        throw new ConflictException({
          code: ErrorCode.CONFLICT,
          message: 'Property type name already exists',
        });
      }
      throw error;
    }
  }

  async update(
    id: number,
    dto: UpdatePropertyTypeDto,
  ): Promise<PropertyTypeResponseDto> {
    const entity = await this.propertyTypesRepository.findOneBy({ id });
    if (!entity) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Property type not found',
      });
    }

    if (dto.name !== undefined) {
      entity.name = dto.name;
      entity.key = entity.key ?? slugify(dto.name, 30);
    }

    try {
      const saved = await this.propertyTypesRepository.save(entity);
      return this.toResponseDto(saved);
    } catch (error) {
      if (isPostgresErrorCode(error, '23505')) {
        throw new ConflictException({
          code: ErrorCode.CONFLICT,
          message: 'Property type name already exists',
        });
      }
      throw error;
    }
  }

  async remove(id: number): Promise<void> {
    try {
      const result = await this.propertyTypesRepository.delete({ id });
      if (!result.affected) {
        throw new NotFoundException({
          code: ErrorCode.NOT_FOUND,
          message: 'Property type not found',
        });
      }
    } catch (error) {
      if (isPostgresErrorCode(error, '23503', '23001')) {
        throw new ConflictException({
          code: ErrorCode.CONFLICT,
          message: 'Property type is in use and cannot be deleted',
        });
      }
      throw error;
    }
  }

  private toResponseDto(entity: PropertyType): PropertyTypeResponseDto {
    return {
      id: entity.id,
      name: entity.name,
      key: entity.key ?? slugify(entity.name, 30),
    };
  }
}
