# Decisions and documentation corrections

## Decisions taken in this revision

| # | Topic | Decision | Why | How to change it |
| --- | --- | --- | --- | --- |
| D-1 | Item 12: guest viewing requests | **Option B**: sign-in required; the form gets a time-slot picker fed by `GET /properties/:id/appointment-slots?date=` (30-minute slots, 8:00 to 18:00, taken slots marked). | The appointment rules already exist and are tested; a guest endpoint would need spam protection (CAPTCHA) and a way to contact people with no account. The sign-up is short. | Option A would need a `viewing_requests` table, a public `POST` with rate limiting, and admin routing. Not built. |
| D-2 | Item 19: who is admin | All four team members are seeded as **agents** (Anthony Adlawon, Daniel Bantillo, Ace Nathaniel Magbanua, John Mark Lugsanay). The admin is the separate demo account `admin@bahayhub.test` (display name "Andrea Villamor", fictional). Daniel Bantillo is seeded as "under review" so the directory shows both verified and unverified agents. | The prompt left `[ADMIN]` blank; the directory needs real team names on agent cards. | Edit `TEAM` in `src/database/seeds/seed-runner.ts`: set `role: 'admin'` on one member, then run `npm run seed`. |
| D-3 | Item 24: forgot password | `POST /auth/forgot-password` gives the same answer for every email, notifies admins and logs the request; an admin sets a temporary password with `POST /users/:id/reset-password` and the user changes it after signing in. | No email service exists and the free tier adds none. Email links would need SMTP or a mail API key. | Add a mail provider, a `password_reset_tokens` table and `POST /auth/reset-password`. |
| D-4 | Item 28: card labels | The front-end shows two free-text labels per card (`badge`, `tag`), so the API stores `badge` and `tagline` (each ≤ 60 characters) instead of separate lease-term, floor, furnishing and zone columns. `furnishing` already existed and stays. | Matches the front-end data 1:1; avoids four columns that the cards would just concatenate. | Add structured columns later if filters on them are needed. |
| D-5 | Item 25: real time | Server-sent events (`GET /api/events?token=`) instead of WebSocket, plus polling routes. | Works through Render's proxy with plain HTTP, needs no extra package, and reconnects automatically. The free tier runs one instance, so an in-memory bus is enough. | For several instances, swap the RxJS subject in `RealtimeService` for Redis pub/sub. |
| D-6 | Item 22: pending agents | Pending agents can sign in (limited session). Creating listings returns `403 AGENT_NOT_VERIFIED`. Other workspace calls return their own empty data. | The UI shows "License under review" after login. | — |
| D-7 | Item 1 vs 21: where the license number lives | `agent_credentials.prc_license_no` (one row per agent) instead of a `users` column, together with TIN, license type, expiry and documents. | Keeps sensitive data in one table that only the owner and admins can read. | — |
| D-8 | Listing review | Agent listings start as `awaiting_review` (or `draft`); admin listings publish immediately; existing rows were migrated as `published`. | Item 17. | — |
| D-9 | Map pins (item 18) | `addresses.latitude/longitude` are optional and the seed leaves them empty. | No verified coordinates for the sample addresses; invented pins would be fake data. | Agents or admins set pins through `PATCH /properties/:id { address: { latitude, longitude } }`. |

## Open decisions (need the team or the instructor)

| # | Question | Recommendation |
| --- | --- | --- |
| O-1 | Item 30: are placeholder photos allowed? | Ask the instructor. Until then the seed uses Unsplash placeholder URLs, labelled "Placeholder photo" in the image caption, stored as plain URLs so they can be replaced by uploading through `POST /properties/:id/images` (Cloudinary). |
| O-2 | Item 19: should one team member be the admin instead of the demo admin? | Keep the demo admin for the login page Autofill, and promote one member only if the instructor wants a named admin. One line in `TEAM`. |
| O-3 | Render free database expires after 30 days. | Create it close to the final demo, or upgrade it for the demo week. Keep `SEED_ON_DEPLOY=true` so a recreated database fills itself on the next deploy. |
| O-4 | Third-party cookies blocked in some testers' browsers. | Start with `REFRESH_TOKEN_TRANSPORT=cookie`. If Safari testers cannot stay signed in, switch to `body`. |
| O-5 | Retention of agent documents and buyer IDs (RA 10173). | Proposed: delete documents of rejected applications 90 days after the decision, and buyer ID photos once the check is decided plus 1 year. Not automated (no background jobs on the free tier); an admin task until then. |

## Documentation corrections (item 36 and related)

Apply these to "BahayHub Back-End Documentation v4":

1. **Endpoint count.** The document says 63 in one place and 64 in another. The code had 56
   route-method combinations before this revision; it now has **114** (59 new, 1 changed to
   `/:idOrSlug`). Use `docs/API_ROUTES.md` as the single list.
2. **3NF section.** "Exception 3" appears twice. Renumber; add the new justified exceptions:
   `properties.slug` (derived from the title, stored for lookups), `payment_records.commission`
   (computed at write time from `COMMISSION_RATE`, stored so later rate changes do not rewrite history),
   and `properties.view_count` (counter).
3. **Payment-era leftovers.** Remove tests and text that mention `paid_at`, `provider_ref`, `amount`
   on reservations and online payment. (The remaining `canPayOnline` mentions in tests only assert that the field is absent.) Reservations hold no money fields;
   `payment_records` are display-only demo records (`is_demo = true`), separate from
   `reservations_logs`.
4. **ERD.** The ERD link shows 13 tables. The schema now has **26** tables (plus TypeORM's
   `migrations`). Regenerate from `docs/bahayhub.dbml` on dbdiagram.io.
5. **Reservations.** Rename to `reservations_logs`; statuses `pending, confirmed, declined,
   cancelled, expired`; 3-day lazy expiry; partial unique indexes; transitions as in item 11.
6. **Out of scope list.** Remove "real-time chat" and "agent documents / TIN / IDs are not
   collected". Both are now in scope (items 21, 25).
7. **Privacy (RA 10173).** Add: consent checkboxes at sign-up (`licenseConsent`, `idConsent`),
   private Cloudinary storage (`type: authenticated`) with 5-minute signed links, owner + admin
   access only, never in public routes (tested by `test/privacy.e2e-spec.ts`), retention proposal O-5.
8. **CORS / hosting.** Replace the github.io origin with `https://balay-hub.vercel.app` and the
   preview wildcard; document `COOKIE_SAME_SITE=none` and `REFRESH_TOKEN_TRANSPORT`.
9. **Password policy.** 8 to 72 characters with at least one letter and one number (matches the
   front-end meter).
10. **Roles.** Agent accounts start as `pending`; `users.status` gains `pending`;
    `users.verified_at` drives the "PRC Verified" label.
11. **Property types.** Names now match the front-end: House & Lot, Condominium Suite,
    Townhouse / Duplex, Commercial / Office (plus Vacant Lot, Apartment), each with a `key`.
