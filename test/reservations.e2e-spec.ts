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

interface ReservationItem {
  id: number;
  propertyId: number;
  clientId: number;
  status: string;
  notes: string | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  completedAt: string | null;
  cancelReason: string | null;
  property?: {
    id: number;
    title: string;
    agentId: number;
    listingType: string;
    status: string;
  };
  client?: {
    id: number;
    firstName: string;
    lastName: string;
    phone: string | null;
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

describe('Reservations (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let throttlerStorage: ThrottlerStorageService;

  let adminToken: string;
  let agent1Token: string;
  let agent2Token: string;
  let client1Token: string;
  let client2Token: string;

  let salePropertyId: number;
  let rentPropertyId: number;
  let manualReservedPropertyId: number;
  let agent2PropertyId: number;
  let softDeletedPropertyId: number;
  let racePropertyId: number;

  const password = 'Password123';
  const adminEmail = 'admin.reservations.e2e@example.com';
  const agent1Email = 'agent1.reservations.e2e@example.com';
  const agent2Email = 'agent2.reservations.e2e@example.com';
  const client1Email = 'client1.reservations.e2e@example.com';
  const client2Email = 'client2.reservations.e2e@example.com';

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
      'TRUNCATE TABLE "reservations", "appointments", "favorites", "property_amenities", "properties", "addresses", "amenities", "property_types", "refresh_tokens", "users" RESTART IDENTITY CASCADE',
    );

    const passwordHash = await bcrypt.hash(password, 12);

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Admin', 'Res', $1, $2, '09170000041', 'active'
      FROM "roles" r WHERE r.name = 'admin'
      `,
      [adminEmail, passwordHash],
    );

    const insertedAgent1 = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Agent', 'One', $1, $2, '09170000042', 'active'
      FROM "roles" r WHERE r.name = 'agent'
      RETURNING id
      `,
      [agent1Email, passwordHash],
    )) as Array<{ id: string }>;
    const agent1Id = Number(insertedAgent1[0].id);

    const insertedAgent2 = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Agent', 'Two', $1, $2, '09170000043', 'active'
      FROM "roles" r WHERE r.name = 'agent'
      RETURNING id
      `,
      [agent2Email, passwordHash],
    )) as Array<{ id: string }>;
    const agent2Id = Number(insertedAgent2[0].id);

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Client', 'One', $1, $2, '09170000044', 'active'
      FROM "roles" r WHERE r.name = 'client'
      `,
      [client1Email, passwordHash],
    );

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Client', 'Two', $1, $2, '09170000045', 'active'
      FROM "roles" r WHERE r.name = 'client'
      `,
      [client2Email, passwordHash],
    );

    const insertedType = (await dataSource.query(
      `INSERT INTO "property_types" ("name") VALUES ('House and Lot') RETURNING id`,
    )) as Array<{ id: string }>;
    const typeId = Number(insertedType[0].id);

    const insertProp = async (
      agentId: number,
      street: string,
      barangay: string,
      title: string,
      listingType: string,
      status: string,
      deleted = false,
    ): Promise<number> => {
      const addr = (await dataSource.query(
        `INSERT INTO "addresses" ("street", "barangay") VALUES ($1, $2) RETURNING id`,
        [street, barangay],
      )) as Array<{ id: string }>;
      const prop = (await dataSource.query(
        `
        INSERT INTO "properties" ("agent_id", "type_id", "address_id", "title", "description", "price", "listing_type", "status", "deleted_at")
        VALUES ($1, $2, $3, $4, 'Test property description', 2500000, $5, $6, ${deleted ? 'now()' : 'NULL'})
        RETURNING id
        `,
        [agentId, typeId, Number(addr[0].id), title, listingType, status],
      )) as Array<{ id: string }>;
      return Number(prop[0].id);
    };

    salePropertyId = await insertProp(
      agent1Id,
      '101 Libertad St',
      'Libertad',
      'Sale House in Libertad',
      'sale',
      'available',
    );
    rentPropertyId = await insertProp(
      agent1Id,
      '102 Ampayon Rd',
      'Ampayon',
      'Rent Condo in Ampayon',
      'rent',
      'available',
    );
    manualReservedPropertyId = await insertProp(
      agent1Id,
      '103 Doongan St',
      'Doongan',
      'Manually Reserved House',
      'sale',
      'reserved',
    );
    agent2PropertyId = await insertProp(
      agent2Id,
      '201 Bancasi St',
      'Bancasi',
      'Agent 2 Property',
      'sale',
      'available',
    );
    softDeletedPropertyId = await insertProp(
      agent1Id,
      '301 Deleted St',
      'Ambago',
      'Deleted Property',
      'sale',
      'available',
      true,
    );
    racePropertyId = await insertProp(
      agent1Id,
      '401 Race St',
      'Libertad',
      'Race Condition Property',
      'sale',
      'available',
    );

    const login = async (email: string): Promise<string> => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password })
        .expect(200);
      return (res.body as ApiSuccessBody<LoginData>).data.accessToken;
    };

    adminToken = await login(adminEmail);
    agent1Token = await login(agent1Email);
    agent2Token = await login(agent2Email);
    client1Token = await login(client1Email);
    client2Token = await login(client2Email);
  }, 30_000);

  afterAll(async () => {
    await app.close();
  }, 30_000);

  it('rejects reservation on non-existent or soft-deleted property with 404 NOT_FOUND', async () => {
    const missingRes = await request(app.getHttpServer())
      .post('/api/properties/999999/reservations')
      .set('Authorization', `Bearer ${client1Token}`)
      .send({})
      .expect(404);
    expect((missingRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.NOT_FOUND,
    );

    const deletedRes = await request(app.getHttpServer())
      .post(`/api/properties/${softDeletedPropertyId}/reservations`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({})
      .expect(404);
    expect((deletedRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.NOT_FOUND,
    );
  });

  it('rejects reservation on non-available property with 409 PROPERTY_NOT_RESERVABLE', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/properties/${manualReservedPropertyId}/reservations`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ notes: 'Please reserve' })
      .expect(409);

    expect((res.body as ApiErrorBody).error.code).toBe(
      ErrorCode.PROPERTY_NOT_RESERVABLE,
    );
  });

  it('allows multiple clients to hold pending reservations, rejects duplicate active reservation, and validates payload', async () => {
    const c1Create = await request(app.getHttpServer())
      .post(`/api/properties/${salePropertyId}/reservations`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ notes: 'Client 1 request' })
      .expect(201);
    const r1 = (c1Create.body as ApiSuccessBody<ReservationItem>).data;
    expect(r1.status).toBe('pending');

    const dupRes = await request(app.getHttpServer())
      .post(`/api/properties/${salePropertyId}/reservations`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ notes: 'Duplicate request' })
      .expect(409);
    expect((dupRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.RESERVATION_ALREADY_ACTIVE,
    );

    const c2Create = await request(app.getHttpServer())
      .post(`/api/properties/${salePropertyId}/reservations`)
      .set('Authorization', `Bearer ${client2Token}`)
      .send({ notes: 'Client 2 request' })
      .expect(201);
    const r2 = (c2Create.body as ApiSuccessBody<ReservationItem>).data;
    expect(r2.status).toBe('pending');

    // Client list is scoped to own reservations
    const c1List = await request(app.getHttpServer())
      .get('/api/reservations')
      .set('Authorization', `Bearer ${client1Token}`)
      .expect(200);
    const c1Items = (c1List.body as ApiSuccessBody<ReservationItem[]>).data;
    expect(c1Items.every((item) => item.clientId === r1.clientId)).toBe(true);
    expect(c1Items.some((item) => item.id === r2.id)).toBe(false);

    // Client 1 cannot view or cancel Client 2's reservation (403)
    await request(app.getHttpServer())
      .get(`/api/reservations/${r2.id}`)
      .set('Authorization', `Bearer ${client1Token}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/reservations/${r2.id}`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ status: 'cancelled' })
      .expect(403);

    // Validation error on invalid status
    const badPatch = await request(app.getHttpServer())
      .patch(`/api/reservations/${r1.id}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'bogus' })
      .expect(400);
    expect((badPatch.body as ApiErrorBody).error.code).toBe(
      ErrorCode.VALIDATION_ERROR,
    );

    // Agent 2 cannot touch Agent 1's listing reservation (403)
    await request(app.getHttpServer())
      .patch(`/api/reservations/${r1.id}`)
      .set('Authorization', `Bearer ${agent2Token}`)
      .send({ status: 'confirmed' })
      .expect(403);
  });

  it('handles confirm, property status guard (409 CONFLICT), cancel confirmed -> available, and manual reserved -> 409 PROPERTY_ALREADY_RESERVED', async () => {
    const listRes = await request(app.getHttpServer())
      .get(`/api/reservations?propertyId=${salePropertyId}&status=pending`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .expect(200);
    const [r1, r2] = (listRes.body as ApiSuccessBody<ReservationItem[]>).data;

    // Confirm r2
    const confirmRes = await request(app.getHttpServer())
      .patch(`/api/reservations/${r2.id}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'confirmed' })
      .expect(200);
    const confirmed = (confirmRes.body as ApiSuccessBody<ReservationItem>).data;
    expect(confirmed.status).toBe('confirmed');
    expect(confirmed.confirmedAt).not.toBeNull();
    expect(confirmed.property?.status).toBe('reserved');

    // Confirming r1 while r2 is confirmed -> 409 PROPERTY_ALREADY_RESERVED
    const secondConfirm = await request(app.getHttpServer())
      .patch(`/api/reservations/${r1.id}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'confirmed' })
      .expect(409);
    expect((secondConfirm.body as ApiErrorBody).error.code).toBe(
      ErrorCode.PROPERTY_ALREADY_RESERVED,
    );

    // PATCH /api/properties/:id/status while confirmed reservation exists -> 409 CONFLICT
    const statusPatch = await request(app.getHttpServer())
      .patch(`/api/properties/${salePropertyId}/status`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'available' })
      .expect(409);
    expect((statusPatch.body as ApiErrorBody).error.code).toBe(
      ErrorCode.CONFLICT,
    );

    // Client cannot cancel a confirmed reservation
    const clientCancelConfirmed = await request(app.getHttpServer())
      .patch(`/api/reservations/${r2.id}`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ status: 'cancelled' })
      .expect(409);
    expect((clientCancelConfirmed.body as ApiErrorBody).error.code).toBe(
      ErrorCode.INVALID_STATUS_TRANSITION,
    );

    // Agent cancels confirmed reservation -> property returns to available
    const cancelConfirmed = await request(app.getHttpServer())
      .patch(`/api/reservations/${r2.id}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'cancelled', cancelReason: 'Buyer withdrew' })
      .expect(200);
    const cancelledData = (
      cancelConfirmed.body as ApiSuccessBody<ReservationItem>
    ).data;
    expect(cancelledData.status).toBe('cancelled');
    expect(cancelledData.cancelledAt).not.toBeNull();
    expect(cancelledData.cancelReason).toBe('Buyer withdrew');
    expect(cancelledData.property?.status).toBe('available');

    // Final state transition out of cancelled -> 409 INVALID_STATUS_TRANSITION
    const finalRes = await request(app.getHttpServer())
      .patch(`/api/reservations/${r2.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'confirmed' })
      .expect(409);
    expect((finalRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.INVALID_STATUS_TRANSITION,
    );

    // Property manually reserved: create pending on agent2PropertyId, manually reserve it, then confirm -> 409 PROPERTY_ALREADY_RESERVED
    const p2Create = await request(app.getHttpServer())
      .post(`/api/properties/${agent2PropertyId}/reservations`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({})
      .expect(201);
    const p2ResId = (p2Create.body as ApiSuccessBody<ReservationItem>).data.id;

    await request(app.getHttpServer())
      .patch(`/api/properties/${agent2PropertyId}/status`)
      .set('Authorization', `Bearer ${agent2Token}`)
      .send({ status: 'reserved' })
      .expect(200);

    const manualConfirm = await request(app.getHttpServer())
      .patch(`/api/reservations/${p2ResId}`)
      .set('Authorization', `Bearer ${agent2Token}`)
      .send({ status: 'confirmed' })
      .expect(409);
    expect((manualConfirm.body as ApiErrorBody).error.code).toBe(
      ErrorCode.PROPERTY_ALREADY_RESERVED,
    );

    // Client cancels own pending reservation
    const clientCancel = await request(app.getHttpServer())
      .patch(`/api/reservations/${p2ResId}`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ status: 'cancelled', cancelReason: 'Found another place' })
      .expect(200);
    expect(
      (clientCancel.body as ApiSuccessBody<ReservationItem>).data.status,
    ).toBe('cancelled');
  });

  it('completes confirmed reservation, sets property to rented/sold, and auto-cancels other pending reservations', async () => {
    const c1Create = await request(app.getHttpServer())
      .post(`/api/properties/${rentPropertyId}/reservations`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ notes: 'Renting this' })
      .expect(201);
    const r1Id = (c1Create.body as ApiSuccessBody<ReservationItem>).data.id;

    const c2Create = await request(app.getHttpServer())
      .post(`/api/properties/${rentPropertyId}/reservations`)
      .set('Authorization', `Bearer ${client2Token}`)
      .send({ notes: 'Also interested' })
      .expect(201);
    const r2Id = (c2Create.body as ApiSuccessBody<ReservationItem>).data.id;

    // Confirm r1
    await request(app.getHttpServer())
      .patch(`/api/reservations/${r1Id}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'confirmed' })
      .expect(200);

    // Complete r1 -> rent property becomes 'rented', r2 auto-cancelled
    const completeRes = await request(app.getHttpServer())
      .patch(`/api/reservations/${r1Id}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'completed' })
      .expect(200);
    const completed = (completeRes.body as ApiSuccessBody<ReservationItem>).data;
    expect(completed.status).toBe('completed');
    expect(completed.completedAt).not.toBeNull();
    expect(completed.property?.status).toBe('rented');

    const r2Detail = await request(app.getHttpServer())
      .get(`/api/reservations/${r2Id}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .expect(200);
    const r2Data = (r2Detail.body as ApiSuccessBody<ReservationItem>).data;
    expect(r2Data.status).toBe('cancelled');
    expect(r2Data.cancelledAt).not.toBeNull();
    expect(r2Data.cancelReason).toBe('Property no longer available');
  });

  it('allows only one confirmed reservation when two confirms race concurrently', async () => {
    const c1Create = await request(app.getHttpServer())
      .post(`/api/properties/${racePropertyId}/reservations`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ notes: 'Race test 1' })
      .expect(201);
    const rAId = (c1Create.body as ApiSuccessBody<ReservationItem>).data.id;

    const c2Create = await request(app.getHttpServer())
      .post(`/api/properties/${racePropertyId}/reservations`)
      .set('Authorization', `Bearer ${client2Token}`)
      .send({ notes: 'Race test 2' })
      .expect(201);
    const rBId = (c2Create.body as ApiSuccessBody<ReservationItem>).data.id;

    const [resA, resB] = await Promise.all([
      request(app.getHttpServer())
        .patch(`/api/reservations/${rAId}`)
        .set('Authorization', `Bearer ${agent1Token}`)
        .send({ status: 'confirmed' }),
      request(app.getHttpServer())
        .patch(`/api/reservations/${rBId}`)
        .set('Authorization', `Bearer ${agent1Token}`)
        .send({ status: 'confirmed' }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const failedRes = resA.status === 409 ? resA : resB;
    expect((failedRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.PROPERTY_ALREADY_RESERVED,
    );
  });
});
