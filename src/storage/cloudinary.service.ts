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

  /** Public image such as a profile photo; returns its CDN URL. */
  async uploadPublicImage(
    buffer: Buffer,
    folder: string,
  ): Promise<CloudinaryUploadResult> {
    const publicId = `bahayhub/${folder}/${randomUUID()}`;
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          public_id: publicId,
          resource_type: 'image',
          overwrite: false,
          transformation: [{ width: 600, height: 600, crop: 'limit' }],
        },
        (error: unknown, uploadResult: UploadApiResponse | undefined) => {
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
    return { imageUrl: result.secure_url, publicId: result.public_id };
  }

  /**
   * Uploads a sensitive document (agent license, ID, clearance...) as an
   * authenticated asset: it has no public URL and can only be opened through
   * a short-lived signed link from getPrivateDocumentUrl().
   */
  async uploadPrivateDocument(
    buffer: Buffer,
    folder: string,
    mimeType: string,
  ): Promise<CloudinaryUploadResult> {
    const publicId = `bahayhub/private/${folder}/${randomUUID()}`;
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          public_id: publicId,
          resource_type: 'image',
          type: 'authenticated',
          format: this.formatOf(mimeType),
          overwrite: false,
        },
        (error: unknown, uploadResult: UploadApiResponse | undefined) => {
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

    return { imageUrl: '', publicId: result.public_id };
  }

  /** Signed download link that expires after `ttlSeconds` (default 5 minutes). */
  getPrivateDocumentUrl(
    publicId: string,
    mimeType: string,
    ttlSeconds = 300,
  ): string {
    return cloudinary.utils.private_download_url(
      publicId,
      this.formatOf(mimeType),
      {
        resource_type: 'image',
        type: 'authenticated',
        expires_at: Math.floor(Date.now() / 1000) + ttlSeconds,
      },
    );
  }

  async deletePrivateDocument(publicId: string): Promise<void> {
    try {
      await cloudinary.uploader.destroy(publicId, {
        resource_type: 'image',
        type: 'authenticated',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Best-effort private delete failed for "${publicId}": ${message}`,
      );
    }
  }

  private formatOf(mimeType: string): string {
    if (mimeType === 'application/pdf') {
      return 'pdf';
    }
    return mimeType === 'image/png' ? 'png' : 'jpg';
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
