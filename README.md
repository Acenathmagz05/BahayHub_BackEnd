# BahayHub API

REST API for **BahayHub**, a Butuan City real estate platform: listings for sale and rent,
search filters, saved homes, inquiries, viewing appointments, reservation requests, agent
applications and verification, messaging with live notifications, offers, and display-only
deal records for the payment log and commission screens.

- Front-end: [balay-hub](https://github.com/daijoubu-desuka/balay-hub) (Nuxt 3), live at https://balay-hub.vercel.app/balay-hub/
- Stack: NestJS 12, TypeORM, PostgreSQL 15+, JWT (access + rotating refresh), Cloudinary, Swagger, Render
- **No payment is processed anywhere.** Reservations and payment records are logs only.

| What | Where |
| --- | --- |
| Swagger UI | `/api/docs` |
| Health check | `GET /api/health` |
| All routes | [docs/API_ROUTES.md](docs/API_ROUTES.md) |
| Front-end integration guide | [docs/FRONTEND_INTEGRATION.md](docs/FRONTEND_INTEGRATION.md) |
| Gap matrix (front-end vs API) | [docs/GAP_MATRIX.md](docs/GAP_MATRIX.md) |
| Database (DBML) | [docs/bahayhub.dbml](docs/bahayhub.dbml) |
| What changed and why | [CHANGELOG.md](CHANGELOG.md) |
| Open decisions | [docs/DECISIONS.md](docs/DECISIONS.md) |

## Run locally

Requirements: Node.js 20.11+ (22 recommended), PostgreSQL 15+, a Cloudinary account (free).

```bash
npm install
cp .env.example .env          # then fill DATABASE_URL, JWT secrets, Cloudinary keys
npm run migration:run         # creates / upgrades every table
npm run seed                  # demo data (safe to run again)
npm run start:dev             # http://localhost:4000/api, Swagger at /api/docs
```

### Demo accounts (seeded)

| Role | Email | Password |
| --- | --- | --- |
| Client | `client@bahayhub.test` | `client123` |
| Agent | `agent@bahayhub.test` | `agent123` |
| Admin | `admin@bahayhub.test` | `admin123` |

The team members are seeded as agents (`anthony.adlawon@`, `daniel.bantillo@`,
`ace.magbanua@`, `johnmark.lugsanay@` `bahayhub.test`, password `SEED_DEFAULT_PASSWORD`,
default `bahayhub123`). To make one of them the admin, edit `TEAM` at the top of
`src/database/seeds/seed-runner.ts`.

The seed loads the front-end's 18 sample listings, 3 new-development projects, agent
applications (verified, pending and rejected), buyer ID checks, viewings, inquiries,
6 reservation requests (2 pending, 1 confirmed, 1 declined, 1 cancelled, 1 expired),
offers, 8 payment records, reviews and 3 conversations. Listing photos are Unsplash
placeholders, captioned as such.

### Tests

```bash
npm test                      # unit tests
npm run test:e2e              # needs DATABASE_URL_TEST (database name must end in _test)
```

End-to-end flow against a running, freshly seeded API (all three logins, 3-step agent
sign-up with documents, approval, listing review, filters, viewings, offers, reservations,
payment records, messages):

```bash
npx newman run "postman/BahayHub Integration Flow.postman_collection.json" \
  -e "postman/BahayHub Local.postman_environment.json" --working-dir postman
```

Use `postman/BahayHub Render.postman_environment.json` for the deployed API. The agent sign-up
step uploads the sample files in `postman/fixtures/` to Cloudinary, so real Cloudinary keys are needed.

## Deploy to Render

`render.yaml` defines the web service and a free PostgreSQL database.

1. Render Dashboard → **New → Blueprint** → choose this repository.
   If the team's existing service (`bahayhub-backend-zj5f`) should be kept instead, open it →
   **Settings** and set Build Command `npm run render:build`, Start Command `npm run render:start`,
   Health Check Path `/api/health`, then add the environment variables below.
2. Fill the values marked `sync: false`: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`,
   `CLOUDINARY_API_SECRET`, `SEED_DEFAULT_PASSWORD`.
3. Deploy. The build runs `npm ci --include=dev && npm run build`. Each boot runs the
   migrations, then the seed when `SEED_ON_DEPLOY=true`, then the server.
4. Open `https://<service>.onrender.com/api/health`. It returns `{ "status": "ok", "database": "up" }`.
5. After the first successful deploy, set `SEED_ON_DEPLOY=false` (optional; the seed is idempotent).
6. Give the front-end team the API URL (`https://<service>.onrender.com/api`).

Free tier notes:

- Pre-deploy commands are only available on paid services, so migrations run at start-up.
- A free web service sleeps after 15 minutes without traffic; the first request takes
  about a minute. The front-end should call `/api/health` first and show a loading state
  (see the integration guide). An uptime monitor that pings `/api/health` every 10 minutes
  keeps it awake during a demo.
- A free Render PostgreSQL database expires 30 days after creation. Recreate it (and
  redeploy with `SEED_ON_DEPLOY=true`) or upgrade it before the final demo.

### Cross-site sign-in (Vercel front-end, Render API)

The front-end and the API are on different sites, so:

- `CORS_ORIGIN` must list `https://balay-hub.vercel.app` (no path, no trailing slash).
  One `*` is allowed for preview builds: `https://balay-hub-*.vercel.app`.
- `COOKIE_SAME_SITE=none` and `NODE_ENV=production`: the refresh cookie is sent as
  `SameSite=None; Secure; HttpOnly; Path=/api/auth`.
- The front-end must send `credentials: 'include'` on `/auth/login`, `/auth/refresh` and `/auth/logout`.
- If a browser blocks third-party cookies (Safari, some Chrome settings), set
  `REFRESH_TOKEN_TRANSPORT=body`: login and refresh then return `refreshToken` in the JSON
  body and `POST /auth/refresh` accepts `{ "refreshToken": "..." }`.

## Environment variables

| Name | Required | Example | Notes |
| --- | --- | --- | --- |
| `NODE_ENV` | yes | `production` | `development`, `production`, `test` |
| `PORT` | no | `4000` | Render sets it |
| `TRUST_PROXY_HOPS` | Render | `1` | Real client IP for rate limits |
| `DATABASE_URL` | yes | `postgresql://...` | |
| `JWT_ACCESS_SECRET` | yes | 32+ characters | |
| `JWT_REFRESH_SECRET` | yes | 32+ characters | Must differ from the access secret |
| `COOKIE_SAME_SITE` | yes | `none` | `none` only allowed with `NODE_ENV=production` |
| `REFRESH_TOKEN_TRANSPORT` | no | `cookie` | `cookie` or `body` |
| `CORS_ORIGIN` | yes | `https://balay-hub.vercel.app,http://localhost:3000` | Comma-separated |
| `CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET` | yes | | Photos and private documents |
| `COMMISSION_RATE` | no | `0.1` | Display-only commission |
| `RESERVATION_HOLD_DAYS` | no | `3` | Pending request lifetime |
| `SEED_DEFAULT_PASSWORD` | no | `bahayhub123` | Non-demo seeded accounts |
| `SEED_ON_DEPLOY` | no | `false` | Render: seed on boot |

## Project layout

```
src/
  main.ts              Helmet, CORS, cookie parser, Swagger, global prefix /api
  app.module.ts        modules, global guards (throttle, JWT, roles), pipe, filter, interceptor
  config/              env validation (Joi), CORS origin matching
  common/              decorators, guards, filters, interceptors, pipes, utils
  database/            data-source, migrations/, seeds/
  auth/                register (client or agent), login, refresh, logout, forgot-password
  users/ roles/        profiles, photo, admin user management, admin password reset
  properties/          listings, search filters, stats, locations, listing review
  property-images/     listing photos (Cloudinary)
  property-types/ amenities/ meta/   catalogs
  favorites/ inquiries/              saved homes, inquiries + request routing
  appointment-statuses/ appointments/   viewings, time slots
  reservations/        reservation requests (reservations_logs)
  developments/        new-development projects
  agents/ reviews/     public agent directory, client reviews
  verification/        agent applications + documents, buyer ID checks (private files)
  messages/            conversations and messages
  notifications/       notifications + live event stream (server-sent events)
  offers/              price offers
  deals/               payment records and commission summary (display only)
  activity/            admin activity log
  admin/               dashboard statistics and analytics
  health/              GET /api/health
  storage/             Cloudinary
test/                  e2e specs (Supertest) and unit-test helpers
postman/               Postman collection and environments
docs/                  routes, integration guide, gap matrix, DBML, decisions
```

## Conventions

- JSON in camelCase; database columns in snake_case; routes under `/api`.
- Success: `{ "success": true, "data": ..., "meta": { "page", "limit", "total", "totalPages" } }`.
- Error: `{ "success": false, "error": { "statusCode", "code", "message", "details": [{ "field", "message" }], "path", "timestamp" } }`.
- Migrations only (`synchronize` is off). Each migration runs in its own transaction.
- Sensitive agent data (license number, TIN, documents) and buyer ID data are returned only
  to the owner and admins; public routes never include email, phone, license number or documents.
