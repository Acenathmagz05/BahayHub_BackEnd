# Changelog

## 2026-12-08: Front-end integration revision

Maps every change to the numbered items (1–36) of the BahayHub back-end revision prompt.

**How each item was checked**

- **PG**: migrations and seed SQL executed on PostgreSQL 16 (fresh database and upgrade of
  existing rows, revert, re-apply; seed run twice with identical counts), and the service's raw
  SQL queries executed against the seeded data.
- **Test**: covered by a Jest unit or e2e spec in this repo (written to the new behaviour; see
  "Not verified" below).
- **Flow**: covered by `postman/BahayHub Integration Flow.postman_collection.json` (Newman).
- **Decision**: a documented decision in `docs/DECISIONS.md`.

**Not verified in this environment:** packages could not be installed (no npm registry
access), so the NestJS app was not compiled with the real dependencies, `npm test` /
`npm run test:e2e` / Newman were not run, and TypeORM query-builder code was only
type-checked against hand-written type stubs. Run `npm ci && npm run build && npm test`
and the e2e suite before deploying.

| # | Change | Main files | Checked by |
| --- | --- | --- | --- |
| 1 | Register accepts `role` (client or agent), license fields; `user_status` gains `pending`; `ACCOUNT_PENDING` code; agent license data stored in `agent_credentials` (decision D-7) and `users.verified_at`. Pending agents get a limited session instead of a hard 403 (item 22). | `auth/`, `common/enums/user-status.enum.ts`, migration `1796100000000`, `1796100300000` | PG; Test: auth e2e "rejects an agent application without the required documents", "rejects client attempting to register with role or status in body"; Flow §2 |
| 2 | `PATCH /users/:id { verified }` and `PATCH /verification/agents/:userId` set `verified_at` (and activate a pending agent); `agent.prcVerified` on listing cards, detail, `/agents`, `/auth/me`. | `users/`, `verification/`, `properties/properties.service.ts`, `agents/` | PG; Flow §2–3 |
| 3 | Listing fields `turnover_stage`, `hoa_dues_per_sqm`, `tagline` (≤ 60), `badge`, `development_id`, `slug`, half bathrooms; in entity, DTOs and responses. | migration `1796100180000`, `properties/entities/property.entity.ts`, `properties/dto/*` | PG; Flow §3 |
| 4 | Filters `type`, `location`, `maxBedrooms` (Studio = 0/0), `minFloorArea`, `maxFloorArea`, `turnoverStage` (list), `maxHoaPerSqm`, `developmentId`, `agentId`, `status` (list), `sort=area_desc`; min > max → 400. | `properties/dto/query-properties.dto.ts`, `properties.service.ts#findAll` | Test: properties unit "minPrice exceeds maxPrice"; Flow §4 |
| 5 | Developments module: table, list with `meta.summary` (projects, totalUnits, startingPrice, readyForOccupancy), detail by id or slug, create, update, delete (409 while listings reference it). | `developments/`, migration `1796100120000` | PG (summary query); Flow §4 |
| 6 | Agents module: `GET /agents`, `GET /agents/:idOrSlug` with prcVerified, active listings, closed deals, rating, review count, areas served, role label; never email, phone, license number, TIN or documents. | `agents/` | PG (directory query); Test: `test/privacy.e2e-spec.ts`; Flow §4 |
| 7 | `GET /api/health` with a database ping: 200, or 503 `SERVICE_UNAVAILABLE`. | `health/` | Flow §0 |
| 8 | Refresh cookie `SameSite=None; Secure` in production (`COOKIE_SAME_SITE=none`), plus `REFRESH_TOKEN_TRANSPORT=body` (token in JSON; `/auth/refresh` and `/auth/logout` accept `{ refreshToken }`). | `auth/auth.controller.ts`, `auth/dto/refresh.dto.ts`, `config/env.validation.ts` | Test: auth e2e "sets HttpOnly, Secure, SameSite=None…" |
| 9 | CORS from `CORS_ORIGIN` (comma list, one `*` wildcard per entry, e.g. `https://balay-hub-*.vercel.app`); `.env.example` and `render.yaml` list the Vercel origin. | `config/cors.ts`, `main.ts` | Code review |
| 10 | `canReserve` on `GET /properties/:idOrSlug` (published, available, no confirmed reservation, caller allowed). | `properties.service.ts` | PG (query); Flow §3 |
| 11 | `reservations` → `reservations_logs` (rows kept; `completed` → `confirmed`, duplicate actives → `cancelled`); 5 statuses; note/decision fields; `expires_at` = +3 days (`RESERVATION_HOLD_DAYS`) with lazy expiry; partial unique indexes and CHECK; transitions as specified; confirm reserves the listing in the same transaction, cancelling a confirmed one frees it; body `status`/`clientId` rejected; every transition logged; no payment fields. | migration `1796100240000`, `reservations/` | PG (up/down with existing rows); Test: reservations unit + e2e (8 cases incl. lazy expiry and concurrent confirm); Flow §6 |
| 12 | Decision D-1 (login required) + `GET /properties/:id/appointment-slots?date=` for the time-slot picker. | `appointments/` | Decision; Test: appointments e2e (slot rules); Flow §5 |
| 13 | Password rule = 8–72 with a letter and a number (register, change, admin create); `fullName` accepted and split. | `users/dto/user-validation.constants.ts`, `auth/dto/register.dto.ts` | Test: auth unit "splits fullName"; auth e2e "accepts the front-end password rule"; Flow §2 |
| 14 | Seed imports the front-end's 18 listings (12 sale, 6 rent, incl. 5 commercial), type names match the front-end, 3 developments, verified and unverified agents, 6 `reservations_logs` rows (2 pending, 1 confirmed with listing reserved, 1 declined, 1 cancelled, 1 expired). Idempotent. | `database/seeds/` | PG (run twice; hero stats 18 / ₱1,850,000 / 11 neighborhoods) |
| 15 | `GET /properties/stats` and `GET /properties/locations`. | `properties/` | PG; Flow §4 |
| 16 | Agent workspace: offers (`offers/`), messages overview (`/conversations`, unread counts), activity log (`activity/`). | `offers/`, `messages/`, `activity/`, migrations `1796100360000`, `1796100420000` | PG (tables, seed); Flow §5, §8 |
| 17 | Listing review: `moderation_status` (draft, awaiting_review, needs_revision, published, rejected), `POST /properties/:id/submit`, `GET /properties/review-queue`, `PATCH /properties/:id/moderation`; inquiry routing `PATCH /inquiries/:id/route`; `GET /admin/activity`; `GET /admin/analytics` (listings per barangay, requests per week). | `properties/`, `inquiries/`, `activity/`, `admin/` | PG (analytics queries); Flow §3 |
| 18 | `addresses.latitude/longitude` (optional, set together, range CHECK); in create/update and responses. Seed leaves them empty (decision D-9). | migration `1796100480000`, `properties/` | PG (CHECK rejects a half pin) |
| 19 | Team seeded as agents: Anthony Adlawon, Daniel Bantillo (under review), Ace Nathaniel Magbanua, John Mark Lugsanay; demo client seeded. Admin choice: decision D-2. | `database/seeds/seed-runner.ts` (`TEAM`) | PG; Flow §4 (directory names) |
| 20 | Demo logins `client@`, `agent@`, `admin@bahayhub.test` with `client123` / `agent123` / `admin123` (reset on every seed run). | `seed-runner.ts` | PG; Flow §1 |
| 21 | Agent sign-up fields + documents: `agent_credentials`, `agent_documents`, `buyer_id_checks`; private Cloudinary uploads (JPG/PNG/PDF ≤ 2 MB, checked by file signature); admin approve/reject per document; 5-minute signed links; consent timestamps; owner + admin only. | `verification/`, `auth/`, `storage/cloudinary.service.ts`, `common/utils/file-signature.util.ts`, migration `1796100300000` | PG; Test: `test/privacy.e2e-spec.ts`; Flow §2 |
| 22 | Pending agents log in (`status: pending`); posting listings returns `403 AGENT_NOT_VERIFIED` until approval. | `auth/auth.service.ts`, `properties.service.ts` | Flow §2 |
| 23 | Server rejects weak passwords with the same rule as the strength meter; front-end must keep Continue disabled (integration guide §6). | `user-validation.constants.ts` | Test: auth e2e; Flow §2 |
| 24 | `POST /auth/forgot-password` + admin `POST /users/:id/reset-password` (decision D-3; no email service). | `auth/`, `users/` | Decision |
| 25 | Conversations, messages, notifications tables; SSE stream `GET /api/events?token=` (JWT checked); unread counts; polling routes as fallback. | `messages/`, `notifications/`, migration `1796100360000` | PG; Flow §8 (the under-2-second live check needs two browsers and was not run) |
| 26 | Every agent and admin tab has routes; see `docs/GAP_MATRIX.md`. | several | Gap matrix |
| 27 | `payment_records` (sale / rent, paid / pending, `is_demo` true, commission from `COMMISSION_RATE`), admin create/edit, `/payment-records/summary`; separate from `reservations_logs`; no gateway. | `deals/`, migration `1796100420000` | PG (summary query); Flow §7 |
| 28 | Card labels stored as `badge` and `tagline` (decision D-4); `furnishing` kept. | `properties/` | Decision; PG (seed) |
| 29 | Agent cards: rating, review count, license type label, listing count, closed deals, areas served; reviews module. | `agents/`, `reviews/` | PG (directory query) |
| 30 | Placeholder photos are captioned "Placeholder photo (Unsplash)" and replaceable through the images endpoint. Open question O-1. | `seed-runner.ts` | Decision |
| 31 | README rewritten: setup, demo accounts, env vars, Render steps, cross-site sign-in. | `README.md` | — |
| 32 | `.env.example` rewritten with `REFRESH_TOKEN_TRANSPORT`, `CORS_ORIGIN`, `COOKIE_SAME_SITE`, `COMMISSION_RATE`, `RESERVATION_HOLD_DAYS`, `SEED_ON_DEPLOY`. | `.env.example` | — |
| 33 | `render.yaml` (web service + free Postgres); `render:build`, `render:start` (migrations, optional seed, server); `migration:run:prod`, `seed:prod`; `migrationsTransactionMode: 'each'`. | `render.yaml`, `package.json`, `database/data-source.ts` | PG (each migration in its own transaction) |
| 34 | `TRUST_PROXY_HOPS=1` in `render.yaml`. | `render.yaml` | — |
| 35 | Cold start: `/api/health` for uptime pings; `wakeApi()` + GET retries in the integration guide; `enableShutdownHooks`, listen on `0.0.0.0`. | `main.ts`, `docs/FRONTEND_INTEGRATION.md` | — |
| 36 | Documentation corrections listed in `docs/DECISIONS.md` (endpoint count 114, 3NF exceptions, payment leftovers, 26-table ERD). New `docs/API_ROUTES.md`, `docs/bahayhub.dbml`. | `docs/` | — |

