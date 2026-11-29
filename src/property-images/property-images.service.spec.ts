import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import type {} from 'multer';
import { DataSource } from 'typeorm';
import { ErrorCode, RequestUser, Role } from '../common';
import { Property } from '../properties/entities/property.entity';
import { CloudinaryService } from '../storage';
import { PropertyImage } from './entities/property-image.entity';
import {
  MAX_IMAGE_SIZE_BYTES,
  MAX_IMAGES_PER_PROPERTY,
  PropertyImagesService,
} from './property-images.service';

function makeJpegBuffer(size = 16): Buffer {
  const buf = Buffer.alloc(size);
  buf[0] = 0xff;
  buf[1] = 0xd8;
  buf[2] = 0xff;
  buf[3] = 0xe0;
  return buf;
}

function makePngBuffer(): Buffer {
  return Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
}

function makeWebpBuffer(): Buffer {
  const buf = Buffer.alloc(16);
  buf.write('RIFF', 0, 'ascii');
  buf.write('WEBP', 8, 'ascii');
  return buf;
}

function makeFile(
  buffer: Buffer,
  mimetype: string,
  size = buffer.length,
): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname: 'photo.jpg',
    encoding: '7bit',
    mimetype,
    size,
    buffer,
    stream: undefined as unknown as Express.Multer.File['stream'],
    destination: '',
    filename: '',
    path: '',
  };
}

function makeProperty(overrides: Partial<Property> = {}): Property {
  return {
    id: 1,
    agentId: 10,
    ...overrides,
  } as Property;
}

function makeImage(overrides: Partial<PropertyImage> = {}): PropertyImage {
  return {
    id: 100,
    propertyId: 1,
    imageUrl:
      'https://res.cloudinary.com/demo/image/upload/v1/bahayhub/properties/1/uuid.jpg',
    caption: 'Front view',
    isPrimary: true,
    sortOrder: 0,
    ...overrides,
  } as PropertyImage;
}

