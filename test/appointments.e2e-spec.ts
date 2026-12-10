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

interface AppointmentItem {
  id: number;
  propertyId: number;
  clientId: number;
  status: string;
  scheduledAt: string;
  notes: string | null;
  property?: {
    id: number;
    title: string;
    agentId: number;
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

function futureManilaSlotIso(
  daysAhead: number,
  manilaHour: number,
  manilaMinute: number,
  second = 0,
): string {
  const now = new Date();
  const manilaNow = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const targetUtcMs =
    Date.UTC(
      manilaNow.getUTCFullYear(),
      manilaNow.getUTCMonth(),
      manilaNow.getUTCDate() + daysAhead,
      manilaHour,
      manilaMinute,
      second,
      0,
    ) -
    8 * 60 * 60 * 1000;
  return new Date(targetUtcMs).toISOString();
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

describe('Appointments (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let throttlerStorage: ThrottlerStorageService;

  let adminToken: string;
  let agent1Token: string;
  let agent2Token: string;
  let client1Token: string;
  let client2Token: string;

  let property1Id: number;
  let property2Id: number;
  let softDeletedPropertyId: number;

  const password = 'Password123';
  const adminEmail = 'admin.appointments.e2e@example.com';
  const agent1Email = 'agent1.appointments.e2e@example.com';
  const agent2Email = 'agent2.appointments.e2e@example.com';
  const client1Email = 'client1.appointments.e2e@example.com';
  const client2Email = 'client2.appointments.e2e@example.com';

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
      'TRUNCATE TABLE "appointments", "reservations_logs", "favorites", "property_amenities", "properties", "addresses", "amenities", "property_types", "refresh_tokens", "users" RESTART IDENTITY CASCADE',
    );

    const passwordHash = await bcrypt.hash(password, 12);

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Admin', 'Appt', $1, $2, '09170000031', 'active'
      FROM "roles" r WHERE r.name = 'admin'
      `,
      [adminEmail, passwordHash],
    );

    const insertedAgent1 = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Agent', 'One', $1, $2, '09170000032', 'active'
      FROM "roles" r WHERE r.name = 'agent'
      RETURNING id
      `,
      [agent1Email, passwordHash],
    )) as Array<{ id: string }>;
    const agent1Id = Number(insertedAgent1[0].id);

