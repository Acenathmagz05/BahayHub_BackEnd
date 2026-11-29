import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import * as bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { APPOINTMENT_STATUS_IDS } from '../src/appointment-statuses';
import { ErrorCode } from '../src/common';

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
    path: string;
    timestamp: string;
  };
}

interface PropertyTypeItem {
  id: number;
  name: string;
}

interface AmenityItem {
  id: number;
  name: string;
  icon: string | null;
}

interface AppointmentStatusItem {
  id: number;
  name: string;
  label: string;
  description: string | null;
  isFinal: boolean;
  sortOrder: number;
}

interface LoginData {
  accessToken: string;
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

describe('Catalogs (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let throttlerStorage: ThrottlerStorageService;

  let agentId: number;
  let adminToken: string;
  let agentToken: string;
  let clientToken: string;

  const password = 'Password123';
  const adminEmail = 'admin.catalogs.e2e@example.com';
  const agentEmail = 'agent.catalogs.e2e@example.com';
  const clientEmail = 'client.catalogs.e2e@example.com';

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
    }).compile();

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
      'TRUNCATE TABLE "property_amenities", "properties", "addresses", "amenities", "property_types", "refresh_tokens", "users" RESTART IDENTITY CASCADE',
    );

    const passwordHash = await bcrypt.hash(password, 12);

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Admin', 'Catalog', $1, $2, '09170000011', 'active'
      FROM "roles" r WHERE r.name = 'admin'
      `,
      [adminEmail, passwordHash],
    );

    const insertedAgent = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Agent', 'Catalog', $1, $2, '09170000012', 'active'
      FROM "roles" r WHERE r.name = 'agent'
      RETURNING id
      `,
      [agentEmail, passwordHash],
    )) as Array<{ id: string }>;
    agentId = Number(insertedAgent[0].id);

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Client', 'Catalog', $1, $2, '09170000013', 'active'
      FROM "roles" r WHERE r.name = 'client'
      `,
      [clientEmail, passwordHash],
    );

    const adminLoginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: adminEmail, password })
      .expect(200);
    adminToken = (adminLoginRes.body as ApiSuccessBody<LoginData>).data
      .accessToken;

    const agentLoginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: agentEmail, password })
      .expect(200);
    agentToken = (agentLoginRes.body as ApiSuccessBody<LoginData>).data
      .accessToken;

    const clientLoginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: clientEmail, password })
      .expect(200);
    clientToken = (clientLoginRes.body as ApiSuccessBody<LoginData>).data
      .accessToken;
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await dataSource.query(
        'TRUNCATE TABLE "property_amenities", "properties", "addresses", "amenities", "property_types", "refresh_tokens", "users" RESTART IDENTITY CASCADE',
      );
    }
    await app?.close();
  });

  describe('Property Types', () => {
    let createdTypeId: number;
    let secondTypeId: number;

    it('should forbid non-admin users from creating, updating, or deleting property types', async () => {
      await request(app.getHttpServer())
        .post('/api/property-types')
        .send({ name: 'Unauthorized Type' })
        .expect(401);

      const clientRes = await request(app.getHttpServer())
        .post('/api/property-types')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({ name: 'Client Forbidden Type' })
        .expect(403);
      expect((clientRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.FORBIDDEN,
      );

      const agentRes = await request(app.getHttpServer())
        .post('/api/property-types')
        .set('Authorization', `Bearer ${agentToken}`)
        .send({ name: 'Agent Forbidden Type' })
        .expect(403);
      expect((agentRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.FORBIDDEN,
      );
    });

    it('should allow admin to create, list publicly, update, and reject duplicates', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/api/property-types')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'House and Lot' })
        .expect(201);

      const created = (createRes.body as ApiSuccessBody<PropertyTypeItem>).data;
      expect(typeof created.id).toBe('number');
      expect(created.name).toBe('House and Lot');
      createdTypeId = created.id;

      const createSecondRes = await request(app.getHttpServer())
        .post('/api/property-types')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Condominium' })
        .expect(201);
      secondTypeId = (createSecondRes.body as ApiSuccessBody<PropertyTypeItem>)
        .data.id;

      const dupCreateRes = await request(app.getHttpServer())
        .post('/api/property-types')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'House and Lot' })
        .expect(409);
      expect((dupCreateRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.CONFLICT,
      );

      const listRes = await request(app.getHttpServer())
        .get('/api/property-types')
        .expect(200);
      const list = (listRes.body as ApiSuccessBody<PropertyTypeItem[]>).data;
      expect(list.map((item) => item.id)).toEqual([createdTypeId, secondTypeId]);

      const patchRes = await request(app.getHttpServer())
        .patch(`/api/property-types/${secondTypeId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Townhouse' })
        .expect(200);
      expect((patchRes.body as ApiSuccessBody<PropertyTypeItem>).data.name).toBe(
        'Townhouse',
      );

      const dupPatchRes = await request(app.getHttpServer())
        .patch(`/api/property-types/${secondTypeId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'House and Lot' })
        .expect(409);
      expect((dupPatchRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.CONFLICT,
      );
    });

    it('should block deleting a property type in use and allow deleting an unused one', async () => {
      const insertedAddress = (await dataSource.query(
        `
        INSERT INTO "addresses" ("street", "barangay")
        VALUES ('123 J.C. Aquino Ave', 'Libertad')
        RETURNING id
        `,
      )) as Array<{ id: string }>;
      const addressId = Number(insertedAddress[0].id);

      await dataSource.query(
        `
        INSERT INTO "properties" ("agent_id", "type_id", "address_id", "title", "description", "price", "listing_type")
        VALUES ($1, $2, $3, 'Sample Butuan House', 'Clean title property in Libertad', 2500000, 'sale')
        `,
        [agentId, createdTypeId, addressId],
      );

      const inUseRes = await request(app.getHttpServer())
        .delete(`/api/property-types/${createdTypeId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(409);
      expect((inUseRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.CONFLICT,
      );

      await request(app.getHttpServer())
        .delete(`/api/property-types/${secondTypeId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(204);
    });
  });

  describe('Amenities', () => {
    let createdAmenityId: number;
    let secondAmenityId: number;

    it('should forbid non-admin users from mutating amenities', async () => {
      await request(app.getHttpServer())
        .post('/api/amenities')
        .send({ name: 'Parking' })
        .expect(401);

      const clientRes = await request(app.getHttpServer())
        .post('/api/amenities')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({ name: 'Parking' })
        .expect(403);
      expect((clientRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.FORBIDDEN,
      );

      const agentRes = await request(app.getHttpServer())
        .patch('/api/amenities/1')
        .set('Authorization', `Bearer ${agentToken}`)
        .send({ name: 'Parking' })
        .expect(403);
      expect((agentRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.FORBIDDEN,
      );
    });

    it('should allow admin to create, list publicly, update, and reject duplicates', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/api/amenities')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Parking', icon: 'car' })
        .expect(201);

      const created = (createRes.body as ApiSuccessBody<AmenityItem>).data;
      expect(typeof created.id).toBe('number');
      expect(created).toEqual({ id: created.id, name: 'Parking', icon: 'car' });
      createdAmenityId = created.id;

      const createSecondRes = await request(app.getHttpServer())
        .post('/api/amenities')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Garden' })
        .expect(201);
      const second = (createSecondRes.body as ApiSuccessBody<AmenityItem>).data;
      expect(second.icon).toBeNull();
      secondAmenityId = second.id;

      const dupCreateRes = await request(app.getHttpServer())
        .post('/api/amenities')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Parking' })
        .expect(409);
      expect((dupCreateRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.CONFLICT,
      );

      const listRes = await request(app.getHttpServer())
        .get('/api/amenities')
        .expect(200);
      const list = (listRes.body as ApiSuccessBody<AmenityItem[]>).data;
      expect(list.map((item) => item.id)).toEqual([
        createdAmenityId,
        secondAmenityId,
      ]);

      const patchRes = await request(app.getHttpServer())
        .patch(`/api/amenities/${secondAmenityId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Landscaped Garden', icon: 'trees' })
        .expect(200);
      expect((patchRes.body as ApiSuccessBody<AmenityItem>).data).toEqual({
        id: secondAmenityId,
        name: 'Landscaped Garden',
        icon: 'trees',
      });

      const dupPatchRes = await request(app.getHttpServer())
        .patch(`/api/amenities/${secondAmenityId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Parking' })
        .expect(409);
      expect((dupPatchRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.CONFLICT,
      );
    });

    it('should block deleting an amenity in use and allow deleting an unused one', async () => {
      const properties = (await dataSource.query(
        'SELECT id FROM "properties" ORDER BY id ASC LIMIT 1',
      )) as Array<{ id: string }>;
      const propertyId = Number(properties[0].id);

      await dataSource.query(
        'INSERT INTO "property_amenities" ("property_id", "amenity_id") VALUES ($1, $2)',
        [propertyId, createdAmenityId],
      );

      const inUseRes = await request(app.getHttpServer())
        .delete(`/api/amenities/${createdAmenityId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(409);
      expect((inUseRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.CONFLICT,
      );

      await request(app.getHttpServer())
        .delete(`/api/amenities/${secondAmenityId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(204);
    });
  });

  describe('Appointment Statuses', () => {
    it('should list seeded appointment statuses publicly ordered by sortOrder ASC', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/appointment-statuses')
        .expect(200);

      const statuses = (res.body as ApiSuccessBody<AppointmentStatusItem[]>)
        .data;
      expect(statuses).toHaveLength(4);
      expect(statuses.map((s) => ({ id: s.id, name: s.name }))).toEqual([
        { id: APPOINTMENT_STATUS_IDS.pending, name: 'pending' },
        { id: APPOINTMENT_STATUS_IDS.confirmed, name: 'confirmed' },
        { id: APPOINTMENT_STATUS_IDS.cancelled, name: 'cancelled' },
        { id: APPOINTMENT_STATUS_IDS.completed, name: 'completed' },
      ]);
      expect(statuses.map((s) => s.sortOrder)).toEqual([1, 2, 3, 4]);
    });
  });

  describe('Meta', () => {
    it('should return all 86 official Butuan City barangays publicly', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/meta/barangays')
        .expect(200);

      const barangays = (res.body as ApiSuccessBody<string[]>).data;
      expect(barangays).toHaveLength(86);
      expect(barangays[0]).toBe('Agao Pob.');
      expect(barangays).toContain('Libertad');
      expect(barangays).toContain('Agusan Pequeño');
      expect(barangays[85]).toBe('Villa Kananga');
    });
  });
});
