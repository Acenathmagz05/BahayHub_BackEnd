import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import * as bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AdminStatsResponseDto } from '../src/admin/dto/admin-stats-response.dto';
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

describe('Admin (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let throttlerStorage: ThrottlerStorageService;

  let adminToken: string;
  let agentToken: string;
  let clientToken: string;

  const password = 'Password123';
  const adminEmail = 'admin.stats.e2e@example.com';
  const agent1Email = 'agent1.stats.e2e@example.com';
  const agent2Email = 'agent2.stats.e2e@example.com';
  const client1Email = 'client1.stats.e2e@example.com';
  const client2Email = 'client2.stats.e2e@example.com';
  const deletedClientEmail = 'deleted.client.stats.e2e@example.com';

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
      'TRUNCATE TABLE "reservations_logs", "appointments", "inquiry_messages", "inquiries", "favorites", "property_amenities", "properties", "addresses", "amenities", "property_types", "refresh_tokens", "users" RESTART IDENTITY CASCADE',
    );

    const passwordHash = await bcrypt.hash(password, 12);

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Admin', 'Stats', $1, $2, '09170000051', 'active'
      FROM "roles" r WHERE r.name = 'admin'
      `,
      [adminEmail, passwordHash],
    );

    const insertedAgent1 = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Agent', 'One', $1, $2, '09170000052', 'active'
      FROM "roles" r WHERE r.name = 'agent'
      RETURNING id
      `,
      [agent1Email, passwordHash],
    )) as Array<{ id: string }>;
    const agent1Id = Number(insertedAgent1[0].id);

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Agent', 'Two', $1, $2, '09170000053', 'inactive'
      FROM "roles" r WHERE r.name = 'agent'
      `,
      [agent2Email, passwordHash],
    );

    const insertedClient1 = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Client', 'One', $1, $2, '09170000054', 'active'
      FROM "roles" r WHERE r.name = 'client'
      RETURNING id
      `,
      [client1Email, passwordHash],
    )) as Array<{ id: string }>;
    const client1Id = Number(insertedClient1[0].id);

    const insertedClient2 = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Client', 'Two', $1, $2, '09170000055', 'suspended'
      FROM "roles" r WHERE r.name = 'client'
      RETURNING id
      `,
      [client2Email, passwordHash],
    )) as Array<{ id: string }>;
    const client2Id = Number(insertedClient2[0].id);

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status", "deleted_at")
      SELECT r.id, 'Deleted', 'Client', $1, $2, '09170000056', 'active', NOW()
      FROM "roles" r WHERE r.name = 'client'
      `,
      [deletedClientEmail, passwordHash],
    );

    const insertedType = (await dataSource.query(
      `INSERT INTO "property_types" ("name") VALUES ('House and Lot') RETURNING id`,
    )) as Array<{ id: string }>;
    const typeId = Number(insertedType[0].id);

    const insertProperty = async (
      street: string,
      status: string,
      deletedAt: string | null = null,
    ): Promise<number> => {
      const addr = (await dataSource.query(
        `INSERT INTO "addresses" ("street", "barangay") VALUES ($1, 'Libertad') RETURNING id`,
        [street],
      )) as Array<{ id: string }>;
      const prop = (await dataSource.query(
        `
        INSERT INTO "properties"
          ("agent_id", "type_id", "address_id", "title", "description", "price", "listing_type", "status", "deleted_at")
        VALUES
          ($1, $2, $3, $4, 'Test property description', 3500000, 'sale', $5, $6)
        RETURNING id
        `,
        [agent1Id, typeId, Number(addr[0].id), `Property ${street}`, status, deletedAt],
      )) as Array<{ id: string }>;
      return Number(prop[0].id);
    };

    const availableProp1Id = await insertProperty('101 Oak St', 'available');
    const availableProp2Id = await insertProperty('102 Pine St', 'available');
    const reservedPropId = await insertProperty('103 Maple St', 'reserved');
    await insertProperty('104 Cedar St', 'sold');
    await insertProperty(
      '105 Deleted St',
      'available',
      new Date().toISOString(),
    );

    await dataSource.query(
      `
      INSERT INTO "inquiries" ("property_id", "client_id", "message", "status")
      VALUES
        ($1, $2, 'Is this property still available?', 'new'),
        ($3, $2, 'Can we schedule a viewing soon?', 'replied')
      `,
      [availableProp1Id, client1Id, availableProp2Id],
    );

    await dataSource.query(
      `
      INSERT INTO "appointments" ("property_id", "client_id", "status_id", "scheduled_at")
      VALUES
        ($1, $2, 1, '2026-12-10T02:00:00.000Z'),
        ($1, $2, 2, '2026-12-10T03:00:00.000Z'),
        ($3, $2, 4, '2026-12-10T04:00:00.000Z')
      `,
      [availableProp1Id, client1Id, availableProp2Id],
    );

    await dataSource.query(
      `
      INSERT INTO "reservations_logs" ("property_id", "client_id", "status", "decided_by", "decided_at", "expires_at")
      VALUES
        ($1, $3, 'pending', NULL, NULL, NOW() + interval '3 days'),
        ($1, $4, 'pending', NULL, NULL, NOW() + interval '3 days'),
        ($2, $3, 'confirmed', (SELECT "agent_id" FROM "properties" WHERE "id" = $2), NOW(), NOW() + interval '3 days'),
        ($5, $4, 'cancelled', NULL, NULL, NOW() + interval '3 days')
      `,
      [availableProp1Id, reservedPropId, client1Id, client2Id, availableProp2Id],
    );

    const login = async (email: string): Promise<string> => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password })
        .expect(200);
      return (res.body as ApiSuccessBody<LoginData>).data.accessToken;
    };

    adminToken = await login(adminEmail);
    agentToken = await login(agent1Email);
    clientToken = await login(client1Email);
  }, 30_000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/admin/stats')
      .expect(401);

    const body = res.body as ApiErrorBody;
    expect(body.success).toBe(false);
    expect(body.error.code).toBe(ErrorCode.UNAUTHORIZED);
  });

  it('returns 403 for client role', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${clientToken}`)
      .expect(403);

    const body = res.body as ApiErrorBody;
    expect(body.success).toBe(false);
    expect(body.error.code).toBe(ErrorCode.FORBIDDEN);
  });

  it('returns 403 for agent role', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${agentToken}`)
      .expect(403);

    const body = res.body as ApiErrorBody;
    expect(body.success).toBe(false);
    expect(body.error.code).toBe(ErrorCode.FORBIDDEN);
  });

  it('returns 200 with accurate numeric totals, zero-filled statuses, soft-deleted exclusions, and reservations by status', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const body = res.body as ApiSuccessBody<AdminStatsResponseDto>;
    expect(body.success).toBe(true);
    expect(body.data).toEqual({
      users: {
        total: 5,
        byRole: {
          admin: 1,
          agent: 2,
          client: 2,
        },
        byStatus: {
          active: 3,
          inactive: 1,
          suspended: 1,
        },
      },
      properties: {
        total: 4,
        byStatus: {
          available: 2,
          reserved: 1,
          sold: 1,
          rented: 0,
        },
      },
      inquiries: {
        total: 2,
        byStatus: {
          new: 1,
          read: 0,
          replied: 1,
          closed: 0,
        },
      },
      appointments: {
        total: 3,
        byStatus: {
          pending: 1,
          confirmed: 1,
          cancelled: 0,
          completed: 1,
        },
      },
      reservations: {
        total: 4,
        byStatus: {
          pending: 2,
          confirmed: 1,
          declined: 0,
          cancelled: 1,
          expired: 0,
        },
      },
    });

    expect(typeof body.data.users.total).toBe('number');
    expect(typeof body.data.properties.byStatus.rented).toBe('number');
    expect(typeof body.data.inquiries.byStatus.read).toBe('number');
    expect(typeof body.data.appointments.byStatus.cancelled).toBe('number');
    expect(typeof body.data.reservations.byStatus.expired).toBe('number');
  });
});
