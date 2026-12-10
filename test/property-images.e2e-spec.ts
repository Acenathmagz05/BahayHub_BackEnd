import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import * as bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { ErrorCode } from '../src/common';
import { CloudinaryService } from '../src/storage';

interface ApiSuccessBody<T> {
  success: boolean;
  data: T;
}

interface ApiErrorBody {
  success: boolean;
  error: {
    statusCode: number;
    code: string;
    message: string;
    details: Array<{ field: string; message: string }>;
  };
}

interface PropertyImageItem {
  id: number;
  propertyId: number;
  imageUrl: string;
  caption: string | null;
  isPrimary: boolean;
  sortOrder: number;
}

interface PropertyItem {
  id: number;
  images: PropertyImageItem[];
}

function configureTestDatabaseEnv(): string {
  dotenv.config({ quiet: true });

  const testDbUrl = process.env.DATABASE_URL_TEST;
  if (!testDbUrl) {
    throw new Error('DATABASE_URL_TEST must be defined for e2e tests');
  }

  let dbName = '';
  try {
    dbName = new URL(testDbUrl).pathname.replace(/^\//, '');
  } catch {
    throw new Error(`Invalid test database URL: ${testDbUrl}`);
  }

  if (!/_test$/i.test(dbName)) {
    throw new Error(
      `Refusing to run e2e tests: database name "${dbName}" must end with "_test"`,
    );
  }

  process.env.NODE_ENV = 'test';
  process.env.PORT ??= '3000';
  process.env.TRUST_PROXY_HOPS ??= '0';
  process.env.DATABASE_URL = testDbUrl;
  process.env.JWT_ACCESS_SECRET ??=
    'test-access-secret-must-be-at-least-32-chars';
  process.env.JWT_REFRESH_SECRET ??=
    'test-refresh-secret-must-be-at-least-32-chars';
  process.env.COOKIE_SAME_SITE = 'lax';
  process.env.CORS_ORIGIN ??= 'http://localhost:5173';
  process.env.CLOUDINARY_CLOUD_NAME ??= 'test-cloud';
  process.env.CLOUDINARY_API_KEY ??= 'test-api-key';
  process.env.CLOUDINARY_API_SECRET ??= 'test-api-secret';

  return testDbUrl;
}

function makeJpegBuffer(): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
}

function makePngBuffer(): Buffer {
  return Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
}