describe('PropertyImagesService', () => {
  let service: PropertyImagesService;
  let imageCountMock: jest.Mock;
  let imageFindOneMock: jest.Mock;
  let imageDeleteMock: jest.Mock;
  let propertyFindOneByMock: jest.Mock;
  let uploadPropertyImageMock: jest.Mock;
  let deleteCloudinaryImageMock: jest.Mock;
  let transactionMock: jest.Mock;

  const ownerAgent: RequestUser = { id: 10, role: Role.AGENT };
  const otherAgent: RequestUser = { id: 20, role: Role.AGENT };
  const adminUser: RequestUser = { id: 1, role: Role.ADMIN };

  beforeEach(async () => {
    imageCountMock = jest.fn();
    imageFindOneMock = jest.fn();
    imageDeleteMock = jest.fn();
    propertyFindOneByMock = jest.fn();
    uploadPropertyImageMock = jest.fn();
    deleteCloudinaryImageMock = jest.fn().mockResolvedValue(undefined);
    transactionMock = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PropertyImagesService,
        {
          provide: getRepositoryToken(PropertyImage),
          useValue: {
            count: imageCountMock,
            findOne: imageFindOneMock,
            delete: imageDeleteMock,
          },
        },
        {
          provide: getRepositoryToken(Property),
          useValue: {
            findOneBy: propertyFindOneByMock,
          },
        },
        {
          provide: CloudinaryService,
          useValue: {
            uploadPropertyImage: uploadPropertyImageMock,
            deleteImage: deleteCloudinaryImageMock,
          },
        },
        {
          provide: DataSource,
          useValue: {
            transaction: transactionMock,
          },
        },
      ],
    }).compile();

    service = module.get<PropertyImagesService>(PropertyImagesService);
  });

  function setupUploadTransaction(currentCount: number) {
    const txPropertyQb = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(makeProperty()),
    };
    const txImageRepo = {
      count: jest.fn().mockResolvedValue(currentCount),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      create: jest.fn((data: Partial<PropertyImage>) => ({
        id: 101,
        ...data,
      })),
      save: jest.fn((entity: PropertyImage) => Promise.resolve(entity)),
    };
    const txPropertyRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(txPropertyQb),
    };

    transactionMock.mockImplementation(
      (cb: (manager: { getRepository: (e: unknown) => unknown }) => unknown) =>
        cb({
          getRepository: (entity: unknown) =>
            entity === Property ? txPropertyRepo : txImageRepo,
        }),
    );

    return { txImageRepo };
  }

  describe('uploadImage', () => {
    it('uploads first JPEG image and automatically sets isPrimary = true', async () => {
      propertyFindOneByMock.mockResolvedValue(makeProperty());
      imageCountMock.mockResolvedValue(0);
      uploadPropertyImageMock.mockResolvedValue({
        imageUrl:
          'https://res.cloudinary.com/demo/image/upload/bahayhub/properties/1/abc.jpg',
        publicId: 'bahayhub/properties/1/abc',
      });
      const { txImageRepo } = setupUploadTransaction(0);

      const result = await service.uploadImage(
        1,
        makeFile(makeJpegBuffer(), 'image/jpeg'),
        { caption: 'Exterior', sortOrder: 0 },
        ownerAgent,
      );

      expect(uploadPropertyImageMock).toHaveBeenCalledTimes(1);
      expect(txImageRepo.update).toHaveBeenCalledWith(
        { propertyId: 1, isPrimary: true },
        { isPrimary: false },
      );
      expect(result).toEqual({
        id: 101,
        propertyId: 1,
        imageUrl:
          'https://res.cloudinary.com/demo/image/upload/bahayhub/properties/1/abc.jpg',
        caption: 'Exterior',
        isPrimary: true,
        sortOrder: 0,
      });
    });

    it('accepts PNG and WebP magic bytes when MIME matches', async () => {
      propertyFindOneByMock.mockResolvedValue(makeProperty());
      imageCountMock.mockResolvedValue(1);
      uploadPropertyImageMock.mockResolvedValue({
        imageUrl: 'https://res.cloudinary.com/demo/image/upload/x.png',
        publicId: 'bahayhub/properties/1/x',
      });
      setupUploadTransaction(1);

      const pngResult = await service.uploadImage(
        1,
        makeFile(makePngBuffer(), 'image/png'),
        {},
        adminUser,
      );
      expect(pngResult.isPrimary).toBe(false);

      const webpResult = await service.uploadImage(
        1,
        makeFile(makeWebpBuffer(), 'image/webp'),
        { isPrimary: true },
        adminUser,
      );
      expect(webpResult.isPrimary).toBe(true);
    });

    it('rejects missing file with 400 VALIDATION_ERROR', async () => {
      await expect(
        service.uploadImage(1, undefined, {}, ownerAgent),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects file larger than 5 MB with 413 PAYLOAD_TOO_LARGE', async () => {
      const oversized = makeFile(
        makeJpegBuffer(),
        'image/jpeg',
        MAX_IMAGE_SIZE_BYTES + 1,
      );

      await expect(
        service.uploadImage(1, oversized, {}, ownerAgent),
      ).rejects.toThrow(PayloadTooLargeException);
    });

    it('rejects invalid magic bytes or mismatched MIME with 415 UNSUPPORTED_MEDIA_TYPE', async () => {
      const fakeJpg = makeFile(Buffer.from('not-an-image-at-all'), 'image/jpeg');
      await expect(
        service.uploadImage(1, fakeJpg, {}, ownerAgent),
      ).rejects.toThrow(UnsupportedMediaTypeException);

      const pngAsJpeg = makeFile(makePngBuffer(), 'image/jpeg');
      await expect(
        service.uploadImage(1, pngAsJpeg, {}, ownerAgent),
      ).rejects.toThrow(UnsupportedMediaTypeException);
    });

    it('throws 404 when property does not exist', async () => {
      propertyFindOneByMock.mockResolvedValue(null);

      await expect(
        service.uploadImage(
          999,
          makeFile(makeJpegBuffer(), 'image/jpeg'),
          {},
          ownerAgent,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws 403 when non-owner agent uploads image', async () => {
      propertyFindOneByMock.mockResolvedValue(makeProperty({ agentId: 10 }));

      await expect(
        service.uploadImage(
          1,
          makeFile(makeJpegBuffer(), 'image/jpeg'),
          {},
          otherAgent,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws 409 CONFLICT when property already has 15 images', async () => {
      propertyFindOneByMock.mockResolvedValue(makeProperty());
      imageCountMock.mockResolvedValue(MAX_IMAGES_PER_PROPERTY);

      try {
        await service.uploadImage(
          1,
          makeFile(makeJpegBuffer(), 'image/jpeg'),
          {},
          ownerAgent,
        );
        fail('Expected ConflictException');
      } catch (error) {
        expect(error).toBeInstanceOf(ConflictException);
        expect((error as ConflictException).getResponse()).toMatchObject({
          code: ErrorCode.CONFLICT,
        });
      }
    });

    it('cleans up Cloudinary upload if DB transaction fails', async () => {
      propertyFindOneByMock.mockResolvedValue(makeProperty());
      imageCountMock.mockResolvedValue(0);
      uploadPropertyImageMock.mockResolvedValue({
        imageUrl: 'https://res.cloudinary.com/demo/image/upload/x.jpg',
        publicId: 'bahayhub/properties/1/x',
      });
      transactionMock.mockRejectedValue(new Error('DB failure'));

      await expect(
        service.uploadImage(
          1,
          makeFile(makeJpegBuffer(), 'image/jpeg'),
          {},
          ownerAgent,
        ),
      ).rejects.toThrow('DB failure');

      expect(deleteCloudinaryImageMock).toHaveBeenCalledWith(
        'bahayhub/properties/1/x',
      );
    });
  });

  describe('updateImage', () => {
    it('updates caption, sortOrder, and swaps primary image in transaction', async () => {
      propertyFindOneByMock.mockResolvedValue(makeProperty());
      const existing = makeImage({ id: 5, isPrimary: false, sortOrder: 2 });
      const txImageRepo = {
        findOne: jest.fn().mockResolvedValue(existing),
        update: jest.fn().mockResolvedValue({ affected: 1 }),
        save: jest.fn((img: PropertyImage) => Promise.resolve(img)),
      };
      transactionMock.mockImplementation(
        (cb: (manager: { getRepository: () => unknown }) => unknown) =>
          cb({ getRepository: () => txImageRepo }),
      );

      const result = await service.updateImage(
        1,
        5,
        { caption: 'Living Room', isPrimary: true, sortOrder: 0 },
        ownerAgent,
      );

      expect(txImageRepo.update).toHaveBeenCalledWith(
        { propertyId: 1, isPrimary: true },
        { isPrimary: false },
      );
      expect(result).toMatchObject({
        id: 5,
        caption: 'Living Room',
        isPrimary: true,
        sortOrder: 0,
      });
    });

    it('throws 404 when image is not found for property', async () => {
      propertyFindOneByMock.mockResolvedValue(makeProperty());
      const txImageRepo = {
        findOne: jest.fn().mockResolvedValue(null),
      };
      transactionMock.mockImplementation(
        (cb: (manager: { getRepository: () => unknown }) => unknown) =>
          cb({ getRepository: () => txImageRepo }),
      );

      await expect(
        service.updateImage(1, 999, { caption: 'X' }, ownerAgent),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws 403 when non-owner agent updates image', async () => {
      propertyFindOneByMock.mockResolvedValue(makeProperty({ agentId: 10 }));

      await expect(
        service.updateImage(1, 5, { caption: 'X' }, otherAgent),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('removeImage', () => {
    it('deletes DB row and calls best-effort Cloudinary delete', async () => {
      propertyFindOneByMock.mockResolvedValue(makeProperty());
      const img = makeImage({ id: 7 });
      imageFindOneMock.mockResolvedValue(img);
      imageDeleteMock.mockResolvedValue({ affected: 1 });

      await service.removeImage(1, 7, ownerAgent);

      expect(imageDeleteMock).toHaveBeenCalledWith({ id: 7, propertyId: 1 });
      expect(deleteCloudinaryImageMock).toHaveBeenCalledWith(img.imageUrl);
    });

    it('throws 404 when image does not exist', async () => {
      propertyFindOneByMock.mockResolvedValue(makeProperty());
      imageFindOneMock.mockResolvedValue(null);

      await expect(service.removeImage(1, 999, ownerAgent)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws 403 when non-owner agent deletes image', async () => {
      propertyFindOneByMock.mockResolvedValue(makeProperty({ agentId: 10 }));

      await expect(service.removeImage(1, 7, otherAgent)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
