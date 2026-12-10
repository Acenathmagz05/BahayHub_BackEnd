# Gap matrix: front-end screens vs BahayHub API

Front-end source: `balay-hub` (Nuxt 3) as described in the midterm documentation (Oct 19),
the teammate notes, and the revision prompt. "Before" is the back-end as received
(documentation v4 + code); "Now" is this revision.

Evidence labels:

- **CODE**: confirmed by reading the back-end code.
- **UI-DOC**: confirmed in the front-end documentation or teammate notes (the live Vercel
  app could not be opened by the tools, so the live UI itself was not inspected).
- **ASSUMED**: inferred; check against the live app.

Status: **OK** = the API fully covers it; **Partial** = covered with a documented limit.
There are no Missing rows.

## Public pages

| Screen / element | Needs | Before | Now (route / file) | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| Home hero stats (50+ listings, ₱1M start, neighborhoods, types) | Live counts | None | `GET /properties/stats` (`properties.service.ts#stats`) | OK | UI-DOC, CODE |
| Home featured / location chips | Locations with counts | Barangays only | `GET /properties/locations` | OK | UI-DOC |
| Browse: Buy / Rent tabs | `listingType` | Yes | unchanged | OK | CODE |
| Browse: keyword search | `q` | Yes | also searches `locality` | OK | CODE |
| Browse: Location dropdown | Filter by display location | `barangay` only | `location` (locality or barangay without "Pob.") | OK | UI-DOC, CODE |
| Browse: Property type | Filter by front-end type | `typeId` only | `type` (key or exact name); types renamed to front-end labels | OK | UI-DOC, CODE |
| Browse: price slider | min/max price | Yes | min > max → 400 | OK | CODE |
| Browse: bedrooms incl. Studio, exact BR | Exact and Studio | `bedrooms` min only | `bedrooms` + `maxBedrooms` (Studio = 0/0) | OK | UI-DOC |
| Browse: bathrooms | min baths | Yes | half baths allowed (1.5) | OK | CODE |
| Browse: floor area | min/max sqm | None | `minFloorArea`, `maxFloorArea` | OK | UI-DOC |
| Browse: turnover stage (RFO, Pre-selling, Resale) | Field + filter | None | `turnover_stage` column, `turnoverStage` filter (comma list) | OK | UI-DOC |
| Browse: HOA dues per sqm | Field + filter | None | `hoa_dues_per_sqm`, `maxHoaPerSqm` | OK | UI-DOC |
| Browse: sort (price, newest, largest) | `area_desc` | No area sort | `sort=area_desc` | OK | UI-DOC |
| Browse: "12 Properties Found", 6 per page | Paging | Yes | `meta.total`, `limit=6` | OK | CODE |
| Card: badge, tagline ("Corner Unit", "Lot: 600 sqm", "Min 2 Years", "Ground Floor", "Furnished") | Card labels | None | `badge`, `tagline` (front-end shows exactly these two free-text labels) + existing `furnishing` | OK | UI-DOC; decision D-4 |
| Card: PRC Verified / Contact unverified | Verified flag | None | `agent.prcVerified` (from `users.verified_at`) | OK | UI-DOC, CODE |
| Card: agent initials and link | Name, initials, slug | first/last name only | `agent.name`, `agent.initials`, `agent.slug` | OK | UI-DOC |
| Card: heart (save) | Favorites | Yes | unchanged; `isFavorite` on cards | OK | CODE |
| Property page by slug (`/property/<slug>`) | Slug lookup | Numeric id only | `GET /properties/:idOrSlug`, `slug` column | OK | UI-DOC |
| Property page: Reserve / Join Waitlist | `canReserve` | None | `canReserve` in detail | OK | CODE |
| Property page: Request a viewing | Viewing request | Login + 30-min slot | Login required (decision D-1) + `GET /properties/:id/appointment-slots?date=` | OK | UI-DOC; decision D-1 |
| Property page: Contact agent / broker modal | Inquiry | Yes (≥10 chars) | unchanged + notification to agent | OK | CODE |
| Property page: photo gallery | Images | Yes | `primaryImageUrl` added | OK | CODE |
| Map view by barangay | Coordinates | None | `addresses.latitude/longitude` (optional, set together) + location counts | Partial | ASSUMED: seed listings have no pins (no verified coordinates); map can group by `location` until agents add pins |
| New Developments page (3 projects, 4 summary figures) | Developments | None | `developments` table, `GET /developments` with `meta.summary`, CRUD, 409 when referenced | OK | UI-DOC |
| Agents directory | Public agent list | None | `GET /agents` (name, title, prcVerified, licenseType label, areas served, listings, closed deals, rating, review count) | OK | UI-DOC |
| Agent profile page | Agent detail + reviews | None | `GET /agents/:idOrSlug`, `GET /agents/:id/reviews` | OK | UI-DOC |
| Leave a review | Client review | None | `PUT /agents/:id/reviews` (one per client per agent), `DELETE /reviews/:id` | OK | UI-DOC |

