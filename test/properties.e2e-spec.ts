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

interface PropertyItem {
  id: number;
  agentId: number;
  typeId: number;
  addressId: number;
  title: string;
  description: string;
  price: number;
  reservationFee: number | null;
  listingType: string;
  status: string;
  isNewDevelopment: boolean;
  bedrooms: number;
  bathrooms: number;
  floorAreaSqm: number | null;
  lotAreaSqm: number | null;
  isFavorite: boolean;
  agent: {
    id: number;
    firstName: string;
    lastName: string;
    phone?: string | null;
  };
  type: {
    id: number;
    name: string;
  };
  address: {
    id: number;
    street: string;
    barangay: string | null;
    city: string;
    province: string;
    postalCode: string;
    country: string;
  };
  amenities: Array<{
    id: number;
    name: string;
    icon: string | null;
  }>;
  canPayOnline?: unknown;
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

describe('Properties (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let throttlerStorage: ThrottlerStorageService;

  let adminToken: string;
  let agent1Token: string;
  let agent2Token: string;
  let clientToken: string;

  let agent1Id: number;
  let agent2Id: number;
  let clientId: number;
  let houseTypeId: number;
  let condoTypeId: number;
  let parkingAmenityId: number;
  let poolAmenityId: number;

  const password = 'Password123';
  const adminEmail = 'admin.properties.e2e@example.com';
  const agent1Email = 'agent1.properties.e2e@example.com';
  const agent2Email = 'agent2.properties.e2e@example.com';
  const clientEmail = 'client.properties.e2e@example.com';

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
      SELECT r.id, 'Admin', 'Prop', $1, $2, '09170000021', 'active'
      FROM "roles" r WHERE r.name = 'admin'
      `,
      [adminEmail, passwordHash],
    );

    const insertedAgent1 = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Agent', 'One', $1, $2, '09170000022', 'active'
      FROM "roles" r WHERE r.name = 'agent'
      RETURNING id
      `,
      [agent1Email, passwordHash],
    )) as Array<{ id: string }>;
    agent1Id = Number(insertedAgent1[0].id);

    const insertedAgent2 = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Agent', 'Two', $1, $2, '09170000023', 'active'
      FROM "roles" r WHERE r.name = 'agent'
      RETURNING id
      `,
      [agent2Email, passwordHash],
    )) as Array<{ id: string }>;
    agent2Id = Number(insertedAgent2[0].id);

    const insertedClient = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Client', 'Prop', $1, $2, '09170000024', 'active'
      FROM "roles" r WHERE r.name = 'client'
      RETURNING id
      `,
      [clientEmail, passwordHash],
    )) as Array<{ id: string }>;
    clientId = Number(insertedClient[0].id);

    const typeRows = (await dataSource.query(`
      INSERT INTO "property_types" ("name")
      VALUES ('House and Lot'), ('Condominium')
      RETURNING id, name
    `)) as Array<{ id: string; name: string }>;
    houseTypeId = Number(typeRows[0].id);
    condoTypeId = Number(typeRows[1].id);

    const amenityRows = (await dataSource.query(`
      INSERT INTO "amenities" ("name", "icon")
      VALUES ('Parking', 'car'), ('Swimming Pool', 'waves')
      RETURNING id, name
    `)) as Array<{ id: string; name: string }>;
    parkingAmenityId = Number(amenityRows[0].id);
    poolAmenityId = Number(amenityRows[1].id);

    const login = async (email: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password })
        .expect(200);
      return (res.body as ApiSuccessBody<LoginData>).data.accessToken;
    };

    adminToken = await login(adminEmail);
    agent1Token = await login(agent1Email);
    agent2Token = await login(agent2Email);
    clientToken = await login(clientEmail);
  }, 30000);

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await dataSource.query(
        'TRUNCATE TABLE "reservations_logs", "favorites", "property_amenities", "properties", "addresses", "amenities", "property_types", "refresh_tokens", "users" RESTART IDENTITY CASCADE',
      );
    }
    if (app) {
      await app.close();
    }
  });

  beforeEach(() => {
    throttlerStorage.storage.clear();
    (
      throttlerStorage as unknown as {
        hitExpirations?: Map<unknown, unknown>;
      }
    ).hitExpirations?.clear();
  });

  describe('Create, Validation, and Admin agentId rules', () => {
    it('rejects client creating a property (403)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/properties')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          title: 'Client Forbidden Property',
          description: 'Should fail',
          price: 1500000,
          listingType: 'sale',
          typeId: houseTypeId,
          address: {
            street: '123 Main St',
            barangay: 'Libertad',
            city: 'Butuan City',
            province: 'Agusan del Norte',
          },
        })
        .expect(403);

      expect((res.body as ApiErrorBody).error.code).toBe(ErrorCode.FORBIDDEN);
    });

    it('rejects agent passing agentId (400)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/properties')
        .set('Authorization', `Bearer ${agent1Token}`)
        .send({
          title: 'Agent With AgentId',
          description: 'Should fail',
          price: 1500000,
          listingType: 'sale',
          typeId: houseTypeId,
          agentId: agent1Id,
          address: {
            street: '123 Main St',
            barangay: 'Libertad',
            city: 'Butuan City',
            province: 'Agusan del Norte',
          },
        })
        .expect(400);

      expect((res.body as ApiErrorBody).error.code).toBe(
        ErrorCode.VALIDATION_ERROR,
      );
    });

    it('rejects admin without agentId and admin with non-agent agentId (400)', async () => {
      await request(app.getHttpServer())
        .post('/api/properties')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Admin Missing AgentId',
          description: 'Should fail',
          price: 1500000,
          listingType: 'sale',
          typeId: houseTypeId,
          address: {
            street: '123 Main St',
            barangay: 'Libertad',
            city: 'Butuan City',
            province: 'Agusan del Norte',
          },
        })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/properties')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Admin Client AgentId',
          description: 'Should fail',
          price: 1500000,
          listingType: 'sale',
          typeId: houseTypeId,
          agentId: clientId,
          address: {
            street: '123 Main St',
            barangay: 'Libertad',
            city: 'Butuan City',
            province: 'Agusan del Norte',
          },
        })
        .expect(400);
    });

    it('validates barangay, city, province, reservationFee <= price, and strips HTML', async () => {
      await request(app.getHttpServer())
        .post('/api/properties')
        .set('Authorization', `Bearer ${agent1Token}`)
        .send({
          title: 'Bad Barangay House',
          description: 'Desc',
          price: 1000000,
          listingType: 'sale',
          typeId: houseTypeId,
          address: {
            street: '123 Main St',
            barangay: 'NotARealBarangay',
            city: 'Butuan City',
            province: 'Agusan del Norte',
          },
        })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/properties')
        .set('Authorization', `Bearer ${agent1Token}`)
        .send({
          title: 'Fee Too High',
          description: 'Desc',
          price: 10000,
          reservationFee: 15000,
          listingType: 'rent',
          typeId: houseTypeId,
          address: {
            street: '123 Main St',
            barangay: 'Libertad',
            city: 'Butuan City',
            province: 'Agusan del Norte',
          },
        })
        .expect(400);

      const createRes = await request(app.getHttpServer())
        .post('/api/properties')
        .set('Authorization', `Bearer ${agent1Token}`)
        .send({
          title: 'Libertad Family Home',
          description: '<script>alert(1)</script><b>Bright</b> home near mall',
          price: 3500000,
          reservationFee: 5000,
          listingType: 'sale',
          typeId: houseTypeId,
          isNewDevelopment: true,
          bedrooms: 3,
          bathrooms: 2,
          floorAreaSqm: 120.5,
          lotAreaSqm: 180,
          address: {
            street: '123 J.C. Aquino Ave',
            barangay: 'Libertad',
            city: 'Butuan City',
            province: 'Agusan del Norte',
          },
        })
        .expect(201);

      const created = (createRes.body as ApiSuccessBody<PropertyItem>).data;
      expect(created.description).toBe('alert(1)Bright home near mall');
      expect(typeof created.price).toBe('number');
      expect(created.price).toBe(3500000);
      expect(created.reservationFee).toBe(5000);
      expect(created.floorAreaSqm).toBe(120.5);
      expect(created.lotAreaSqm).toBe(180);
      expect(created.isNewDevelopment).toBe(true);
      expect(created.canPayOnline).toBeUndefined();

      // Agent listings wait for admin review before they appear in search
      expect((created as unknown as { moderationStatus: string }).moderationStatus).toBe(
        'awaiting_review',
      );
      await request(app.getHttpServer())
        .get(`/api/properties/${created.id}`)
        .expect(404);
      await request(app.getHttpServer())
        .patch(`/api/properties/${created.id}/moderation`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'published' })
        .expect(200);
    });

    it('allows admin to create a listing for a valid active agent', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/properties')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Ampayon Condo Unit',
          description: 'Cozy studio near CSU',
          price: 18000,
          reservationFee: 2000,
          listingType: 'rent',
          typeId: condoTypeId,
          isNewDevelopment: false,
          bedrooms: 1,
          bathrooms: 1,
          floorAreaSqm: 32,
          agentId: agent2Id,
          address: {
            street: '456 National Highway',
            barangay: 'Ampayon',
            city: 'Butuan City',
            province: 'Agusan del Norte',
          },
        })
        .expect(201);

      const created = (res.body as ApiSuccessBody<PropertyItem>).data;
      expect(created.agentId).toBe(agent2Id);
      expect(created.address.barangay).toBe('Ampayon');
    });
  });

  describe('Search, Filters, Mine, and Privacy', () => {
    it('enforces guest vs authenticated privacy and filters including isNewDevelopment', async () => {
      const listRes = await request(app.getHttpServer())
        .get('/api/properties?q=Libertad&isNewDevelopment=true')
        .expect(200);

      const listBody = listRes.body as ApiSuccessBody<PropertyItem[]>;
      expect(listBody.data).toHaveLength(1);
      const target = listBody.data[0];
      expect(target.isFavorite).toBe(false);
      expect(target.agent.phone).toBeUndefined();
      expect('phone' in target.agent).toBe(false);
      expect('canPayOnline' in target).toBe(false);

      // Add favorite for client and amenity to target property
      await dataSource.query(
        'INSERT INTO "favorites" ("user_id", "property_id") VALUES ($1, $2)',
        [clientId, target.id],
      );
      await request(app.getHttpServer())
        .put(`/api/properties/${target.id}/amenities`)
        .set('Authorization', `Bearer ${agent1Token}`)
        .send({ amenityIds: [parkingAmenityId, poolAmenityId] })
        .expect(200);

      // Authenticated client sees isFavorite=true and agent.phone
      const authDetailRes = await request(app.getHttpServer())
        .get(`/api/properties/${target.id}`)
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(200);

      const authDetail = (authDetailRes.body as ApiSuccessBody<PropertyItem>)
        .data;
      expect(authDetail.isFavorite).toBe(true);
      expect(authDetail.agent.phone).toBe('09170000022');
      expect(authDetail.amenities).toHaveLength(2);

      // Amenity + price + sort filters
      const filteredRes = await request(app.getHttpServer())
        .get(
          `/api/properties?amenityIds=${parkingAmenityId},${poolAmenityId}&minPrice=3000000&maxPrice=4000000&sort=price_asc`,
        )
        .expect(200);
      expect(
        (filteredRes.body as ApiSuccessBody<PropertyItem[]>).data,
      ).toHaveLength(1);

      // minPrice > maxPrice -> 400
      await request(app.getHttpServer())
        .get('/api/properties?minPrice=5000000&maxPrice=1000000')
        .expect(400);

      // Agent /mine returns only agent1's own listings
      const mineRes = await request(app.getHttpServer())
        .get('/api/properties/mine')
        .set('Authorization', `Bearer ${agent1Token}`)
        .expect(200);
      const mineData = (mineRes.body as ApiSuccessBody<PropertyItem[]>).data;
      expect(mineData.every((p) => p.agentId === agent1Id)).toBe(true);

      // Client cannot access /mine
      await request(app.getHttpServer())
        .get('/api/properties/mine')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(403);
    });
  });

  describe('Ownership, Status Transitions, Confirmed Reservation 409, and Soft Delete', () => {
    it('enforces ownership, status lifecycle, confirmed reservation conflict, and soft delete', async () => {
      // Create a property as agent1
      const createRes = await request(app.getHttpServer())
        .post('/api/properties')
        .set('Authorization', `Bearer ${agent1Token}`)
        .send({
          title: 'Doongan Townhouse',
          description: 'Great location',
          price: 2800000,
          listingType: 'sale',
          typeId: houseTypeId,
          address: {
            street: '789 Doongan Rd',
            barangay: 'Doongan',
            city: 'Butuan City',
            province: 'Agusan del Norte',
          },
        })
        .expect(201);
      const propId = (createRes.body as ApiSuccessBody<PropertyItem>).data.id;

      // Agent2 cannot update, change status, update amenities, or delete agent1's property
      await request(app.getHttpServer())
        .patch(`/api/properties/${propId}`)
        .set('Authorization', `Bearer ${agent2Token}`)
        .send({ title: 'Hijacked Title' })
        .expect(403);

      await request(app.getHttpServer())
        .patch(`/api/properties/${propId}/status`)
        .set('Authorization', `Bearer ${agent2Token}`)
        .send({ status: 'reserved' })
        .expect(403);

      await request(app.getHttpServer())
        .put(`/api/properties/${propId}/amenities`)
        .set('Authorization', `Bearer ${agent2Token}`)
        .send({ amenityIds: [parkingAmenityId] })
        .expect(403);

      await request(app.getHttpServer())
        .delete(`/api/properties/${propId}`)
        .set('Authorization', `Bearer ${agent2Token}`)
        .expect(403);

      // Missing amenity -> 404
      await request(app.getHttpServer())
        .put(`/api/properties/${propId}/amenities`)
        .set('Authorization', `Bearer ${agent1Token}`)
        .send({ amenityIds: [99999] })
        .expect(404);

      // Owner agent updates property & nested address
      const patchRes = await request(app.getHttpServer())
        .patch(`/api/properties/${propId}`)
        .set('Authorization', `Bearer ${agent1Token}`)
        .send({
          title: 'Updated Doongan Townhouse',
          address: { barangay: 'Bancasi' },
        })
        .expect(200);
      expect(
        (patchRes.body as ApiSuccessBody<PropertyItem>).data.address.barangay,
      ).toBe('Bancasi');

      // Valid status transition: available -> reserved
      await request(app.getHttpServer())
        .patch(`/api/properties/${propId}/status`)
        .set('Authorization', `Bearer ${agent1Token}`)
        .send({ status: 'reserved' })
        .expect(200);

      // Insert confirmed reservation on propId -> manual status change returns 409 CONFLICT
      await dataSource.query(
        `
        INSERT INTO "reservations_logs" ("property_id", "client_id", "status", "decided_by", "decided_at", "expires_at")
        VALUES ($1, $2, 'confirmed', (SELECT "agent_id" FROM "properties" WHERE "id" = $1), now(), now() + interval '3 days')
        `,
        [propId, clientId],
      );

      const conflictRes = await request(app.getHttpServer())
        .patch(`/api/properties/${propId}/status`)
        .set('Authorization', `Bearer ${agent1Token}`)
        .send({ status: 'available' })
        .expect(409);
      expect((conflictRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.CONFLICT,
      );

      // Remove confirmed reservation, move to sold, then invalid transition sold -> available returns 409 INVALID_STATUS_TRANSITION
      await dataSource.query(
        'DELETE FROM "reservations_logs" WHERE "property_id" = $1',
        [propId],
      );
      await request(app.getHttpServer())
        .patch(`/api/properties/${propId}/status`)
        .set('Authorization', `Bearer ${agent1Token}`)
        .send({ status: 'sold' })
        .expect(200);

      const invalidTransitionRes = await request(app.getHttpServer())
        .patch(`/api/properties/${propId}/status`)
        .set('Authorization', `Bearer ${agent1Token}`)
        .send({ status: 'available' })
        .expect(409);
      expect((invalidTransitionRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.INVALID_STATUS_TRANSITION,
      );

      // Soft delete -> 204, then GET -> 404
      await request(app.getHttpServer())
        .delete(`/api/properties/${propId}`)
        .set('Authorization', `Bearer ${agent1Token}`)
        .expect(204);

      await request(app.getHttpServer())
        .get(`/api/properties/${propId}`)
        .expect(404);
    });
  });
});
