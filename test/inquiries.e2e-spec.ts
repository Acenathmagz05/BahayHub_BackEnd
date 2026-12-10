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

interface InquiryItem {
  id: number;
  propertyId: number;
  clientId: number;
  message: string;
  status: string;
  createdAt: string;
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

interface InquiryMessageItem {
  id: number;
  inquiryId: number;
  senderId: number;
  message: string;
  createdAt: string;
  sender?: {
    id: number;
    firstName: string;
    lastName: string;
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

describe('Inquiries (e2e)', () => {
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
  const adminEmail = 'admin.inquiries.e2e@example.com';
  const agent1Email = 'agent1.inquiries.e2e@example.com';
  const agent2Email = 'agent2.inquiries.e2e@example.com';
  const client1Email = 'client1.inquiries.e2e@example.com';
  const client2Email = 'client2.inquiries.e2e@example.com';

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
      'TRUNCATE TABLE "inquiry_messages", "inquiries", "appointments", "reservations_logs", "favorites", "property_amenities", "properties", "addresses", "amenities", "property_types", "refresh_tokens", "users" RESTART IDENTITY CASCADE',
    );

    const passwordHash = await bcrypt.hash(password, 12);

    await dataSource.query(
      `
      INSERT INTO "users" ("role_id", "first_name", "last_name", "email", "password_hash", "phone", "status")
      SELECT r.id, 'Admin', 'Inq', $1, $2, '09170000041', 'active'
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
      VALUES ($1, $2, $3, 'Ampayon Condo Unit', 'Nice condo', 2000000, 'sale', 'available')
      RETURNING id
      `,
      [agent2Id, typeId, Number(addr2[0].id)],
    )) as Array<{ id: string }>;
    property2Id = Number(prop2[0].id);

    const propDeleted = (await dataSource.query(
      `
      INSERT INTO "properties" ("agent_id", "type_id", "address_id", "title", "description", "price", "listing_type", "status", "deleted_at")
      VALUES ($1, $2, $3, 'Deleted Property', 'Soft deleted', 1500000, 'sale', 'available', now())
      RETURNING id
      `,
      [agent1Id, typeId, Number(addr3[0].id)],
    )) as Array<{ id: string }>;
    softDeletedPropertyId = Number(propDeleted[0].id);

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
  });

  beforeEach(async () => {
    throttlerStorage.storage.clear();
    (
      throttlerStorage as unknown as {
        hitExpirations?: Map<unknown, unknown>;
      }
    ).hitExpirations?.clear();
    await dataSource.query(
      'TRUNCATE TABLE "inquiry_messages", "inquiries" RESTART IDENTITY CASCADE',
    );
  });

  it('POST /api/properties/:id/inquiries strips HTML tags, rejects short post-strip messages with 400, and enforces client role + 404 on soft-deleted property', async () => {
    // HTML tags stripped -> "hi" (2 chars < 10) -> 400 VALIDATION_ERROR
    const shortRes = await request(app.getHttpServer())
      .post(`/api/properties/${property1Id}/inquiries`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ message: '<script></script><b>hi</b>' })
      .expect(400);

    expect((shortRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.VALIDATION_ERROR,
    );

    // Agent cannot create inquiry
    await request(app.getHttpServer())
      .post(`/api/properties/${property1Id}/inquiries`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ message: 'Valid inquiry message from agent should fail' })
      .expect(403);

    // Soft-deleted property returns 404
    const deletedRes = await request(app.getHttpServer())
      .post(`/api/properties/${softDeletedPropertyId}/inquiries`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ message: 'Is this soft-deleted property still available?' })
      .expect(404);

    expect((deletedRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.NOT_FOUND,
    );

    // Valid message with HTML tags gets stripped & trimmed
    const createdRes = await request(app.getHttpServer())
      .post(`/api/properties/${property1Id}/inquiries`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({
        message: '  <p>Hello, is this house in Libertad still available?</p>  ',
      })
      .expect(201);

    const created = (createdRes.body as ApiSuccessBody<InquiryItem>).data;
    expect(created.status).toBe('new');
    expect(created.message).toBe(
      'Hello, is this house in Libertad still available?',
    );
  });