describe('PropertyImages (e2e)', () => {
  jest.setTimeout(30000);

  let app: INestApplication<App>;
  let dataSource: DataSource;
  let throttlerStorage: ThrottlerStorageService;

  let uploadCounter = 0;
  const mockCloudinaryService = {
    uploadPropertyImage: jest.fn((_buffer: Buffer, propertyId: number) => {
      uploadCounter += 1;
      const publicId = `bahayhub/properties/${propertyId}/mock-${uploadCounter}`;
      return Promise.resolve({
        imageUrl: `https://res.cloudinary.com/test-cloud/image/upload/v1/${publicId}.jpg`,
        publicId,
      });
    }),
    deleteImage: jest.fn(() => Promise.resolve()),
    extractPublicId: jest.fn(() => null),
  };

  let adminToken: string;
  let agent1Token: string;
  let agent2Token: string;
  let clientToken: string;
  let propertyId: number;

  const password = 'Password123';
  const adminEmail = 'admin.images.e2e@example.com';
  const agent1Email = 'agent1.images.e2e@example.com';
  const agent2Email = 'agent2.images.e2e@example.com';
  const clientEmail = 'client.images.e2e@example.com';

  beforeAll(async () => {
    const testDbUrl = configureTestDatabaseEnv();

    const migrationDs = new DataSource({
      type: 'postgres',
      url: testDbUrl,
      synchronize: false,
      migrations: ['src/database/migrations/*.ts'],
    });
    await migrationDs.initialize();
    await migrationDs.runMigrations();
    await migrationDs.destroy();

    const { AppModule } = await import('./../src/app.module');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(CloudinaryService)
      .useValue(mockCloudinaryService)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    await app.init();

    dataSource = app.get(DataSource);
    throttlerStorage = app.get<ThrottlerStorageService>(ThrottlerStorage);
    throttlerStorage.storage.clear();
    (
      throttlerStorage as unknown as {
        hitExpirations?: Map<unknown, unknown>;
      }
    ).hitExpirations?.clear();

    await dataSource.query(`
      INSERT INTO "roles" ("name", "description")
      VALUES
        ('admin', 'Administrator'),
        ('agent', 'Real estate agent'),
        ('client', 'Client user')
      ON CONFLICT ("name") DO NOTHING
    `);

    await dataSource.query(
      'TRUNCATE TABLE "property_images", "reservations_logs", "favorites", "property_amenities", "properties", "addresses", "amenities", "property_types", "refresh_tokens", "users" RESTART IDENTITY CASCADE',
    );

    const passwordHash = await bcrypt.hash(password, 12);

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Admin', 'Img', $1, $2, '09170000031', 'active'
      FROM "roles" r WHERE r.name = 'admin'
      `,
      [adminEmail, passwordHash],
    );

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Agent', 'One', $1, $2, '09170000032', 'active'
      FROM "roles" r WHERE r.name = 'agent'
      `,
      [agent1Email, passwordHash],
    );

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Agent', 'Two', $1, $2, '09170000033', 'active'
      FROM "roles" r WHERE r.name = 'agent'
      `,
      [agent2Email, passwordHash],
    );

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Client', 'Img', $1, $2, '09170000034', 'active'
      FROM "roles" r WHERE r.name = 'client'
      `,
      [clientEmail, passwordHash],
    );

    const insertedType = (await dataSource.query(
      `INSERT INTO "property_types" ("name") VALUES ('House and Lot') RETURNING id`,
    )) as Array<{ id: string }>;
    const houseTypeId = Number(insertedType[0].id);

    const login = async (email: string): Promise<string> => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password })
        .expect(200);
      return (res.body as ApiSuccessBody<{ accessToken: string }>).data
        .accessToken;
    };

    adminToken = await login(adminEmail);
    agent1Token = await login(agent1Email);
    agent2Token = await login(agent2Email);
    clientToken = await login(clientEmail);

    const createdProp = await request(app.getHttpServer())
      .post('/api/properties')
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({
        typeId: houseTypeId,
        title: 'Libertad Home for Image Tests',
        description: 'Spacious family house with carport and garden.',
        price: 3800000,
        listingType: 'sale',
        bedrooms: 3,
        bathrooms: 2,
        address: {
          street: '456 J.C. Aquino Ave',
          barangay: 'Libertad',
          city: 'Butuan City',
          province: 'Agusan del Norte',
        },
      })
      .expect(201);

    propertyId = (createdProp.body as ApiSuccessBody<{ id: number }>).data.id;

    // Agent listings start in admin review; publish so public reads work.
    await request(app.getHttpServer())
      .patch(`/api/properties/${propertyId}/moderation`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'published' })
      .expect(200);
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await dataSource.destroy();
    }
    if (app) {
      await app.close();
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects non-owner agent (403) and client (403) on upload', async () => {
    const otherRes = await request(app.getHttpServer())
      .post(`/api/properties/${propertyId}/images`)
      .set('Authorization', `Bearer ${agent2Token}`)
      .attach('file', makeJpegBuffer(), {
        filename: 'front.jpg',
        contentType: 'image/jpeg',
      })
      .expect(403);

    expect((otherRes.body as ApiErrorBody).error.code).toBe(ErrorCode.FORBIDDEN);

    const clientRes = await request(app.getHttpServer())
      .post(`/api/properties/${propertyId}/images`)
      .set('Authorization', `Bearer ${clientToken}`)
      .attach('file', makeJpegBuffer(), {
        filename: 'front.jpg',
        contentType: 'image/jpeg',
      })
      .expect(403);

    expect((clientRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.FORBIDDEN,
    );
  });

  it('rejects invalid magic bytes (415 UNSUPPORTED_MEDIA_TYPE)', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/properties/${propertyId}/images`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .attach('file', Buffer.from('not-a-real-jpeg'), {
        filename: 'spoof.jpg',
        contentType: 'image/jpeg',
      })
      .expect(415);

    expect((res.body as ApiErrorBody).error.code).toBe(
      ErrorCode.UNSUPPORTED_MEDIA_TYPE,
    );
    expect(mockCloudinaryService.uploadPropertyImage).not.toHaveBeenCalled();
  });

  it('rejects files larger than 5 MB (413 PAYLOAD_TOO_LARGE)', async () => {
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 10);
    oversized[0] = 0xff;
    oversized[1] = 0xd8;
    oversized[2] = 0xff;

    const res = await request(app.getHttpServer())
      .post(`/api/properties/${propertyId}/images`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .attach('file', oversized, {
        filename: 'huge.jpg',
        contentType: 'image/jpeg',
      })
      .expect(413);

    expect((res.body as ApiErrorBody).error.code).toBe(
      ErrorCode.PAYLOAD_TOO_LARGE,
    );
    expect(mockCloudinaryService.uploadPropertyImage).not.toHaveBeenCalled();
  });

  it('uploads images, swaps primary atomically, and exposes ordered images in GET /api/properties/:id', async () => {
    const firstUpload = await request(app.getHttpServer())
      .post(`/api/properties/${propertyId}/images`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .field('caption', 'Front facade')
      .field('sortOrder', '1')
      .attach('file', makeJpegBuffer(), {
        filename: 'front.jpg',
        contentType: 'image/jpeg',
      })
      .expect(201);

    const firstImg = (firstUpload.body as ApiSuccessBody<PropertyImageItem>)
      .data;
    expect(firstImg.isPrimary).toBe(true);
    expect(firstImg.caption).toBe('Front facade');
    expect(firstImg.sortOrder).toBe(1);

    const secondUpload = await request(app.getHttpServer())
      .post(`/api/properties/${propertyId}/images`)
      .set('Authorization', `Bearer ${adminToken}`)
      .field('caption', 'Living room')
      .field('isPrimary', 'false')
      .field('sortOrder', '0')
      .attach('file', makePngBuffer(), {
        filename: 'living.png',
        contentType: 'image/png',
      })
      .expect(201);

    const secondImg = (secondUpload.body as ApiSuccessBody<PropertyImageItem>)
      .data;
    expect(secondImg.isPrimary).toBe(false);

    // Swap primary to secondImg via PATCH
    const patchRes = await request(app.getHttpServer())
      .patch(`/api/properties/${propertyId}/images/${secondImg.id}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ isPrimary: true, caption: 'Main living room' })
      .expect(200);

    expect((patchRes.body as ApiSuccessBody<PropertyImageItem>).data).toMatchObject(
      {
        id: secondImg.id,
        isPrimary: true,
        caption: 'Main living room',
      },
    );

    // Verify GET /api/properties/:id includes images ordered by isPrimary DESC, sortOrder ASC, id ASC
    const detailRes = await request(app.getHttpServer())
      .get(`/api/properties/${propertyId}`)
      .expect(200);

    const images = (detailRes.body as ApiSuccessBody<PropertyItem>).data.images;
    expect(images).toHaveLength(2);
    expect(images[0].id).toBe(secondImg.id);
    expect(images[0].isPrimary).toBe(true);
    expect(images[1].id).toBe(firstImg.id);
    expect(images[1].isPrimary).toBe(false);
  });

  it('enforces 15-photo cap per property (409 CONFLICT) and allows delete (204)', async () => {
    const existingRows = (await dataSource.query(
      'SELECT id FROM "property_images" WHERE "property_id" = $1',
      [propertyId],
    )) as Array<{ id: string }>;

    const remainingToCap = 15 - existingRows.length;
    for (let i = 0; i < remainingToCap; i += 1) {
      await request(app.getHttpServer())
        .post(`/api/properties/${propertyId}/images`)
        .set('Authorization', `Bearer ${agent1Token}`)
        .field('sortOrder', String(i + 2))
        .attach('file', makeJpegBuffer(), {
          filename: `img-${i}.jpg`,
          contentType: 'image/jpeg',
        })
        .expect(201);
    }

    // 16th upload must fail with 409 CONFLICT
    const capRes = await request(app.getHttpServer())
      .post(`/api/properties/${propertyId}/images`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .attach('file', makeJpegBuffer(), {
        filename: 'over-cap.jpg',
        contentType: 'image/jpeg',
      })
      .expect(409);

    expect((capRes.body as ApiErrorBody).error.code).toBe(ErrorCode.CONFLICT);

    // Non-owner agent cannot delete
    const firstId = Number(existingRows[0].id);
    await request(app.getHttpServer())
      .delete(`/api/properties/${propertyId}/images/${firstId}`)
      .set('Authorization', `Bearer ${agent2Token}`)
      .expect(403);

    // Owner agent can delete (204) and triggers Cloudinary delete
    await request(app.getHttpServer())
      .delete(`/api/properties/${propertyId}/images/${firstId}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .expect(204);

    expect(mockCloudinaryService.deleteImage).toHaveBeenCalledTimes(1);
  });
});
