import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { randomUUID } from 'node:crypto';

export interface CloudinaryUploadResult {
  imageUrl: string;
  publicId: string;
}

@Injectable()
export class CloudinaryService {
  private readonly logger = new Logger(CloudinaryService.name);

  constructor(private readonly configService: ConfigService) {
    cloudinary.config({
      cloud_name: this.configService.getOrThrow<string>(
        'CLOUDINARY_CLOUD_NAME',
      ),
      api_key: this.configService.getOrThrow<string>('CLOUDINARY_API_KEY'),
      api_secret: this.configService.getOrThrow<string>(
        'CLOUDINARY_API_SECRET',
      ),
      secure: true,
    });
  }

  async uploadPropertyImage(
    buffer: Buffer,
    propertyId: number,
  ): Promise<CloudinaryUploadResult> {
    const publicId = `bahayhub/properties/${propertyId}/${randomUUID()}`;

    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          public_id: publicId,
          resource_type: 'image',
          overwrite: false,
        },
        (error, uploadResult) => {
          if (error || !uploadResult) {
            reject(
              error instanceof Error
                ? error
                : new Error('Cloudinary upload failed'),
            );
            return;
          }
          resolve(uploadResult);
        },
      );

      uploadStream.end(buffer);
    });

    return {
      imageUrl: result.secure_url,
      publicId: result.public_id,
    };
  }

  async deleteImage(urlOrPublicId: string): Promise<void> {
    const publicId = this.extractPublicId(urlOrPublicId);
    if (!publicId) {
      return;
    }

    try {
      await cloudinary.uploader.destroy(publicId, {
        resource_type: 'image',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Best-effort Cloudinary delete failed for "${publicId}": ${message}`,
      );
    }
  }

  extractPublicId(urlOrPublicId: string): string | null {
    const trimmed = urlOrPublicId.trim();
    if (!trimmed) {
      return null;
    }

    if (!/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }

    try {
      const parsed = new URL(trimmed);
      if (!parsed.hostname.includes('cloudinary.com')) {
        return null;
      }

      const match = /\/upload\/(?:v\d+\/)?(.+?)(?:\.[^./]+)?$/.exec(
        parsed.pathname,
      );
      return match?.[1] ?? null;
    } catch {
      return null;
    }
  }
}