### Other changes

- Error codes added: `ACCOUNT_PENDING`, `ROLE_MISMATCH`, `AGENT_NOT_VERIFIED`, `BUYER_NOT_VERIFIED`,
  `RESERVATION_ALREADY_PENDING`, `SERVICE_UNAVAILABLE`; removed `RESERVATION_ALREADY_ACTIVE`,
  `PROPERTY_ALREADY_RESERVED`.
- Property types gain a `key`; names renamed to the front-end labels by migration (existing ids kept).
- `GET /properties/:id` became `GET /properties/:idOrSlug` (numeric ids still work).
- Register no longer signs the user in (it returns `{ user, requiresApproval, message }`).
- The response interceptor skips server-sent-event routes.
- Profiles: `users.photo_url`, `title`, `about`; `POST/DELETE /users/me/photo`.
- Inquiries: `assigned_agent_id`, `priority`, `routing_status`; staff see `clientEmail`.

### Migrations added (run in this order)

```
1796100000000-AddAgentAccountFields
1796100060000-AlignPropertyTypesAndAddresses
1796100120000-CreateDevelopments
1796100180000-AddListingFrontendFields
1796100240000-RenameReservationsToReservationsLogs
1796100300000-CreateVerificationTables
1796100360000-CreateMessagingAndNotifications
1796100420000-CreateWorkspaceRecords
1796100480000-AddAddressCoordinates
```