  it('GET /api/inquiries scopes by role and supports status + propertyId filters', async () => {
    await request(app.getHttpServer())
      .post(`/api/properties/${property1Id}/inquiries`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ message: 'Client 1 inquiry on property 1' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/properties/${property2Id}/inquiries`)
      .set('Authorization', `Bearer ${client2Token}`)
      .send({ message: 'Client 2 inquiry on property 2' })
      .expect(201);

    const client1List = await request(app.getHttpServer())
      .get('/api/inquiries')
      .set('Authorization', `Bearer ${client1Token}`)
      .expect(200);
    expect((client1List.body as ApiSuccessBody<InquiryItem[]>).data).toHaveLength(
      1,
    );

    const agent1List = await request(app.getHttpServer())
      .get('/api/inquiries')
      .set('Authorization', `Bearer ${agent1Token}`)
      .expect(200);
    expect((agent1List.body as ApiSuccessBody<InquiryItem[]>).data).toHaveLength(
      1,
    );

    const adminList = await request(app.getHttpServer())
      .get(`/api/inquiries?status=new&propertyId=${property2Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const adminBody = adminList.body as ApiSuccessBody<InquiryItem[]>;
    expect(adminBody.data).toHaveLength(1);
    expect(adminBody.data[0].propertyId).toBe(property2Id);
  });

  it('handles messages: HTML stripping 400, 403/404 ownership, chronological order, auto-replied on first agent reply, and 409 on closed inquiry', async () => {
    const createdRes = await request(app.getHttpServer())
      .post(`/api/properties/${property1Id}/inquiries`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ message: 'Client 1 asking about Libertad house.' })
      .expect(201);
    const inquiryId = (createdRes.body as ApiSuccessBody<InquiryItem>).data.id;

    // Unrelated client & unrelated agent -> 403
    await request(app.getHttpServer())
      .get(`/api/inquiries/${inquiryId}`)
      .set('Authorization', `Bearer ${client2Token}`)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/inquiries/${inquiryId}/messages`)
      .set('Authorization', `Bearer ${agent2Token}`)
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/inquiries/${inquiryId}/messages`)
      .set('Authorization', `Bearer ${client2Token}`)
      .send({ message: 'Unauthorized reply' })
      .expect(403);

    // Missing inquiry -> 404
    await request(app.getHttpServer())
      .get('/api/inquiries/999999')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    // Empty message after HTML stripping -> 400 VALIDATION_ERROR
    const emptyMsgRes = await request(app.getHttpServer())
      .post(`/api/inquiries/${inquiryId}/messages`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ message: '<div>   </div>' })
      .expect(400);
    expect((emptyMsgRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.VALIDATION_ERROR,
    );

    // Client follow-up message keeps status 'new'
    await request(app.getHttpServer())
      .post(`/api/inquiries/${inquiryId}/messages`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ message: '<i>Also, is parking included?</i>' })
      .expect(201);

    const afterClientMsg = await request(app.getHttpServer())
      .get(`/api/inquiries/${inquiryId}`)
      .set('Authorization', `Bearer ${client1Token}`)
      .expect(200);
    expect((afterClientMsg.body as ApiSuccessBody<InquiryItem>).data.status).toBe(
      'new',
    );

    // First agent message auto-transitions inquiry to 'replied'
    await request(app.getHttpServer())
      .post(`/api/inquiries/${inquiryId}/messages`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ message: '<b>Yes, 2-car garage is included.</b>' })
      .expect(201);

