import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type {} from 'multer';
import { DataSource, Repository } from 'typeorm';
import { ErrorCode, RequestUser, Role } from '../common';
import { Property } from '../properties/entities/property.entity';
import { CloudinaryService } from '../storage';
import { PropertyImageResponseDto } from './dto/property-image-response.dto';
import { UpdatePropertyImageDto } from './dto/update-property-image.dto';
import { UploadPropertyImageDto } from './dto/upload-property-image.dto';
import { PropertyImage } from './entities/property-image.entity';

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES_PER_PROPERTY = 15;

type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

@Injectable()
export class PropertyImagesService {
  constructor(
    @InjectRepository(PropertyImage)
    private readonly propertyImagesRepository: Repository<PropertyImage>,
    @InjectRepository(Property)
    private readonly propertiesRepository: Repository<Property>,
    private readonly cloudinaryService: CloudinaryService,
    private readonly dataSource: DataSource,
  ) {}

  async uploadImage(
    propertyId: number,
    file: Express.Multer.File | undefined,
    dto: UploadPropertyImageDto,
    currentUser: RequestUser,
  ): Promise<PropertyImageResponseDto> {
    this.validateUploadedFile(file);

    const property = await this.findPropertyOrFail(propertyId);
    this.assertOwnership(property, currentUser);

    const existingCount = await this.propertyImagesRepository.count({
      where: { propertyId },
    });
    if (existingCount >= MAX_IMAGES_PER_PROPERTY) {
      throw new ConflictException({
        code: ErrorCode.CONFLICT,
        message: `A property can have at most ${MAX_IMAGES_PER_PROPERTY} images`,
      });
    }

    const uploaded = await this.cloudinaryService.uploadPropertyImage(
      file.buffer,
      propertyId,
    );

    try {
      const saved = await this.dataSource.transaction(async (manager) => {
        const propertyRepo = manager.getRepository(Property);
        const imageRepo = manager.getRepository(PropertyImage);

        await propertyRepo
          .createQueryBuilder('property')
          .setLock('pessimistic_write')
          .where('property.id = :propertyId', { propertyId })
          .getOne();

        const currentCount = await imageRepo.count({ where: { propertyId } });
        if (currentCount >= MAX_IMAGES_PER_PROPERTY) {
          throw new ConflictException({
            code: ErrorCode.CONFLICT,
            message: `A property can have at most ${MAX_IMAGES_PER_PROPERTY} images`,
          });
        }

        const shouldBePrimary = dto.isPrimary === true || currentCount === 0;
        if (shouldBePrimary) {
          await imageRepo.update(
            { propertyId, isPrimary: true },
            { isPrimary: false },
          );
        }

        const entity = imageRepo.create({
          propertyId,
          imageUrl: uploaded.imageUrl,
          caption: dto.caption ?? null,
          isPrimary: shouldBePrimary,
          sortOrder: dto.sortOrder ?? 0,
        });

        return imageRepo.save(entity);
      });

      return this.toResponseDto(saved);
    } catch (error) {
      await this.cloudinaryService.deleteImage(uploaded.publicId);
      throw error;
    }
  }

  async updateImage(
    propertyId: number,
    imageId: number,
    dto: UpdatePropertyImageDto,
    currentUser: RequestUser,
  ): Promise<PropertyImageResponseDto> {
    const property = await this.findPropertyOrFail(propertyId);
    this.assertOwnership(property, currentUser);

    const updated = await this.dataSource.transaction(async (manager) => {
      const imageRepo = manager.getRepository(PropertyImage);
      const image = await imageRepo.findOne({
        where: { id: imageId, propertyId },
      });

      if (!image) {
        throw new NotFoundException({
          code: ErrorCode.NOT_FOUND,
          message: 'Property image not found',
        });
      }

      if (dto.isPrimary === true) {
        await imageRepo.update(
          { propertyId, isPrimary: true },
          { isPrimary: false },
        );
        image.isPrimary = true;
      } else if (dto.isPrimary === false) {
        image.isPrimary = false;
      }

      if (dto.caption !== undefined) {
        image.caption = dto.caption;
      }

      if (dto.sortOrder !== undefined) {
        image.sortOrder = dto.sortOrder;
      }

      return imageRepo.save(image);
    });

    return this.toResponseDto(updated);
  }

  async removeImage(
    propertyId: number,
    imageId: number,
    currentUser: RequestUser,
  ): Promise<void> {
    const property = await this.findPropertyOrFail(propertyId);
    this.assertOwnership(property, currentUser);

    const image = await this.propertyImagesRepository.findOne({
      where: { id: imageId, propertyId },
    });

    if (!image) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Property image not found',
      });
    }

    await this.propertyImagesRepository.delete({ id: image.id, propertyId });
    await this.cloudinaryService.deleteImage(image.imageUrl);
  }

  private validateUploadedFile(
    file: Express.Multer.File | undefined,
  ): asserts file is Express.Multer.File {
    if (!file || !file.buffer) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: [{ field: 'file', message: 'Image file is required' }],
      });
    }

    if (
      file.size > MAX_IMAGE_SIZE_BYTES ||
      file.buffer.length > MAX_IMAGE_SIZE_BYTES
    ) {
      throw new PayloadTooLargeException({
        code: ErrorCode.PAYLOAD_TOO_LARGE,
        message: 'Image file size must not exceed 5 MB',
      });
    }

    const detectedMime = this.detectMagicMime(file.buffer);
    if (!detectedMime || file.mimetype !== detectedMime) {
      throw new UnsupportedMediaTypeException({
        code: ErrorCode.UNSUPPORTED_MEDIA_TYPE,
        message: 'Only JPG, PNG, and WebP images are allowed',
      });
    }
  }

  private detectMagicMime(buffer: Buffer): AllowedImageMime | null {
    if (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    ) {
      return 'image/jpeg';
    }

    if (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return 'image/png';
    }

    if (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'image/webp';
    }

    return null;
  }

  private async findPropertyOrFail(propertyId: number): Promise<Property> {
    const property = await this.propertiesRepository.findOneBy({
      id: propertyId,
    });
    if (!property) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Property not found',
      });
    }
    return property;
  }

  private assertOwnership(property: Property, currentUser: RequestUser): void {
    if (
      currentUser.role !== Role.ADMIN &&
      property.agentId !== currentUser.id
    ) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'You do not have permission to modify images for this property',
      });
    }
  }

  private toResponseDto(image: PropertyImage): PropertyImageResponseDto {
    return {
      id: image.id,
      propertyId: image.propertyId,
      imageUrl: image.imageUrl,
      caption: image.caption,
      isPrimary: image.isPrimary,
      sortOrder: image.sortOrder,
    };
  }
}