## Sign-up and login

| Screen / element | Needs | Before | Now | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| Sign-up: role cards (client / agent) | `role` | Always client | `role` = client or agent only | OK | CODE |
| Sign-up: one "Full name" field | `fullName` | first + last required | `fullName` or first/last | OK | UI-DOC |
| Sign-up: password rule and strength meter | Same rule both sides | Upper + lower + digit | 8+ with a letter and a number | OK | CODE, UI-DOC |
| Sign-up: Continue blocked on weak password (item 23) | Client check | n/a (front-end) | Server rejects the same weak passwords (400 with `details.field = password`) | OK | front-end change listed in integration guide §6 |
| Sign-up: terms checkbox | `acceptTerms` | None | required `true` | OK | UI-DOC |
| Agent sign-up step 2 (license type, PRC no., expiry, photo, years, areas, TIN, broker) | Fields + license photo | None | multipart register; `agent_credentials`; Salesperson requires supervising broker | OK | UI-DOC |
| Agent sign-up step 3 (gov ID, CV, NBI, 2x2, PTR required; CPD, PAREB optional; 2 consents) | Private documents | None | `agent_documents`, private Cloudinary uploads, JPG/PNG/PDF ≤ 2 MB checked by signature | OK | UI-DOC |
| Client step 2: ID check (optional at sign-up) | Buyer ID | None | `buyer_id_checks`, `PUT /verification/buyer/me` | OK | UI-DOC |
| Login: three role cards + Autofill | Demo accounts | None | seeded `client/agent/admin@bahayhub.test` | OK | UI-DOC |
| Login: role tab must match account | Role check | None | optional `role` → 403 `ROLE_MISMATCH` | OK | UI-DOC |
| Login: pending agent | Limited session | n/a | logs in with `status: pending`; listing creation 403 `AGENT_NOT_VERIFIED` | OK | item 22 |
| Login: Forgot password? | Reset flow | None | `POST /auth/forgot-password` (same 200 answer whether or not the email exists; notifies admins and logs it) + admin `POST /users/:id/reset-password` | Partial | decision D-3: no email service on the free tier |
| Session across Vercel ↔ Render | Cross-site refresh | Lax cookie | `SameSite=None; Secure` or body transport | OK | CODE |

## Client account

| Screen / element | Needs | Before | Now | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| Saved homes | Favorites | Yes | unchanged | OK | CODE |
| My viewings | Appointments | Yes | + notifications to agent | OK | CODE |
| My reservations | reservations_logs | Old table and statuses | item 11 design, lazy 3-day expiry | OK | CODE |
| Buyer ID status | Status | None | `GET /verification/buyer/me` | OK | UI-DOC |
| Messages with agents | Conversations | None | `/conversations…`, needs verified buyer ID to start | OK | UI-DOC |
| Notification bell | Notifications + count | None | `/notifications…`, live `GET /events` | OK | UI-DOC |
| Profile (phone, photo) | Profile | Phone only | `PATCH /users/me`, `POST/DELETE /users/me/photo` | OK | UI-DOC |
| Make an offer | Offers | None | `POST /properties/:id/offers` | OK | UI-DOC |

