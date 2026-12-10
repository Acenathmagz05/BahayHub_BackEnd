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

interface ApiSuccessBody<T> {
  success: boolean;
  data: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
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

interface FavoriteData {
  userId: number;
  propertyId: number;
  createdAt: string;
}

interface PropertyItem {
  id: number;
  title: string;
  isFavorite: boolean;
  agent: {
    id: number;
    firstName: string;
    lastName: string;
    phone?: string | null;
  };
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

describe('Favorites (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let throttlerStorage: ThrottlerStorageService;

  let adminToken: string;
  let agentToken: string;
  let client1Token: string;
  let client2Token: string;

  let property1Id: number;
  let property2Id: number;
  let softDeletedPropertyId: number;

  const password = 'Password123';
  const adminEmail = 'admin.favorites.e2e@example.com';
  const agentEmail = 'agent.favorites.e2e@example.com';
  const client1Email = 'client1.favorites.e2e@example.com';
  const client2Email = 'client2.favorites.e2e@example.com';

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
      'TRUNCATE TABLE "reservations_logs", "favorites", "property_amenities", "properties", "addresses", "amenities", "property_types", "refresh_tokens", "users" RESTART IDENTITY CASCADE',
    );

    const passwordHash = await bcrypt.hash(password, 12);

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Admin', 'Fav', $1, $2, '09170000031', 'active'
      FROM "roles" r WHERE r.name = 'admin'
      `,
      [adminEmail, passwordHash],
    );

    const agentRows = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Agent', 'Fav', $1, $2, '09170000032', 'active'
      FROM "roles" r WHERE r.name = 'agent'
      RETURNING id
      `,
      [agentEmail, passwordHash],
    )) as Array<{ id: string | number }>;
    const agentId = Number(agentRows[0].id);

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'ClientOne', 'Fav', $1, $2, '09170000033', 'active'
      FROM "roles" r WHERE r.name = 'client'
      `,
      [client1Email, passwordHash],
    );

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'ClientTwo', 'Fav', $1, $2, '09170000034', 'active'
      FROM "roles" r WHERE r.name = 'client'
      `,
      [client2Email, passwordHash],
    );

    const typeRows = (await dataSource.query(
      `INSERT INTO "property_types" ("name") VALUES ('House and Lot') RETURNING id`,
    )) as Array<{ id: string | number }>;
    const houseTypeId = Number(typeRows[0].id);

    const addr1Rows = (await dataSource.query(
      `INSERT INTO "addresses" ("street", "barangay", "city", "province") VALUES ('101 Libertad St', 'Libertad', 'Butuan City', 'Agusan del Norte') RETURNING id`,
    )) as Array<{ id: string | number }>;
    const addr2Rows = (await dataSource.query(
      `INSERT INTO "addresses" ("street", "barangay", "city", "province") VALUES ('202 Ampayon St', 'Ampayon', 'Butuan City', 'Agusan del Norte') RETURNING id`,
    )) as Array<{ id: string | number }>;
    const addr3Rows = (await dataSource.query(
      `INSERT INTO "addresses" ("street", "barangay", "city", "province") VALUES ('303 Deleted St', 'Doongan', 'Butuan City', 'Agusan del Norte') RETURNING id`,
    )) as Array<{ id: string | number }>;

    const prop1Rows = (await dataSource.query(
      `INSERT INTO "properties" ("agent_id", "type_id", "address_id", "title", "description", "price", "listing_type", "status", "bedrooms", "bathrooms")
       VALUES ($1, $2, $3, 'Libertad Family Home', 'Near schools and market', 3200000, 'sale', 'available', 3, 2)
       RETURNING id`,
      [agentId, houseTypeId, Number(addr1Rows[0].id)],
    )) as Array<{ id: string | number }>;
    property1Id = Number(prop1Rows[0].id);

    const prop2Rows = (await dataSource.query(
      `INSERT INTO "properties" ("agent_id", "type_id", "address_id", "title", "description", "price", "listing_type", "status", "bedrooms", "bathrooms")
       VALUES ($1, $2, $3, 'Ampayon Modern House', 'Quiet neighborhood', 4100000, 'sale', 'available', 4, 3)
       RETURNING id`,
      [agentId, houseTypeId, Number(addr2Rows[0].id)],
    )) as Array<{ id: string | number }>;
    property2Id = Number(prop2Rows[0].id);

    const prop3Rows = (await dataSource.query(
      `INSERT INTO "properties" ("agent_id", "type_id", "address_id", "title", "description", "price", "listing_type", "status", "bedrooms", "bathrooms", "deleted_at")
       VALUES ($1, $2, $3, 'Soft Deleted House', 'Should not be visible', 2500000, 'sale', 'available', 2, 1, now())
       RETURNING id`,
      [agentId, houseTypeId, Number(addr3Rows[0].id)],
    )) as Array<{ id: string | number }>;
    softDeletedPropertyId = Number(prop3Rows[0].id);

    const loginUser = async (email: string): Promise<string> => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password })
        .expect(200);
      return (res.body as ApiSuccessBody<LoginData>).data.accessToken;
    };

    adminToken = await loginUser(adminEmail);
    agentToken = await loginUser(agentEmail);
    client1Token = await loginUser(client1Email);
    client2Token = await loginUser(client2Email);
  }, 30_000);

  afterAll(async () => {
    await app.close();
  });

  describe('Role & Auth guards', () => {
    it('returns 401 for unauthenticated requests', async () => {
      await request(app.getHttpServer()).get('/api/favorites').expect(401);
      await request(app.getHttpServer())
        .post('/api/favorites')
        .send({ propertyId: property1Id })
        .expect(401);
      await request(app.getHttpServer())
        .delete(`/api/favorites/${property1Id}`)
        .expect(401);
    });

    it('returns 403 for agent and admin on client-only favorites endpoints', async () => {
      for (const token of [agentToken, adminToken]) {
        const listRes = await request(app.getHttpServer())
          .get('/api/favorites')
          .set('Authorization', `Bearer ${token}`)
          .expect(403);
        expect((listRes.body as ApiErrorBody).error.code).toBe(
          ErrorCode.FORBIDDEN,
        );

        const addRes = await request(app.getHttpServer())
          .post('/api/favorites')
          .set('Authorization', `Bearer ${token}`)
          .send({ propertyId: property1Id })
          .expect(403);
        expect((addRes.body as ApiErrorBody).error.code).toBe(
          ErrorCode.FORBIDDEN,
        );

        const delRes = await request(app.getHttpServer())
          .delete(`/api/favorites/${property1Id}`)
          .set('Authorization', `Bearer ${token}`)
          .expect(403);
        expect((delRes.body as ApiErrorBody).error.code).toBe(
          ErrorCode.FORBIDDEN,
        );
      }
    });
  });

  describe('POST /api/favorites', () => {
    it('adds a property to favorites and is idempotent on re-add', async () => {
      const firstRes = await request(app.getHttpServer())
        .post('/api/favorites')
        .set('Authorization', `Bearer ${client1Token}`)
        .send({ propertyId: property1Id })
        .expect(201);

      const firstBody = firstRes.body as ApiSuccessBody<FavoriteData>;
      expect(firstBody.success).toBe(true);
      expect(firstBody.data.propertyId).toBe(property1Id);
      expect(firstBody.data.createdAt).toBeDefined();

      const secondRes = await request(app.getHttpServer())
        .post('/api/favorites')
        .set('Authorization', `Bearer ${client1Token}`)
        .send({ propertyId: property1Id })
        .expect(201);

      const secondBody = secondRes.body as ApiSuccessBody<FavoriteData>;
      expect(secondBody.success).toBe(true);
      expect(secondBody.data.propertyId).toBe(property1Id);
    });

    it('returns 404 NOT_FOUND for missing or soft-deleted property', async () => {
      const missingRes = await request(app.getHttpServer())
        .post('/api/favorites')
        .set('Authorization', `Bearer ${client1Token}`)
        .send({ propertyId: 999999 })
        .expect(404);
      expect((missingRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.NOT_FOUND,
      );

      const deletedRes = await request(app.getHttpServer())
        .post('/api/favorites')
        .set('Authorization', `Bearer ${client1Token}`)
        .send({ propertyId: softDeletedPropertyId })
        .expect(404);
      expect((deletedRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.NOT_FOUND,
      );
    });

    it('returns 400 VALIDATION_ERROR for invalid propertyId', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/favorites')
        .set('Authorization', `Bearer ${client1Token}`)
        .send({ propertyId: 0 })
        .expect(400);
      expect((res.body as ApiErrorBody).error.code).toBe(
        ErrorCode.VALIDATION_ERROR,
      );
    });
  });

  describe('GET /api/favorites & isFavorite wiring on /api/properties', () => {
    it('lists client favorites ordered by createdAt DESC, excludes soft-deleted, and reflects isFavorite on properties endpoints', async () => {
      await request(app.getHttpServer())
        .post('/api/favorites')
        .set('Authorization', `Bearer ${client1Token}`)
        .send({ propertyId: property2Id })
        .expect(201);

      const favListRes = await request(app.getHttpServer())
        .get('/api/favorites?page=1&limit=12')
        .set('Authorization', `Bearer ${client1Token}`)
        .expect(200);

      const favListBody = favListRes.body as ApiSuccessBody<PropertyItem[]>;
      expect(favListBody.meta).toEqual({
        page: 1,
        limit: 12,
        total: 2,
        totalPages: 1,
      });
      expect(favListBody.data).toHaveLength(2);
      expect(favListBody.data[0].id).toBe(property2Id);
      expect(favListBody.data[1].id).toBe(property1Id);
      expect(favListBody.data.every((p) => p.isFavorite === true)).toBe(true);

      // Guest on GET /api/properties sees isFavorite: false and no phone
      const guestListRes = await request(app.getHttpServer())
        .get('/api/properties')
        .expect(200);
      const guestListBody = guestListRes.body as ApiSuccessBody<PropertyItem[]>;
      expect(guestListBody.data.every((p) => p.isFavorite === false)).toBe(
        true,
      );
      expect(
        guestListBody.data.every((p) => !('phone' in p.agent)),
      ).toBe(true);

      // Guest on GET /api/properties/:id sees isFavorite: false
      const guestDetailRes = await request(app.getHttpServer())
        .get(`/api/properties/${property1Id}`)
        .expect(200);
      const guestDetailBody = guestDetailRes.body as ApiSuccessBody<PropertyItem>;
      expect(guestDetailBody.data.isFavorite).toBe(false);
      expect('phone' in guestDetailBody.data.agent).toBe(false);

      // Client1 on GET /api/properties sees isFavorite: true for property1 & property2
      const client1ListRes = await request(app.getHttpServer())
        .get('/api/properties')
        .set('Authorization', `Bearer ${client1Token}`)
        .expect(200);
      const client1ListBody =
        client1ListRes.body as ApiSuccessBody<PropertyItem[]>;
      const c1Prop1 = client1ListBody.data.find((p) => p.id === property1Id);
      const c1Prop2 = client1ListBody.data.find((p) => p.id === property2Id);
      expect(c1Prop1?.isFavorite).toBe(true);
      expect(c1Prop2?.isFavorite).toBe(true);
      expect(c1Prop1?.agent.phone).toBe('09170000032');

      // Client2 on GET /api/properties & GET /api/properties/:id sees isFavorite: false
      const client2DetailRes = await request(app.getHttpServer())
        .get(`/api/properties/${property1Id}`)
        .set('Authorization', `Bearer ${client2Token}`)
        .expect(200);
      expect(
        (client2DetailRes.body as ApiSuccessBody<PropertyItem>).data.isFavorite,
      ).toBe(false);
    });
  });

  describe('DELETE /api/favorites/:propertyId', () => {
    it('removes favorite and updates isFavorite on GET /api/properties/:id, then returns 404 if deleted again', async () => {
      await request(app.getHttpServer())
        .delete(`/api/favorites/${property1Id}`)
        .set('Authorization', `Bearer ${client1Token}`)
        .expect(204);

      const detailRes = await request(app.getHttpServer())
        .get(`/api/properties/${property1Id}`)
        .set('Authorization', `Bearer ${client1Token}`)
        .expect(200);
      expect(
        (detailRes.body as ApiSuccessBody<PropertyItem>).data.isFavorite,
      ).toBe(false);

      const secondDeleteRes = await request(app.getHttpServer())
        .delete(`/api/favorites/${property1Id}`)
        .set('Authorization', `Bearer ${client1Token}`)
        .expect(404);
      expect((secondDeleteRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.NOT_FOUND,
      );
    });
  });
});
