import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type {} from 'multer';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnsupportedMediaTypeResponse,
} from '@nestjs/swagger';
import type { RequestUser } from '../common';
import { CurrentUser, Role, Roles, VerifiedAgentGuard } from '../common';
import { PropertyImageResponseDto } from './dto/property-image-response.dto';
import { UpdatePropertyImageDto } from './dto/update-property-image.dto';
import { UploadPropertyImageDto } from './dto/upload-property-image.dto';
import {
  MAX_IMAGE_SIZE_BYTES,
  PropertyImagesService,
} from './property-images.service';

@ApiTags('Property Images')
@ApiBearerAuth()
@UseGuards(VerifiedAgentGuard)
@Controller('properties/:id/images')
export class PropertyImagesController {
  constructor(private readonly propertyImagesService: PropertyImagesService) {}

  @Roles(Role.AGENT, Role.ADMIN)
  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_IMAGE_SIZE_BYTES },
    }),
  )
  @ApiOperation({
    summary: 'Upload an image for a property listing (owner agent or admin)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'JPG, PNG, or WebP image (max 5 MB)',
        },
        caption: { type: 'string', maxLength: 150 },
        isPrimary: { type: 'boolean' },
        sortOrder: { type: 'integer', minimum: 0 },
      },
    },
  })
  @ApiCreatedResponse({ type: PropertyImageResponseDto })
  @ApiBadRequestResponse({ description: 'Validation failed or missing file' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Not property owner or admin' })
  @ApiNotFoundResponse({ description: 'Property not found' })
  @ApiConflictResponse({ description: 'Maximum 15 images per property reached' })
  @ApiPayloadTooLargeResponse({ description: 'File exceeds 5 MB limit' })
  @ApiUnsupportedMediaTypeResponse({
    description: 'Only JPG, PNG, and WebP images are allowed',
  })
  async upload(
    @Param('id', ParseIntPipe) propertyId: number,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UploadPropertyImageDto,
    @CurrentUser() currentUser: RequestUser,
  ): Promise<PropertyImageResponseDto> {
    return this.propertyImagesService.uploadImage(
      propertyId,
      file,
      dto,
      currentUser,
    );
  }

  @Roles(Role.AGENT, Role.ADMIN)
  @Patch(':imageId')
  @ApiOperation({
    summary: 'Update property image metadata or set as primary (owner agent or admin)',
  })
  @ApiOkResponse({ type: PropertyImageResponseDto })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Not property owner or admin' })
  @ApiNotFoundResponse({ description: 'Property or image not found' })
  async update(
    @Param('id', ParseIntPipe) propertyId: number,
    @Param('imageId', ParseIntPipe) imageId: number,
    @Body() dto: UpdatePropertyImageDto,
    @CurrentUser() currentUser: RequestUser,
  ): Promise<PropertyImageResponseDto> {
    return this.propertyImagesService.updateImage(
      propertyId,
      imageId,
      dto,
      currentUser,
    );
  }

  @Roles(Role.AGENT, Role.ADMIN)
  @Delete(':imageId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a property image (owner agent or admin)',
  })
  @ApiNoContentResponse({ description: 'Property image deleted' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Not property owner or admin' })
  @ApiNotFoundResponse({ description: 'Property or image not found' })
  async remove(
    @Param('id', ParseIntPipe) propertyId: number,
    @Param('imageId', ParseIntPipe) imageId: number,
    @CurrentUser() currentUser: RequestUser,
  ): Promise<void> {
    return this.propertyImagesService.removeImage(
      propertyId,
      imageId,
      currentUser,
    );
  }
}
