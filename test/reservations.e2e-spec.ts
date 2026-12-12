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
  appointmentId: number | null;
  status: string;
  note: string | null;
  decidedBy: number | null;
  decidedAt: string | null;
  decisionNote: string | null;
  expiresAt: string;
  property?: { id: number; title: string; agentId: number; status: string };
  client?: { id: number; name: string; phone?: string | null };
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
      'TRUNCATE TABLE "reservations_logs", "appointments", "favorites", "property_amenities", "properties", "addresses", "amenities", "property_types", "refresh_tokens", "users" RESTART IDENTITY CASCADE',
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

  const reserve = (propertyId: number, token: string, body: object = {}) =>
    request(app.getHttpServer())
      .post(`/api/properties/${propertyId}/reservations`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const decide = (id: number, token: string, body: object) =>
    request(app.getHttpServer())
      .patch(`/api/reservations/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const propertyStatus = async (id: number): Promise<string> => {
    const rows = (await dataSource.query(
      'SELECT "status" FROM "properties" WHERE "id" = $1',
      [id],
    )) as Array<{ status: string }>;
    return rows[0].status;
  };

  it('rejects reservation on non-existent or soft-deleted property with 404 NOT_FOUND', async () => {
    const missingRes = await reserve(999999, client1Token).expect(404);
    expect((missingRes.body as ApiErrorBody).error.code).toBe(ErrorCode.NOT_FOUND);

    const deletedRes = await reserve(softDeletedPropertyId, client1Token).expect(404);
    expect((deletedRes.body as ApiErrorBody).error.code).toBe(ErrorCode.NOT_FOUND);
  });

  it('rejects reservation on a listing that is not available with 409 PROPERTY_NOT_RESERVABLE', async () => {
    const res = await reserve(manualReservedPropertyId, client1Token).expect(409);
    expect((res.body as ApiErrorBody).error.code).toBe(ErrorCode.PROPERTY_NOT_RESERVABLE);
  });

  it('only clients may request, rejects status/clientId in the body, and allows one pending request per client and listing', async () => {
    await reserve(salePropertyId, agent1Token).expect(403);

    const injected = await reserve(salePropertyId, client1Token, {
      status: 'confirmed',
      clientId: 1,
    }).expect(400);
    expect((injected.body as ApiErrorBody).error.code).toBe(ErrorCode.VALIDATION_ERROR);

    const first = await reserve(salePropertyId, client1Token, {
      note: 'I would like to reserve this unit.',
    }).expect(201);
    const item = (first.body as ApiSuccessBody<ReservationItem>).data;
    expect(item.status).toBe('pending');
    expect(item.note).toBe('I would like to reserve this unit.');
    const holdMs = new Date(item.expiresAt).getTime() - Date.now();
    expect(holdMs).toBeGreaterThan(2.9 * 24 * 3600 * 1000);
    expect(holdMs).toBeLessThan(3.1 * 24 * 3600 * 1000);

    const duplicate = await reserve(salePropertyId, client1Token).expect(409);
    expect((duplicate.body as ApiErrorBody).error.code).toBe(
      ErrorCode.RESERVATION_ALREADY_PENDING,
    );

    // Another client may also ask while the first request is pending
    await reserve(salePropertyId, client2Token).expect(201);
  });

  it('scopes lists: client sees own, agent sees own listings, admin sees all', async () => {
    const own = await request(app.getHttpServer())
      .get('/api/reservations')
      .set('Authorization', `Bearer ${client1Token}`)
      .expect(200);
    const ownItems = (own.body as ApiSuccessBody<ReservationItem[]>).data;
    expect(ownItems.length).toBeGreaterThan(0);
    expect(ownItems.every((r) => r.client?.phone === undefined)).toBe(true);

    const other = await request(app.getHttpServer())
      .get('/api/reservations')
      .set('Authorization', `Bearer ${agent2Token}`)
      .expect(200);
    expect((other.body as ApiSuccessBody<ReservationItem[]>).data).toHaveLength(0);

    const all = await request(app.getHttpServer())
      .get('/api/reservations')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((all.body as ApiSuccessBody<ReservationItem[]>).meta?.total).toBeGreaterThanOrEqual(2);
  });

  it('confirm reserves the listing, decline and cancel follow the rules, final states cannot change', async () => {
    const list = await request(app.getHttpServer())
      .get(`/api/reservations?propertyId=${salePropertyId}&status=pending`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .expect(200);
    const [a, b] = (list.body as ApiSuccessBody<ReservationItem[]>).data;

    // client cannot confirm; another agent cannot decide
    await decide(a.id, client1Token, { status: 'confirmed' }).expect(403);
    await decide(a.id, agent2Token, { status: 'confirmed' }).expect(403);

    const confirmed = await decide(a.id, agent1Token, {
      status: 'confirmed',
      decisionNote: 'Held for 30 days',
    }).expect(200);
    const confirmedItem = (confirmed.body as ApiSuccessBody<ReservationItem>).data;
    expect(confirmedItem.status).toBe('confirmed');
    expect(confirmedItem.decidedBy).not.toBeNull();
    expect(confirmedItem.decidedAt).not.toBeNull();
    expect(await propertyStatus(salePropertyId)).toBe('reserved');

    // second confirmation on the same listing fails
    const second = await decide(b.id, agent1Token, { status: 'confirmed' }).expect(409);
    expect((second.body as ApiErrorBody).error.code).toBe(ErrorCode.PROPERTY_NOT_RESERVABLE);

    const declined = await decide(b.id, agent1Token, {
      status: 'declined',
      decisionNote: 'Already reserved',
    }).expect(200);
    expect((declined.body as ApiSuccessBody<ReservationItem>).data.status).toBe('declined');

    const final = await decide(b.id, agent1Token, { status: 'confirmed' }).expect(409);
    expect((final.body as ApiErrorBody).error.code).toBe(ErrorCode.INVALID_STATUS_TRANSITION);

    // listing is held, so new requests are refused
    const held = await reserve(salePropertyId, client2Token).expect(409);
    expect((held.body as ApiErrorBody).error.code).toBe(ErrorCode.PROPERTY_NOT_RESERVABLE);

    // cancelling the confirmed reservation releases the listing
    await decide(a.id, agent1Token, { status: 'cancelled' }).expect(200);
    expect(await propertyStatus(salePropertyId)).toBe('available');
  });

  it('lets a client cancel own pending request', async () => {
    const created = await reserve(rentPropertyId, client2Token).expect(201);
    const id = (created.body as ApiSuccessBody<ReservationItem>).data.id;
    await decide(id, client1Token, { status: 'cancelled' }).expect(403);
    const cancelled = await decide(id, client2Token, { status: 'cancelled' }).expect(200);
    expect((cancelled.body as ApiSuccessBody<ReservationItem>).data.status).toBe('cancelled');
  });

  it('expires pending requests lazily after expires_at', async () => {
    const created = await reserve(agent2PropertyId, client1Token).expect(201);
    const id = (created.body as ApiSuccessBody<ReservationItem>).data.id;
    await dataSource.query(
      `UPDATE "reservations_logs" SET "expires_at" = now() - interval '1 minute' WHERE "id" = $1`,
      [id],
    );

    const res = await request(app.getHttpServer())
      .get(`/api/reservations/${id}`)
      .set('Authorization', `Bearer ${client1Token}`)
      .expect(200);
    expect((res.body as ApiSuccessBody<ReservationItem>).data.status).toBe('expired');

    // an expired request does not block a new one
    await reserve(agent2PropertyId, client1Token).expect(201);
  });

  it('allows only one confirmed reservation when two confirms race concurrently', async () => {
    const r1 = await reserve(racePropertyId, client1Token).expect(201);
    const r2 = await reserve(racePropertyId, client2Token).expect(201);
    const id1 = (r1.body as ApiSuccessBody<ReservationItem>).data.id;
    const id2 = (r2.body as ApiSuccessBody<ReservationItem>).data.id;

    const [res1, res2] = await Promise.all([
      decide(id1, agent1Token, { status: 'confirmed' }),
      decide(id2, adminToken, { status: 'confirmed' }),
    ]);
    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const rows = (await dataSource.query(
      `SELECT COUNT(*)::int AS "n" FROM "reservations_logs" WHERE "property_id" = $1 AND "status" = 'confirmed'`,
      [racePropertyId],
    )) as Array<{ n: number }>;
    expect(rows[0].n).toBe(1);
  });
});