    const insertedAgent2 = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Agent', 'Two', $1, $2, '09170000033', 'active'
      FROM "roles" r WHERE r.name = 'agent'
      RETURNING id
      `,
      [agent2Email, passwordHash],
    )) as Array<{ id: string }>;
    const agent2Id = Number(insertedAgent2[0].id);

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Client', 'One', $1, $2, '09170000034', 'active'
      FROM "roles" r WHERE r.name = 'client'
      `,
      [client1Email, passwordHash],
    );

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Client', 'Two', $1, $2, '09170000035', 'active'
      FROM "roles" r WHERE r.name = 'client'
      `,
      [client2Email, passwordHash],
    );

    const insertedType = (await dataSource.query(
      `INSERT INTO "property_types" ("name") VALUES ('House and Lot') RETURNING id`,
    )) as Array<{ id: string }>;
    const typeId = Number(insertedType[0].id);

    const addr1 = (await dataSource.query(
      `INSERT INTO "addresses" ("street", "barangay") VALUES ('100 Libertad St', 'Libertad') RETURNING id`,
    )) as Array<{ id: string }>;
    const addr2 = (await dataSource.query(
      `INSERT INTO "addresses" ("street", "barangay") VALUES ('200 Ampayon Rd', 'Ampayon') RETURNING id`,
    )) as Array<{ id: string }>;
    const addr3 = (await dataSource.query(
      `INSERT INTO "addresses" ("street", "barangay") VALUES ('300 Deleted St', 'Doongan') RETURNING id`,
    )) as Array<{ id: string }>;

    const prop1 = (await dataSource.query(
      `
      INSERT INTO "properties" ("agent_id", "type_id", "address_id", "title", "description", "price", "listing_type", "status")
      VALUES ($1, $2, $3, 'Libertad Family Home', 'Nice house', 3000000, 'sale', 'available')
      RETURNING id
      `,
      [agent1Id, typeId, Number(addr1[0].id)],
    )) as Array<{ id: string }>;
    property1Id = Number(prop1[0].id);

    const prop2 = (await dataSource.query(
      `
      INSERT INTO "properties" ("agent_id", "type_id", "address_id", "title", "description", "price", "listing_type", "status")
      VALUES ($1, $2, $3, 'Ampayon Condo', 'Nice condo', 2000000, 'sale', 'available')
      RETURNING id
      `,
      [agent2Id, typeId, Number(addr2[0].id)],
    )) as Array<{ id: string }>;
    property2Id = Number(prop2[0].id);

    const prop3 = (await dataSource.query(
      `
      INSERT INTO "properties" ("agent_id", "type_id", "address_id", "title", "description", "price", "listing_type", "status", "deleted_at")
      VALUES ($1, $2, $3, 'Deleted House', 'Gone', 1000000, 'sale', 'available', now())
      RETURNING id
      `,
      [agent1Id, typeId, Number(addr3[0].id)],
    )) as Array<{ id: string }>;
    softDeletedPropertyId = Number(prop3[0].id);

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
    if (app) {
      await app.close();
    }
  }, 15_000);

  it('rejects non-client roles on POST /api/properties/:id/appointments (403) and soft-deleted property (404)', async () => {
    const validSlot = futureManilaSlotIso(2, 10, 0);

    await request(app.getHttpServer())
      .post(`/api/properties/${property1Id}/appointments`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ scheduledAt: validSlot })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/properties/${softDeletedPropertyId}/appointments`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ scheduledAt: validSlot })
      .expect(404);
  });

  it('enforces Manila 08:00-18:00, 30-min intervals, future, and 60-day limits', async () => {
    const invalidSlots = [
      futureManilaSlotIso(-1, 10, 0),
      futureManilaSlotIso(61, 10, 0),
      futureManilaSlotIso(2, 7, 30),
      futureManilaSlotIso(2, 18, 30),
      futureManilaSlotIso(2, 10, 15),
      futureManilaSlotIso(2, 10, 0, 10),
    ];

    for (const scheduledAt of invalidSlots) {
      const res = await request(app.getHttpServer())
        .post(`/api/properties/${property1Id}/appointments`)
        .set('Authorization', `Bearer ${client1Token}`)
        .send({ scheduledAt })
        .expect(400);

      expect((res.body as ApiErrorBody).error.code).toBe(
        ErrorCode.VALIDATION_ERROR,
      );
    }

    // 08:00 and 18:00 Manila inclusive boundaries succeed
    const slot0800 = futureManilaSlotIso(2, 8, 0);
    const res0800 = await request(app.getHttpServer())
      .post(`/api/properties/${property1Id}/appointments`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ scheduledAt: slot0800, notes: '08:00 boundary' })
      .expect(201);
    expect((res0800.body as ApiSuccessBody<AppointmentItem>).data.status).toBe(
      'pending',
    );

    const slot1800 = futureManilaSlotIso(2, 18, 0);
    const res1800 = await request(app.getHttpServer())
      .post(`/api/properties/${property1Id}/appointments`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ scheduledAt: slot1800, notes: '18:00 boundary' })
      .expect(201);
    expect((res1800.body as ApiSuccessBody<AppointmentItem>).data.status).toBe(
      'pending',
    );
  });

  it('blocks double-booking for pending/confirmed slots (409) and allows rebooking after cancellation', async () => {
    const slot = futureManilaSlotIso(3, 14, 30);

    const createRes = await request(app.getHttpServer())
      .post(`/api/properties/${property1Id}/appointments`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ scheduledAt: slot })
      .expect(201);

    const apptId = (createRes.body as ApiSuccessBody<AppointmentItem>).data.id;

    // Second client cannot book same slot while pending -> 409 CONFLICT
    const conflictRes1 = await request(app.getHttpServer())
      .post(`/api/properties/${property1Id}/appointments`)
      .set('Authorization', `Bearer ${client2Token}`)
      .send({ scheduledAt: slot })
      .expect(409);
    expect((conflictRes1.body as ApiErrorBody).error.code).toBe(
      ErrorCode.CONFLICT,
    );

    // Agent confirms it -> still blocked (409)
    await request(app.getHttpServer())
      .patch(`/api/appointments/${apptId}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'confirmed' })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/properties/${property1Id}/appointments`)
      .set('Authorization', `Bearer ${client2Token}`)
      .send({ scheduledAt: slot })
      .expect(409);

    // Agent cancels it -> now slot can be rebooked
    await request(app.getHttpServer())
      .patch(`/api/appointments/${apptId}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'cancelled' })
      .expect(200);

    const rebookRes = await request(app.getHttpServer())
      .post(`/api/properties/${property1Id}/appointments`)
      .set('Authorization', `Bearer ${client2Token}`)
      .send({ scheduledAt: slot })
      .expect(201);
    expect(
      (rebookRes.body as ApiSuccessBody<AppointmentItem>).data.status,
    ).toBe('pending');
  });

  it('enforces all allowed/disallowed status transitions and ownership 403s', async () => {
    const slotA = futureManilaSlotIso(4, 9, 0);
    const slotB = futureManilaSlotIso(4, 9, 30);

    const createRes = await request(app.getHttpServer())
      .post(`/api/properties/${property1Id}/appointments`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ scheduledAt: slotA })
      .expect(201);
    const apptId = (createRes.body as ApiSuccessBody<AppointmentItem>).data.id;

    // Unrelated client2 & unrelated agent2 get 403 on GET & PATCH
    await request(app.getHttpServer())
      .get(`/api/appointments/${apptId}`)
      .set('Authorization', `Bearer ${client2Token}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/appointments/${apptId}`)
      .set('Authorization', `Bearer ${agent2Token}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/appointments/${apptId}`)
      .set('Authorization', `Bearer ${client2Token}`)
      .send({ status: 'cancelled' })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/appointments/${apptId}`)
      .set('Authorization', `Bearer ${agent2Token}`)
      .send({ status: 'confirmed' })
      .expect(403);

    // Client cannot confirm own pending appointment (403)
    await request(app.getHttpServer())
      .patch(`/api/appointments/${apptId}`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ status: 'confirmed' })
      .expect(403);

    // Client CAN reschedule own pending appointment
    const reschedRes = await request(app.getHttpServer())
      .patch(`/api/appointments/${apptId}`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ scheduledAt: slotB })
      .expect(200);
    expect(
      new Date(
        (reschedRes.body as ApiSuccessBody<AppointmentItem>).data.scheduledAt,
      ).toISOString(),
    ).toBe(slotB);

    // Agent cannot jump pending -> completed (409 INVALID_STATUS_TRANSITION)
    const badTransRes = await request(app.getHttpServer())
      .patch(`/api/appointments/${apptId}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'completed' })
      .expect(409);
    expect((badTransRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.INVALID_STATUS_TRANSITION,
    );

    // Agent confirms pending -> confirmed
    await request(app.getHttpServer())
      .patch(`/api/appointments/${apptId}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'confirmed' })
      .expect(200);

    // Client cannot cancel or reschedule once confirmed (409 INVALID_STATUS_TRANSITION)
    await request(app.getHttpServer())
      .patch(`/api/appointments/${apptId}`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ status: 'cancelled' })
      .expect(409);

    // Agent completes confirmed -> completed
    const completedRes = await request(app.getHttpServer())
      .patch(`/api/appointments/${apptId}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'completed' })
      .expect(200);
    expect(
      (completedRes.body as ApiSuccessBody<AppointmentItem>).data.status,
    ).toBe('completed');

    // Final status cannot transition to anything (409)
    await request(app.getHttpServer())
      .patch(`/api/appointments/${apptId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'cancelled' })
      .expect(409);

    // Unknown status string -> 400 VALIDATION_ERROR
    const unknownRes = await request(app.getHttpServer())
      .patch(`/api/appointments/${apptId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'bogus' })
      .expect(400);
    expect((unknownRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.VALIDATION_ERROR,
    );
  });

  it('scopes GET /api/appointments by role, supports filters, and restricts DELETE to admin', async () => {
    const slotProp2 = futureManilaSlotIso(5, 11, 0);
    const prop2Res = await request(app.getHttpServer())
      .post(`/api/properties/${property2Id}/appointments`)
      .set('Authorization', `Bearer ${client2Token}`)
      .send({ scheduledAt: slotProp2 })
      .expect(201);
    const prop2ApptId = (prop2Res.body as ApiSuccessBody<AppointmentItem>).data
      .id;

    // Agent 1 only sees property1 appointments; Agent 2 sees property2
    const agent2List = await request(app.getHttpServer())
      .get('/api/appointments')
      .set('Authorization', `Bearer ${agent2Token}`)
      .expect(200);
    const agent2Items = (agent2List.body as ApiSuccessBody<AppointmentItem[]>)
      .data;
    expect(agent2Items.every((item) => item.propertyId === property2Id)).toBe(
      true,
    );

    // Unknown status query param -> 400
    await request(app.getHttpServer())
      .get('/api/appointments?status=invalid_status')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    // Client/Agent cannot delete -> 403
    await request(app.getHttpServer())
      .delete(`/api/appointments/${prop2ApptId}`)
      .set('Authorization', `Bearer ${client2Token}`)
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/appointments/${prop2ApptId}`)
      .set('Authorization', `Bearer ${agent2Token}`)
      .expect(403);

    // Admin can delete -> 204
    await request(app.getHttpServer())
      .delete(`/api/appointments/${prop2ApptId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(204);

    await request(app.getHttpServer())
      .get(`/api/appointments/${prop2ApptId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });
});
