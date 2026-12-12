# Front-end integration guide (balay-hub → BahayHub API)

Today every front-end screen reads `public/data/properties.json` and browser storage.
This guide lists what to replace, in order, and gives drop-in code for the Nuxt app.
Field names below come from the front-end repo (`stores/`, `composables/`, `pages/`).

## 1. Settings

**Vercel → Project → Settings → Environment Variables**

```
NUXT_PUBLIC_API_BASE=https://<render-service>.onrender.com/api
```

**nuxt.config.ts**

```ts
runtimeConfig: {
  public: { apiBase: 'http://localhost:4000/api' } // overridden by NUXT_PUBLIC_API_BASE
},
```

**Render** (already in `render.yaml`): `CORS_ORIGIN=https://balay-hub.vercel.app,https://balay-hub-*.vercel.app,http://localhost:3000`,
`COOKIE_SAME_SITE=none`, `NODE_ENV=production`, `REFRESH_TOKEN_TRANSPORT=cookie`
(switch to `body` if testers' browsers block third-party cookies).

## 2. One API client (`composables/useApi.ts`)

Keeps the access token in memory, sends the refresh cookie, refreshes once on
`TOKEN_EXPIRED`, and retries while a sleeping Render instance wakes up.

```ts
import { ofetch, FetchError } from 'ofetch'

let accessToken = ''                      // memory only, never localStorage
let refreshing: Promise<boolean> | null = null
const BODY_KEY = 'bahayhub_refresh'       // only used when REFRESH_TOKEN_TRANSPORT=body

export function setSession(data: { accessToken: string; refreshToken?: string }) {
  accessToken = data.accessToken
  if (data.refreshToken) sessionStorage.setItem(BODY_KEY, data.refreshToken)
}
export function clearSession() { accessToken = ''; sessionStorage.removeItem(BODY_KEY) }
export const getAccessToken = () => accessToken

async function refresh(base: string): Promise<boolean> {
  refreshing ??= ofetch(`${base}/auth/refresh`, {
    method: 'POST', credentials: 'include',
    body: sessionStorage.getItem(BODY_KEY) ? { refreshToken: sessionStorage.getItem(BODY_KEY) } : {}
  }).then((r: any) => { setSession(r.data); return true })
    .catch(() => { clearSession(); return false })
    .finally(() => { refreshing = null })
  return refreshing
}

export async function api<T = any>(path: string, opts: any = {}, retried = false): Promise<{ data: T; meta?: any }> {
  const base = useRuntimeConfig().public.apiBase as string
  try {
    return await ofetch(`${base}${path}`, {
      ...opts,
      credentials: 'include',
      headers: { ...(opts.headers || {}), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      retry: opts.method && opts.method !== 'GET' ? 0 : 2,          // GETs retry while the server wakes
      retryDelay: 3000,
      retryStatusCodes: [502, 503, 504]
    })
  } catch (e) {
    const err = e as FetchError
    if (err.status === 401 && err.data?.error?.code === 'TOKEN_EXPIRED' && !retried && await refresh(base)) {
      return api<T>(path, opts, true)
    }
    throw err   // err.data.error = { statusCode, code, message, details: [{ field, message }] }
  }
}

/** Call once on app start: wakes a sleeping free Render instance (can take ~60 s). */
export async function wakeApi(): Promise<void> {
  const base = useRuntimeConfig().public.apiBase as string
  await ofetch(`${base}/health`, { retry: 6, retryDelay: 5000, timeout: 70000 })
}
```

Show form errors from `err.data.error.details` under the matching inputs (`field` uses
the same names as the request body, for example `email`, `address.barangay`, `license`).

## 3. Replace each browser store

| Front-end source today | API calls | File to change |
| --- | --- | --- |
| `public/data/properties.json` (import) | `GET /properties` (filters, `page`, `limit=6`), `GET /properties/:slug`, `GET /properties/stats`, `GET /properties/locations` | `stores/properties.ts` (`load`, `filtered`, `paged`, `byId`) |
| `bahayhub_users`, `bahayhub_session`, SHA-256 hashing, `DEMO` list | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh` (on start), `GET /auth/me`, `POST /auth/logout`, `POST /auth/forgot-password` | `stores/auth.ts`, `plugins/hydrate.client.ts` |
| `bahayhub_saved` | `GET /favorites`, `POST /favorites { propertyId }`, `DELETE /favorites/:propertyId` | `stores/properties.ts` (`toggleSaved`, `saved`) |
| `bahayhub_inquiries` (Request a viewing) | `GET /properties/:id/appointment-slots?date=`, `POST /properties/:id/appointments { scheduledAt, notes }`, `GET /appointments` | `components/InquiryForm.vue`, `pages/account.vue` |
| Broker modal / "Contact agent" | `POST /properties/:id/inquiries { message }` (10 to 2000 characters) | `components/BrokerModal.vue` |
| `bahayhub_credentials` (agent PRC + documents) | sign-up: `POST /auth/register` multipart; later: `GET/PUT /verification/agent/me`; admin: `GET /verification/agents`, `GET/PATCH /verification/agents/:userId`, `PATCH /verification/agents/:userId/documents/:documentId` | `stores/credentials.ts`, `VerificationAgent.vue`, `VerificationAdmin.vue` |
| `bahayhub_idchecks` (buyer ID) | sign-up multipart fields, or `GET/PUT /verification/buyer/me`; admin: `GET /verification/buyers`, `PATCH /verification/buyers/:userId` | `stores/idchecks.ts`, `BuyerIdStatus.vue`, `BuyerVerificationAdmin.vue` |
| `bahayhub_messages` + BroadcastChannel | `GET /conversations`, `POST /conversations`, `GET /conversations/contacts`, `GET/POST /conversations/:id/messages`, `PATCH /conversations/:id/read`, `GET /conversations/unread-count`, live: `POST /events/ticket` then `GET /events?ticket=` | `stores/messages.ts`, `MessagesPanel.vue`, `plugins/sync.client.ts` |
| `bahayhub_notifications` | `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`, live: `POST /events/ticket` then `GET /events?ticket=` | `stores/notifications.ts`, `NotificationBell.vue` |
| `bahayhub_payments` | `GET /payment-records`, `GET /payment-records/summary`, `POST /payment-records`, `PATCH /payment-records/:id` (admin) | `stores/payments.ts`, `PaymentsPanel.vue`, `CommissionPanel.vue`, `SalesAnalytics.vue` |
| `bahayhub_reviews` | `GET /agents/:id/reviews`, `PUT /agents/:id/reviews`, `DELETE /reviews/:id`; ratings also on `GET /agents` | `stores/reviews.ts`, `pages/agents/[slug].vue` |
| `bahayhub_profiles` | `PATCH /users/me { phone, title, about }`, `POST /users/me/photo` (multipart `file`), `DELETE /users/me/photo` | `stores/profiles.ts`, `ProfileEditor.vue` |
| `composables/useAgents.ts` (built from local stores) | `GET /agents`, `GET /agents/:slug` | `pages/agents/index.vue`, `pages/agents/[slug].vue` |
| New Developments array in the page | `GET /developments` (`meta.summary` for the 4 figures) | `pages/new-developments.vue` |
| Agent workspace sample arrays (`requests`, `appointments`, `listings`, `offers`) | Overview: `GET /agents/me/overview` (single call); tabs: `GET /inquiries` + `PATCH /inquiries/:id/route`, `GET/PATCH /appointments`, `GET /properties/mine` + `POST/PATCH /properties` + `POST /properties/:id/submit`, `GET/PATCH /offers`, `GET/PATCH /reservations` | `pages/agent.vue` |
| Admin workspace sample arrays (`requests`, agents, `moderationListings`, appointments, offers, activity) | `GET /inquiries?unassigned=true` + `PATCH /inquiries/:id/route`, `GET /users?role=agent`, `GET /properties/review-queue` + `PATCH /properties/:id/moderation`, `GET /appointments`, `GET /offers`, `GET /reservations`, `GET /admin/activity`, `GET /admin/stats`, `GET /admin/analytics`, `GET /verification/summary` | `pages/admin.vue` |

## 4. Listing shape: API → card

The API keeps its own names; map them once in the store so the components stay unchanged.

```ts
const STAGE: Record<string, string> = { ready_for_occupancy: 'rfo', pre_selling: 'pre-selling', resale: 'resale' }

export function toCard(p: any): Property {
  return {
    id: p.slug,                       // routes stay /property/<slug>
    apiId: p.id,                      // numeric id for favorites, inquiries, viewings, offers
    title: p.title,
    listing: p.listingType,           // 'sale' | 'rent'
    type: p.type.key,                 // 'house-lot' | 'condominium' | 'townhouse' | 'commercial'
    price: p.price,
    location: p.location,             // 'Baan Riverside', 'J.C. Aquino Avenue', ...
    beds: p.bedrooms, baths: p.bathrooms, sqm: p.floorAreaSqm ?? 0, lot: p.lotAreaSqm,
    stage: STAGE[p.turnoverStage] ?? 'resale',
    status: p.status,                 // 'available' | 'reserved'
    hoa: p.hoaDuesPerSqm ?? 0,
    development: p.isNewDevelopment,
    badge: p.badge ?? '', tag: p.tagline ?? '', note: null,
    features: p.amenities.map((a: any) => a.name),
    agent: { name: p.agent.name, initials: p.agent.initials, slug: p.agent.slug, verified: p.agent.prcVerified, phone: p.agent.phone },
    images: p.images.map((i: any) => i.imageUrl),
    description: p.description,
    cta: p.canReserve === false && p.status === 'reserved' ? 'Join Waitlist' : null,
    isFavorite: p.isFavorite, canReserve: p.canReserve
  } as Property
}
```

"PRC Verified" vs "Contact unverified" comes from `agent.prcVerified` (replaces
`creds.isVerifiedName(name)`).

## 5. Filters: store state → query string

```ts
const SORT: Record<string, string> = { 'price-desc': 'price_desc', 'price-asc': 'price_asc', 'area-desc': 'area_desc', newest: 'newest' }
const STAGE_API: Record<string, string> = { rfo: 'ready_for_occupancy', 'pre-selling': 'pre_selling', resale: 'resale' }

export function toQuery(f: Filters, preset: Preset, sort: string, page: number) {
  const b = BOUNDS[f.mode]
  const q: Record<string, string | number | boolean> = { listingType: f.mode, page, limit: 6, sort: SORT[sort] ?? 'newest' }
  if (f.query.trim()) q.q = f.query.trim()
  if (f.location !== 'all') q.location = f.location
  if (f.type !== 'all') q.type = f.type                    // key: house-lot, condominium, townhouse, commercial
  if (f.minPrice > b.min) q.minPrice = f.minPrice
  if (f.maxPrice < b.max) q.maxPrice = f.maxPrice
  if (f.beds === 'studio') { q.bedrooms = 0; q.maxBedrooms = 0 }
  else if (f.beds === '4') q.bedrooms = 4                  // "4 BR and up"
  else if (f.beds !== 'any') { q.bedrooms = +f.beds; q.maxBedrooms = +f.beds }
  if (f.baths) q.bathrooms = f.baths
  if (f.minSqm !== null) q.minFloorArea = f.minSqm
  if (f.maxSqm !== null) q.maxFloorArea = f.maxSqm
  if (f.stages.length) q.turnoverStage = f.stages.map(s => STAGE_API[s]).join(',')
  if (f.hoaMax) q.maxHoaPerSqm = f.hoaMax
  if (preset.developmentOnly) q.isNewDevelopment = true
  return q
}
// GET /properties?…  -> data (cards), meta.total ("12 Properties Found"), meta.totalPages (pager)
```

Hero statistics (`50+ Active Listings`, `₱1M Starting Price`, …) come from
`GET /properties/stats`: `activeListings`, `startingPrice`, `propertyTypes`,
`commercialCount`, `neighborhoods`. With the seed they return 18, ₱1,850,000, 4, 5, 11.

## 6. Sign-up (one request per account type)

```ts
// Client, step 1 + step 2 (Identity)
const fd = new FormData()
fd.append('role', 'client'); fd.append('fullName', form.name); fd.append('email', form.email)
fd.append('password', form.password); fd.append('acceptTerms', String(form.terms))
fd.append('phone', buyer.phone); fd.append('idType', buyer.idType); fd.append('idNumber', buyer.idNumber)
fd.append('idConsent', 'true'); fd.append('idPhoto', buyer.idPhoto!)
await api('/auth/register', { method: 'POST', body: fd })

// Agent, steps 1-3
fd.append('role', 'agent'); /* fullName, email, password, acceptTerms as above */
fd.append('prcLicenseNo', prc.no); fd.append('licenseType', prc.type); fd.append('expiryDate', prc.expiry)
fd.append('yearsExperience', prc.years); fd.append('areasServed', prc.areas); fd.append('tin', prc.tin)
if (prc.type === 'Salesperson') fd.append('supervisingBroker', prc.broker)
fd.append('licenseConsent', String(prc.consent))
fd.append('license', prc.file!)                                    // license photo
for (const key of ['govId', 'resume', 'nbi', 'photo', 'ptr', 'cpd', 'org'] as const) {
  const file = prc.docs[key]; if (file) fd.append(key === 'govId' ? 'gov_id' : key, file)
}
```

- Files: JPG, PNG or PDF, up to 2 MB each (same rule as `fileErr`).
- Register does not sign in; keep the success screen and send the user to Log in.
- Password rule matches the strength meter's minimum: 8+ characters with a letter and a number.
  The **Continue** button should stay disabled while `accountErrors` is not empty (item 23).
- A pending agent can sign in; `user.status === 'pending'` → show the "License under review"
  banner and hide Listings / posting until `status` becomes `active`.
- **Agent Workspace Overview (`GET /agents/me/overview`)**: single authenticated (`Role.AGENT`) call
  that works for both `active` and `pending` agents and replaces the 7–9 parallel requests on the
  Agent Overview tab. Returns `{ success: true, data }` with:
  ```ts
  {
    agent: {
      id: number, slug: string, firstName: string, lastName: string, name: string,
      email: string, phone: string | null, status: 'active' | 'pending' | 'inactive' | 'suspended',
      prcVerified: boolean, photoUrl: string | null, title: string | null, about: string | null,
    },
    verification: {
      status: 'pending_review' | 'verified' | 'rejected',
      prcLicenseNo: string, expiryDate: string, expired: boolean,
      rejectionReason: string | null, documentsCount: number,
    } | null,
    needsAttention: {
      openInquiries: number, unreadMessages: number, pendingAppointments: number,
      pendingOffers: number, pendingDeals: number, licenseUnverified: boolean,
    },
    earnings: {
      commissionEarned: number, commissionPending: number, paidSales: number,
      dealsRecorded: number, weekly: Array<{ weekStart: string, amount: number, count: number }>,
    },
    metrics: {
      activeListings: number, draftListings: number, awaitingReviewListings: number,
      closedDeals: number, rating: number, reviewCount: number,
    },
    recentDeals: Array<{
      id: number, reference: string, recordDate: string, dealType: 'sale' | 'rent',
      clientName: string, propertyId: number | null, propertyTitle: string, location: string,
      amount: number, commission: number, status: 'pending' | 'paid' | 'refunded',
      isDemo: boolean, createdAt: string,
    }>,
    recentActivity: Array<{
      id: number, type: string, title: string, body: string,
      link: string | null, readAt: string | null, createdAt: string,
    }>,
  }
  ```

## 7. Live notifications and messages

`EventSource` cannot send an `Authorization` header, and access tokens must never be placed in query strings. Connect in two steps: request a short-lived (30-second), single-use ticket from `POST /events/ticket` (using your normal `Authorization: Bearer` header via `api()`), then open `GET /events?ticket=<uuid>`. Each reconnect requests a fresh ticket.

```ts
let source: EventSource | null = null
export async function connectEvents() {
  const base = useRuntimeConfig().public.apiBase
  source?.close()
  const { data } = await api<{ ticket: string; expiresIn: number }>('/events/ticket', { method: 'POST' })
  source = new EventSource(`${base}/events?ticket=${encodeURIComponent(data.ticket)}`)
  source.addEventListener('notification', e => notify.items.unshift(JSON.parse((e as MessageEvent).data)))
  source.addEventListener('message', e => messages.receive(JSON.parse((e as MessageEvent).data)))
  source.addEventListener('message.read', e => messages.markReadRemote(JSON.parse((e as MessageEvent).data)))
  source.onerror = () => { source?.close(); setTimeout(() => void connectEvents(), 5000) }  // fresh ticket on reconnect
}
// Fallback while the stream is down: poll GET /notifications?since=<last createdAt> and
// GET /conversations every 15 s.
```

Messaging rules enforced by the API (same as `canMessage`): people of different roles
only; a client needs a verified buyer ID before starting a conversation with an agent
(`403 BUYER_NOT_VERIFIED`).

## 8. Wording to update once screens use the API

- Login page "Browser-based sign-in", "Passwords and session data are kept in this browser's local storage".
- Sign-up consent "I understand this demo stores my details in this browser only" and
  "Demo only: no real documents are uploaded or stored": documents are now uploaded (privately).
- Footer "Browser-stored data".
- Workspace "Real-time local state" notes.
- Payment log: keep a "Demo records, no real payments" label (the API returns `isDemo: true`).

## 9. Checklist

- [ ] `NUXT_PUBLIC_API_BASE` set in Vercel (Production and Preview)
- [ ] `useApi` added; `wakeApi()` called in a client plugin with a loading screen
- [ ] Auth store uses `/auth/*`; access token in memory only; refresh on app start
- [ ] Properties store reads `/properties` with server-side paging (`limit=6`) and `toCard`
- [ ] Property page uses `/properties/:slug` and `canReserve`
- [ ] Saved homes, viewings, inquiries, reservations, offers use the API
- [ ] Sign-up sends multipart; Continue blocked on weak passwords
- [ ] Verification, messages, notifications, payments, reviews, profiles use the API
- [ ] Agent and admin workspaces read the API instead of sample arrays
- [ ] `public/data/properties.json` import and `plugins/sync.client.ts` removed
- [ ] Cross-site login and refresh tested from https://balay-hub.vercel.app
