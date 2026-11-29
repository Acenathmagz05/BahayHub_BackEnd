import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import * as bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { ErrorCode, Role as RoleName, UserStatus } from '../src/common';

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

interface RoleItem {
  id: number;
  name: RoleName;
  description: string | null;
}

interface UserItem {
  id: number;
  roleId: number;
  role: RoleItem;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
  passwordHash?: unknown;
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

function getSetCookieHeaders(
  setCookieHeaders: string[] | string | undefined,
): string[] {
  if (Array.isArray(setCookieHeaders)) {
    return setCookieHeaders;
  }
  return setCookieHeaders ? [setCookieHeaders] : [];
}

function extractCookieValue(
  setCookieHeaders: string[] | string | undefined,
  name: string,
): string | undefined {
  for (const raw of getSetCookieHeaders(setCookieHeaders)) {
    const [pair] = raw.split(';');
    const eqIndex = pair.indexOf('=');
    if (eqIndex > 0 && pair.slice(0, eqIndex).trim() === name) {
      return pair.slice(eqIndex + 1).trim();
    }
  }
  return undefined;
}

describe('Users & Roles (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let throttlerStorage: ThrottlerStorageService;

  let adminId: number;
  let agentId: number;
  let clientId: number;

  let adminToken: string;
  let agentToken: string;
  let clientToken: string;
  let clientRefreshCookie: string;

  const password = 'Password123';
  const adminEmail = 'admin.users.e2e@example.com';
  const agentEmail = 'agent.users.e2e@example.com';
  const clientEmail = 'client.users.e2e@example.com';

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
      'TRUNCATE TABLE "refresh_tokens", "users" RESTART IDENTITY CASCADE',
    );

    const passwordHash = await bcrypt.hash(password, 12);