    const afterAgentMsg = await request(app.getHttpServer())
      .get(`/api/inquiries/${inquiryId}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .expect(200);
    expect((afterAgentMsg.body as ApiSuccessBody<InquiryItem>).data.status).toBe(
      'replied',
    );

    // Messages returned chronologically
    const messagesRes = await request(app.getHttpServer())
      .get(`/api/inquiries/${inquiryId}/messages`)
      .set('Authorization', `Bearer ${client1Token}`)
      .expect(200);
    const messages = (
      messagesRes.body as ApiSuccessBody<InquiryMessageItem[]>
    ).data;
    expect(messages).toHaveLength(2);
    expect(messages[0].message).toBe('Also, is parking included?');
    expect(messages[1].message).toBe('Yes, 2-car garage is included.');

    // Close inquiry then verify reply is rejected with 409 INVALID_STATUS_TRANSITION
    await request(app.getHttpServer())
      .patch(`/api/inquiries/${inquiryId}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'closed' })
      .expect(200);

    const closedReplyRes = await request(app.getHttpServer())
      .post(`/api/inquiries/${inquiryId}/messages`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ message: 'Trying to reply after closed' })
      .expect(409);
    expect((closedReplyRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.INVALID_STATUS_TRANSITION,
    );
  });

  it('PATCH /api/inquiries/:id enforces DTO values, ownership 403, and all allowed/disallowed transitions', async () => {
    const createInquiry = async (): Promise<number> => {
      const res = await request(app.getHttpServer())
        .post(`/api/properties/${property1Id}/inquiries`)
        .set('Authorization', `Bearer ${client1Token}`)
        .send({ message: 'Testing inquiry status transitions.' })
        .expect(201);
      return (res.body as ApiSuccessBody<InquiryItem>).data.id;
    };

    const id1 = await createInquiry();

    // Reject 'new' and 'replied' with 400 VALIDATION_ERROR
    const newRes = await request(app.getHttpServer())
      .patch(`/api/inquiries/${id1}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'new' })
      .expect(400);
    expect((newRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.VALIDATION_ERROR,
    );

    const repliedRes = await request(app.getHttpServer())
      .patch(`/api/inquiries/${id1}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'replied' })
      .expect(400);
    expect((repliedRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.VALIDATION_ERROR,
    );

    // Client and non-owner agent -> 403
    await request(app.getHttpServer())
      .patch(`/api/inquiries/${id1}`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ status: 'read' })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/inquiries/${id1}`)
      .set('Authorization', `Bearer ${agent2Token}`)
      .send({ status: 'read' })
      .expect(403);

    // new -> read (allowed)
    const readRes = await request(app.getHttpServer())
      .patch(`/api/inquiries/${id1}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'read' })
      .expect(200);
    expect((readRes.body as ApiSuccessBody<InquiryItem>).data.status).toBe(
      'read',
    );

    // read -> read (disallowed 409)
    const readAgainRes = await request(app.getHttpServer())
      .patch(`/api/inquiries/${id1}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'read' })
      .expect(409);
    expect((readAgainRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.INVALID_STATUS_TRANSITION,
    );

    // read -> closed (allowed)
    const closedRes = await request(app.getHttpServer())
      .patch(`/api/inquiries/${id1}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ status: 'closed' })
      .expect(200);
    expect((closedRes.body as ApiSuccessBody<InquiryItem>).data.status).toBe(
      'closed',
    );

    // closed -> read / closed (disallowed 409)
    const closedToReadRes = await request(app.getHttpServer())
      .patch(`/api/inquiries/${id1}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'read' })
      .expect(409);
    expect((closedToReadRes.body as ApiErrorBody).error.code).toBe(
      ErrorCode.INVALID_STATUS_TRANSITION,
    );

    // new -> closed (allowed)
    const id2 = await createInquiry();
    const newToClosedRes = await request(app.getHttpServer())
      .patch(`/api/inquiries/${id2}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'closed' })
      .expect(200);
    expect(
      (newToClosedRes.body as ApiSuccessBody<InquiryItem>).data.status,
    ).toBe('closed');
  });

  it('DELETE /api/inquiries/:id allows Admin 204 delete and rejects client/agent with 403', async () => {
    const createdRes = await request(app.getHttpServer())
      .post(`/api/properties/${property1Id}/inquiries`)
      .set('Authorization', `Bearer ${client1Token}`)
      .send({ message: 'Inquiry to be deleted by admin.' })
      .expect(201);
    const inquiryId = (createdRes.body as ApiSuccessBody<InquiryItem>).data.id;

    await request(app.getHttpServer())
      .delete(`/api/inquiries/${inquiryId}`)
      .set('Authorization', `Bearer ${client1Token}`)
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/inquiries/${inquiryId}`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/inquiries/${inquiryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(204);

    await request(app.getHttpServer())
      .get(`/api/inquiries/${inquiryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/inquiries/${inquiryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });
});
