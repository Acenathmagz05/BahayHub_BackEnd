/**
 * Items 6 and 21 / evaluation: sensitive agent and buyer data never appears in
 * public (signed-out) responses. Loads the full demo seed, then scans every
 * public listing, agent, development and review response for forbidden keys.
 */
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { runSeed } from '../src/database/seeds/seed-runner';

const FORBIDDEN_KEYS = [
  'email',
  'phone',
  'passwordHash',
  'prcLicenseNo',
  'licenseNumber',
  'licenseNo',
  'tin',
  'idNumber',
  'idType',
  'documents',
  'documentUrl',
  'publicId',
  'supervisingBroker',
  'clientEmail',
];

function forbiddenKeysIn(value: unknown, path = '$'): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => forbiddenKeysIn(item, `${path}[${index}]`));
  }
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => [
      ...(FORBIDDEN_KEYS.includes(key) ? [`${path}.${key}`] : []),
      ...forbiddenKeysIn(child, `${path}.${key}`),
    ]);
  }
  return [];
}

function configureTestDatabaseEnv(): string {
  dotenv.config({ quiet: true });
  const testDbUrl = process.env.DATABASE_URL_TEST;
  if (!testDbUrl) throw new Error('DATABASE_URL_TEST must be defined for e2e tests');
  const dbName = new URL(testDbUrl).pathname.replace(/^\//, '');
  if (!/_test$/i.test(dbName)) {
    throw new Error(`Refusing to run e2e tests: database name "${dbName}" must end with "_test"`);
  }
  process.env.NODE_ENV = 'test';
  process.env.TRUST_PROXY_HOPS ??= '0';
  process.env.DATABASE_URL = testDbUrl;
  process.env.JWT_ACCESS_SECRET ??= 'test-access-secret-must-be-at-least-32-chars';
  process.env.JWT_REFRESH_SECRET ??= 'test-refresh-secret-must-be-at-least-32-chars';
  process.env.COOKIE_SAME_SITE = 'lax';
  process.env.CORS_ORIGIN ??= 'http://localhost:5173';
  process.env.CLOUDINARY_CLOUD_NAME ??= 'test-cloud';
  process.env.CLOUDINARY_API_KEY ??= 'test-api-key';
  process.env.CLOUDINARY_API_SECRET ??= 'test-api-secret';
  return testDbUrl;
}

describe('Public responses do not leak sensitive data (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  beforeAll(async () => {
    const testDbUrl = configureTestDatabaseEnv();
    const migrationDs = new DataSource({
      type: 'postgres',
      url: testDbUrl,
      synchronize: false,
      migrations: ['src/database/migrations/*.ts'],
      migrationsTransactionMode: 'each',
    });
    await migrationDs.initialize();
    await migrationDs.runMigrations();
    await runSeed(
      (sql, params) => migrationDs.query(sql, params),
      (plain) => bcrypt.hash(plain, 4),
    );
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
  });

  afterAll(async () => {
    await app?.close();
  });

  const publicGet = async (path: string): Promise<unknown> => {
    const res = await request(app.getHttpServer()).get(path).expect(200);
    return (res.body as { data: unknown }).data;
  };

  it('seed has agents with license numbers, TINs and documents to leak', async () => {
    const [row] = (await dataSource.query(
      `SELECT COUNT(*)::int AS "n" FROM "agent_credentials" WHERE "tin" IS NOT NULL`,
    )) as Array<{ n: number }>;
    expect(row.n).toBeGreaterThan(0);
  });

  it('listings (list and detail) expose no contact or license data', async () => {
    const list = (await publicGet('/api/properties?limit=50')) as Array<{ slug: string }>;
    expect(list.length).toBeGreaterThan(0);
    expect(forbiddenKeysIn(list)).toEqual([]);
    const detail = await publicGet(`/api/properties/${list[0].slug}`);
    expect(forbiddenKeysIn(detail)).toEqual([]);
  });

  it('agent directory and agent profile expose no contact or license data', async () => {
    const agents = (await publicGet('/api/agents')) as Array<{ id: number; slug: string }>;
    expect(agents.length).toBeGreaterThan(0);
    expect(forbiddenKeysIn(agents)).toEqual([]);
    for (const agent of agents) {
      const profile = await publicGet(`/api/agents/${agent.slug}`);
      expect(forbiddenKeysIn(profile)).toEqual([]);
      const reviews = await publicGet(`/api/agents/${agent.id}/reviews`);
      expect(forbiddenKeysIn(reviews)).toEqual([]);
    }
  });

  it('developments, stats and locations expose no personal data', async () => {
    for (const path of [
      '/api/developments',
      '/api/properties/stats',
      '/api/properties/locations',
    ]) {
      expect(forbiddenKeysIn(await publicGet(path))).toEqual([]);
    }
  });

  it('verification routes refuse signed-out callers', async () => {
    await request(app.getHttpServer()).get('/api/verification/agents').expect(401);
    await request(app.getHttpServer()).get('/api/verification/agent/me').expect(401);
  });
});