    const insertedAdmin = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Admin', 'User', $1, $2, '09170000001', 'active'
      FROM "roles" r WHERE r.name = 'admin'
      RETURNING id
      `,
      [adminEmail, passwordHash],
    )) as Array<{ id: string }>;
    adminId = Number(insertedAdmin[0].id);

    const insertedAgent = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Agent', 'User', $1, $2, '09170000002', 'active'
      FROM "roles" r WHERE r.name = 'agent'
      RETURNING id
      `,
      [agentEmail, passwordHash],
    )) as Array<{ id: string }>;
    agentId = Number(insertedAgent[0].id);

    const insertedClient = (await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Client', 'User', $1, $2, '09170000003', 'active'
      FROM "roles" r WHERE r.name = 'client'
      RETURNING id
      `,
      [clientEmail, passwordHash],
    )) as Array<{ id: string }>;
    clientId = Number(insertedClient[0].id);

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
    const extractedCookie = extractCookieValue(
      clientLoginRes.headers['set-cookie'],
      'refresh_token',
    );
    expect(extractedCookie).toBeDefined();
    clientRefreshCookie = extractedCookie as string;
  }, 30_000);

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await dataSource.query(
        'TRUNCATE TABLE "refresh_tokens", "users" RESTART IDENTITY CASCADE',
      );
    }
    await app?.close();
  });

  describe('GET /api/roles', () => {
    it('returns 401 when unauthenticated', async () => {
      await request(app.getHttpServer()).get('/api/roles').expect(401);
    });

    it('returns 403 for client and agent', async () => {
      const clientRes = await request(app.getHttpServer())
        .get('/api/roles')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(403);
      expect((clientRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.FORBIDDEN,
      );

      const agentRes = await request(app.getHttpServer())
        .get('/api/roles')
        .set('Authorization', `Bearer ${agentToken}`)
        .expect(403);
      expect((agentRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.FORBIDDEN,
      );
    });

    it('returns 200 with all roles for admin', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/roles')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const body = res.body as ApiSuccessBody<RoleItem[]>;
      expect(body.success).toBe(true);
      expect(body.data.length).toBeGreaterThanOrEqual(3);
      const names = body.data.map((r) => r.name);
      expect(names).toEqual(
        expect.arrayContaining([
          RoleName.ADMIN,
          RoleName.AGENT,
          RoleName.CLIENT,
        ]),
      );
      for (const role of body.data) {
        expect(typeof role.id).toBe('number');
        expect(typeof role.name).toBe('string');
        expect('description' in role).toBe(true);
      }
    });
  });

  describe('Admin-only Users endpoints authorization (403 for client and agent)', () => {
    it('forbids client and agent from GET, POST, GET/:id, PATCH/:id, DELETE/:id', async () => {
      for (const token of [clientToken, agentToken]) {
        await request(app.getHttpServer())
          .get('/api/users')
          .set('Authorization', `Bearer ${token}`)
          .expect(403);

        await request(app.getHttpServer())
          .post('/api/users')
          .set('Authorization', `Bearer ${token}`)
          .send({
            firstName: 'New',
            lastName: 'Agent',
            email: 'blocked.create@example.com',
            password: 'Password123',
            roleName: RoleName.AGENT,
          })
          .expect(403);

        await request(app.getHttpServer())
          .get(`/api/users/${clientId}`)
          .set('Authorization', `Bearer ${token}`)
          .expect(403);

        await request(app.getHttpServer())
          .patch(`/api/users/${clientId}`)
          .set('Authorization', `Bearer ${token}`)
          .send({ firstName: 'Blocked' })
          .expect(403);

        await request(app.getHttpServer())
          .delete(`/api/users/${clientId}`)
          .set('Authorization', `Bearer ${token}`)
          .expect(403);
      }
    });
  });

  describe('/api/users/me routes (declared before /api/users/:id)', () => {
    it('GET /api/users/me returns current user profile with role and no passwordHash', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/users/me')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(200);

      const body = res.body as ApiSuccessBody<UserItem>;
      expect(body.success).toBe(true);
      expect(body.data.id).toBe(clientId);
      expect(body.data.email).toBe(clientEmail);
      expect(body.data.role.name).toBe(RoleName.CLIENT);
      expect(body.data.passwordHash).toBeUndefined();
    });

    it('PATCH /api/users/me updates whitelisted fields and rejects role/email/status', async () => {
      const updateRes = await request(app.getHttpServer())
        .patch('/api/users/me')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          firstName: 'ClientUpdated',
          lastName: 'Dela Cruz',
          phone: '+639171234567',
        })
        .expect(200);

      const updateBody = updateRes.body as ApiSuccessBody<UserItem>;
      expect(updateBody.data.firstName).toBe('ClientUpdated');
      expect(updateBody.data.lastName).toBe('Dela Cruz');
      expect(updateBody.data.phone).toBe('+639171234567');
      expect(updateBody.data.passwordHash).toBeUndefined();

      for (const forbiddenBody of [
        { roleName: RoleName.ADMIN },
        { role: RoleName.ADMIN },
        { email: 'hacked@example.com' },
        { status: UserStatus.SUSPENDED },
      ]) {
        const errRes = await request(app.getHttpServer())
          .patch('/api/users/me')
          .set('Authorization', `Bearer ${clientToken}`)
          .send(forbiddenBody)
          .expect(400);
        expect((errRes.body as ApiErrorBody).error.code).toBe(
          ErrorCode.VALIDATION_ERROR,
        );
      }
    });

    it('PATCH /api/users/me/password validates inputs, revokes active refresh tokens, and allows login with new password', async () => {
      const wrongRes = await request(app.getHttpServer())
        .patch('/api/users/me/password')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          currentPassword: 'WrongPassword123',
          newPassword: 'NewPassword123',
        })
        .expect(401);
      expect((wrongRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.INVALID_CREDENTIALS,
      );

      const weakRes = await request(app.getHttpServer())
        .patch('/api/users/me/password')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          currentPassword: password,
          newPassword: 'weak',
        })
        .expect(400);
      expect((weakRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.VALIDATION_ERROR,
      );

      const newPassword = 'NewPassword123';
      const okRes = await request(app.getHttpServer())
        .patch('/api/users/me/password')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          currentPassword: password,
          newPassword,
        })
        .expect(200);
      expect(
        (okRes.body as ApiSuccessBody<{ passwordChanged: boolean }>).data,
      ).toEqual({ passwordChanged: true });

      const refreshRes = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', [`refresh_token=${clientRefreshCookie}`])
        .expect(401);
      expect((refreshRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.TOKEN_REVOKED,
      );

      const tokenRows = (await dataSource.query(
        'SELECT revoked_at FROM "refresh_tokens" WHERE user_id = $1',
        [clientId],
      )) as Array<{ revoked_at: Date | null }>;
      expect(tokenRows.length).toBeGreaterThanOrEqual(1);
      expect(tokenRows.every((row) => row.revoked_at !== null)).toBe(true);

      const newLoginRes = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: clientEmail, password: newPassword })
        .expect(200);
      clientToken = (newLoginRes.body as ApiSuccessBody<LoginData>).data
        .accessToken;
    });
  });

  describe('Admin Users CRUD, filtering, last-admin protection, and soft delete', () => {
    let createdAgentId: number;
    let secondAdminId: number;

    it('POST /api/users creates agent with lowercased email, validates roleName, and returns 409 on duplicate email', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          firstName: 'Maria',
          lastName: 'Niño',
          email: '  Maria.Agent@Example.com ',
          password: 'StrongPassword123',
          phone: '09181234567',
          roleName: RoleName.AGENT,
        })
        .expect(201);

      const body = res.body as ApiSuccessBody<UserItem>;
      expect(body.data.email).toBe('maria.agent@example.com');
      expect(body.data.role.name).toBe(RoleName.AGENT);
      expect(body.data.passwordHash).toBeUndefined();
      createdAgentId = body.data.id;

      const clientRoleRes = await request(app.getHttpServer())
        .post('/api/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          firstName: 'Bad',
          lastName: 'Role',
          email: 'bad.role@example.com',
          password: 'StrongPassword123',
          roleName: RoleName.CLIENT,
        })
        .expect(400);
      expect((clientRoleRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.VALIDATION_ERROR,
      );

      const dupRes = await request(app.getHttpServer())
        .post('/api/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          firstName: 'Maria',
          lastName: 'Dup',
          email: 'maria.agent@example.com',
          password: 'StrongPassword123',
          roleName: RoleName.AGENT,
        })
        .expect(409);
      expect((dupRes.body as ApiErrorBody).error.code).toBe(ErrorCode.CONFLICT);
    });

    it('GET /api/users supports pagination, role, status, and search filters, and rejects limit > 50', async () => {
      const listRes = await request(app.getHttpServer())
        .get('/api/users')
        .query({
          page: 1,
          limit: 10,
          role: RoleName.AGENT,
          status: UserStatus.ACTIVE,
          search: 'maria.agent',
        })
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const listBody = listRes.body as ApiSuccessBody<UserItem[]>;
      expect(listBody.success).toBe(true);
      expect(listBody.meta).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
      expect(listBody.data).toHaveLength(1);
      expect(listBody.data[0].id).toBe(createdAgentId);
      expect(listBody.data[0].passwordHash).toBeUndefined();

      const badLimitRes = await request(app.getHttpServer())
        .get('/api/users')
        .query({ limit: 51 })
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(400);
      expect((badLimitRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.VALIDATION_ERROR,
      );
    });

    it('GET /api/users/:id returns user or 404 when missing', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/users/${agentId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const body = res.body as ApiSuccessBody<UserItem>;
      expect(body.data.id).toBe(agentId);
      expect(body.data.passwordHash).toBeUndefined();

      const notFoundRes = await request(app.getHttpServer())
        .get('/api/users/999999')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
      expect((notFoundRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.NOT_FOUND,
      );
    });

    it('enforces last-active-admin protection on demote, suspend, deactivate, and delete, while allowing profile updates and 2nd admin changes', async () => {
      for (const payload of [
        { roleName: RoleName.AGENT },
        { status: UserStatus.SUSPENDED },
        { status: UserStatus.INACTIVE },
      ]) {
        const res = await request(app.getHttpServer())
          .patch(`/api/users/${adminId}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send(payload)
          .expect(409);
        expect((res.body as ApiErrorBody).error.code).toBe(ErrorCode.CONFLICT);
      }

      const deleteLastRes = await request(app.getHttpServer())
        .delete(`/api/users/${adminId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(409);
      expect((deleteLastRes.body as ApiErrorBody).error.code).toBe(
        ErrorCode.CONFLICT,
      );

      const profileOkRes = await request(app.getHttpServer())
        .patch(`/api/users/${adminId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ firstName: 'PrimaryAdmin' })
        .expect(200);
      expect(
        (profileOkRes.body as ApiSuccessBody<UserItem>).data.firstName,
      ).toBe('PrimaryAdmin');

      const secondAdminRes = await request(app.getHttpServer())
        .post('/api/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          firstName: 'Second',
          lastName: 'Admin',
          email: 'second.admin@example.com',
          password: 'StrongPassword123',
          roleName: RoleName.ADMIN,
        })
        .expect(201);
      secondAdminId = (secondAdminRes.body as ApiSuccessBody<UserItem>).data.id;

      const suspendSecondRes = await request(app.getHttpServer())
        .patch(`/api/users/${secondAdminId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: UserStatus.SUSPENDED })
        .expect(200);
      expect(
        (suspendSecondRes.body as ApiSuccessBody<UserItem>).data.status,
      ).toBe(UserStatus.SUSPENDED);

      await request(app.getHttpServer())
        .patch(`/api/users/${secondAdminId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: UserStatus.ACTIVE })
        .expect(200);

      const demoteSecondRes = await request(app.getHttpServer())
        .patch(`/api/users/${secondAdminId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ roleName: RoleName.AGENT })
        .expect(200);
      expect(
        (demoteSecondRes.body as ApiSuccessBody<UserItem>).data.role.name,
      ).toBe(RoleName.AGENT);

      await request(app.getHttpServer())
        .patch(`/api/users/${secondAdminId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ roleName: RoleName.ADMIN })
        .expect(200);

      await request(app.getHttpServer())
        .delete(`/api/users/${secondAdminId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(204);
    });

    it('DELETE /api/users/:id soft-deletes user, revokes active refresh tokens, hides from list/detail, and returns 404 on second delete', async () => {
      await request(app.getHttpServer())
        .delete(`/api/users/${clientId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(204);

      const tokenRows = (await dataSource.query(
        'SELECT revoked_at FROM "refresh_tokens" WHERE user_id = $1',
        [clientId],
      )) as Array<{ revoked_at: Date | null }>;
      expect(tokenRows.length).toBeGreaterThanOrEqual(1);
      expect(tokenRows.every((row) => row.revoked_at !== null)).toBe(true);

      await request(app.getHttpServer())
        .get(`/api/users/${clientId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);

      const listRes = await request(app.getHttpServer())
        .get('/api/users')
        .query({ search: clientEmail })
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect((listRes.body as ApiSuccessBody<UserItem[]>).data).toHaveLength(0);

      await request(app.getHttpServer())
        .delete(`/api/users/${clientId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });
  });
});