## Agent workspace

| Tab | Needs | Before | Now | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| Overview | Counts | None | `GET /admin/analytics` is admin only; agent overview uses `GET /properties/mine`, `/inquiries`, `/appointments`, `/offers`, `/payment-records/summary` (scoped to the agent) | OK | UI-DOC |
| Assigned requests | Routed inquiries | Own listings only | + assigned to me; `routingStatus`, `priority` | OK | UI-DOC |
| Appointments | Viewings | Yes | unchanged | OK | CODE |
| My deals | Deal records | None | `GET /payment-records` (own) | OK | UI-DOC |
| My commission | Commission | None | `GET /payment-records/summary` (`COMMISSION_RATE`) | OK | UI-DOC |
| Analytics | Per-agent figures | None | `/payment-records/summary` (last 8 weeks) + `/properties/mine` (`viewCount`, `inquiryCount`) | OK | UI-DOC |
| Verification | Application status | None | `GET/PUT /verification/agent/me` | OK | UI-DOC |
| Messages | Conversations, search, quick replies, timestamps, unread | None | `/conversations`, `/conversations/contacts?q=` (new-message search); filtering the loaded conversation list stays in the front-end, `/unread-count`, SSE `GET /events`; quick replies stay in the front-end | OK | UI-DOC |
| Listings | CRUD + review | Instant publish | draft → awaiting_review → published / changes_requested / rejected, `POST /properties/:id/submit` | OK | UI-DOC |
| Offers | Offers on my listings | None | `GET /offers`, `PATCH /offers/:id` (accept / reject / counter) | OK | UI-DOC |
| Profile | Title, about, photo | None | `PATCH /users/me`, photo routes | OK | UI-DOC |

## Admin workspace

| Tab | Needs | Before | Now | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| Overview | Stats | `GET /admin/stats` | + pending agents, new reservation statuses | OK | CODE |
| Client requests (routing) | Assign to agent | None | `GET /inquiries?unassigned=true`, `PATCH /inquiries/:id/route` | OK | UI-DOC |
| Agents | List, approve, verified label | No verified flag | `GET /users?role=agent`, `PATCH /users/:id { verified }`, verification review | OK | CODE |
| Listing review | Review queue | None | `GET /properties/review-queue`, `PATCH /properties/:id/moderation` | OK | UI-DOC |
| Appointments / Offers | All | Appointments only | + `GET /offers` | OK | UI-DOC |
| Payment log | Display-only records | None | `payment_records` (`is_demo`), admin create / edit | OK | item 27 |
| Commission summary | Totals per agent | None | `GET /payment-records/summary` | OK | UI-DOC |
| Analytics (listings per barangay, requests per week) | Charts | None | `GET /admin/analytics` | OK | UI-DOC |
| Verification (agents, documents, buyer IDs) | Review | None | `/verification/summary`, `/agents…`, `/buyers…`, signed links to private files | OK | UI-DOC |
| Activity log | Audit trail | None | `activity_logs`, `GET /admin/activity` | OK | UI-DOC |

## Platform

| Need | Now | Status |
| --- | --- | --- |
| Health check and cold start | `GET /api/health` (503 when DB down); retry guide in FRONTEND_INTEGRATION §2 | OK |
| CORS for Vercel + previews | `CORS_ORIGIN` with `*` wildcard | OK |
| Deploy | `render.yaml`, migrations on start, optional idempotent seed | OK |
| Sensitive data never public | `test/privacy.e2e-spec.ts` | OK |
| Real-time under 2 s | SSE push from the same process; polling fallback | Partial: works on one instance (free tier has one); several instances would need Redis |
