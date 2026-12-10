# API routes

All routes are under `/api`. Generated from the controllers (114 endpoint-method
combinations). Swagger at `/api/docs` has request and response schemas.

Access: **Public** = no token; **Public (optional JWT)** = works signed out, returns more
when signed in; **Any signed-in** = any role with a valid access token; otherwise the
listed roles.

## Changed behaviour of existing routes

| Route | Change |
| --- | --- |
| `POST /auth/register` | Accepts `role` (`client` or `agent`), `fullName` (or `firstName` + `lastName`), `acceptTerms`, agent license fields and files, optional client ID check. Sent as JSON or `multipart/form-data`. **No longer signs in**: returns `{ user, requiresApproval, message }`. Agents start as `pending`. |
| `POST /auth/login` | Pending agents get a limited session (`user.status = "pending"`). Optional `role` = the sign-in tab; a mismatch returns `403 ROLE_MISMATCH`. Response adds `expiresIn`, `user.name`, `user.prcVerified`, `user.photoUrl`; `refreshToken` in the body when `REFRESH_TOKEN_TRANSPORT=body`. |
| `POST /auth/refresh`, `/auth/logout` | Accept the refresh token from the cookie or from the body (`{ refreshToken }`). |
| Password rule (register, change password, admin create) | 8 to 72 characters with at least one letter and one number (was: upper + lower + digit). |
| `GET /properties` | Shows published listings only; default status `available,reserved`. New filters: `type` (key or name), `location`, `maxBedrooms`, `minFloorArea`, `maxFloorArea`, `turnoverStage` (comma list), `maxHoaPerSqm`, `developmentId`, `agentId`, `status` (comma list), `sort=area_desc`. Min > max returns 400. |
| `GET /properties/:idOrSlug` | Accepts the id or the slug; adds `canReserve`; counts views. Unpublished listings are visible to the owner and admins only. |
| Listing responses | Add `slug`, `location`, `turnoverStage`, `hoaDuesPerSqm`, `tagline`, `badge`, `development`, `primaryImageUrl`, `type.key`, `address.locality`, `agent.name`, `agent.initials`, `agent.slug`, `agent.prcVerified`, `agent.photoUrl`; owner/admin also get `moderationStatus`, `moderationNote`, `viewCount` (and `inquiryCount` on `/mine`). `bathrooms` allows halves (1.5). |
| `POST /properties` | Agent listings go to admin review (`awaiting_review`, or `draft` with `saveAsDraft`); admin listings publish at once. Pending agents get `403 AGENT_NOT_VERIFIED`. New fields: `developmentId`, `turnoverStage`, `hoaDuesPerSqm`, `tagline`, `badge`, `address.locality`. |
| Reservations | Table `reservations_logs`; statuses `pending`, `confirmed`, `declined`, `cancelled`, `expired`; body `{ appointmentId?, note? }` to create and `{ status, decisionNote? }` to decide; 3-day lazy expiry; codes `RESERVATION_ALREADY_PENDING`, `PROPERTY_NOT_RESERVABLE`, `INVALID_STATUS_TRANSITION`. |
| `GET /inquiries` | Agents also see requests assigned to them; filters `routingStatus`, `unassigned`; responses add `priority`, `routingStatus`, `assignedAgent`, and `clientEmail` for staff. |
| `PATCH /users/:id` | `verified: true/false` sets or clears the PRC Verified label (and activates a pending agent). |
| `PATCH /users/me` | Adds `title` and `about`. |
| `GET /admin/stats` | Users by status include `pending`; reservations by status use the five new statuses. |
| `GET /property-types` | Adds `key` (`house-lot`, `condominium`, `townhouse`, `commercial`). |

## New routes

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/admin/activity` | admin | Admin activity log, newest first |
| GET | `/api/admin/analytics` | admin | Waiting queues and chart data: listings per location and type, requests per week (8 weeks) |
| GET | `/api/agents` | Public | Public agent directory: name, verified label, rating, listings, closed deals, areas. No contact or license data. |
| GET | `/api/agents/:idOrSlug` | Public | One agent profile with rating bars and latest reviews |
| GET | `/api/properties/:id/appointment-slots` | Public | Viewing time slots for one day (30-minute steps, 08:00-17:30 Manila) with availability |
| POST | `/api/auth/forgot-password` | Public | Ask an admin for a password reset (no email service; same answer for unknown emails) |
| GET | `/api/payment-records` | agent, admin | Payment log (admin: all; agent: own deals) |
| GET | `/api/payment-records/summary` | agent, admin | Totals, commission per agent and paid sales for the last 8 weeks |
| GET | `/api/payment-records/:id` | agent, admin |  |
| POST | `/api/payment-records` | agent, admin | Record a deal (starts pending; commission computed by the server) |
| PATCH | `/api/payment-records/:id` | admin | Admin: mark pending, paid or refunded; edit notes |
| DELETE | `/api/payment-records/:id` | admin |  |
| GET | `/api/developments` | Public | New-development projects; meta.summary has projects, totalUnits, startingPrice, readyForOccupancy |
| GET | `/api/developments/:idOrSlug` | Public | One project by id or slug, with its listed units count |
| POST | `/api/developments` | admin | Create a project with its address (admin) |
| PATCH | `/api/developments/:id` | admin | Update a project (admin) |
| DELETE | `/api/developments/:id` | admin | Delete a project (admin) |
| GET | `/api/health` | Public | Health check with database ping (200 or 503) |
| PATCH | `/api/inquiries/:id/route` | agent, admin | Request routing. Admin: assign agent, priority, status. Agent (owner or assignee): progress status. |
| GET | `/api/conversations` | Any signed-in | My conversations, latest first, with unread counts |
| GET | `/api/conversations/unread-count` | Any signed-in | Unread messages across all my conversations |
| GET | `/api/conversations/contacts` | Any signed-in | People I can message (different role, active) |
| POST | `/api/conversations` | Any signed-in | Open (or reuse) a conversation with a user, optionally about a listing, with a first message |
| GET | `/api/conversations/:id/messages` | Any signed-in | Messages in a conversation, oldest first |
| POST | `/api/conversations/:id/messages` | Any signed-in | Send a message (1 to 500 characters) |
| PATCH | `/api/conversations/:id/read` | Any signed-in | Mark the other person\'s messages as read |
| GET | `/api/notifications` | Any signed-in | My notifications, newest first (also the polling fallback) |
| GET | `/api/notifications/unread-count` | Any signed-in | Unread notification count for the bell |
| PATCH | `/api/notifications/:id/read` | Any signed-in | Mark one notification as read |
| POST | `/api/notifications/read-all` | Any signed-in | Mark all my notifications as read |
| GET (SSE) | `/api/events` | Public | Server-sent events stream (?token=<accessToken>) |
| POST | `/api/properties/:id/offers` | client | Make a price offer on a listing (client; recorded only) |
| GET | `/api/offers` | Any signed-in | Offers (client: own; agent: on own listings; admin: all) |
| GET | `/api/offers/:id` | Any signed-in | One offer |
| PATCH | `/api/offers/:id` | Any signed-in | Agent/admin: counter, accept or decline. Buyer: withdraw, or accept a counter-offer. |
| GET | `/api/properties/stats` | Public | Hero statistics computed from published listings |
| GET | `/api/properties/locations` | Public | Display locations with published listings (Location filter, chips) |
| GET | `/api/properties/review-queue` | admin | Admin listing review queue (default awaiting_review) |
| GET | `/api/properties/:idOrSlug` | Public (optional JWT) | Listing details by id or slug (public, optional JWT); includes canReserve |
| POST | `/api/properties/:id/submit` | agent, admin | Send a draft or revised listing to admin review |
| PATCH | `/api/properties/:id/moderation` | admin | Admin: publish, request revision, or reject a listing |
| GET | `/api/agents/:agentId/reviews` | Public (optional JWT) | Client reviews of an agent, newest first |
| PUT | `/api/agents/:agentId/reviews` | client | Write or update my review of an agent (one per client) |
| DELETE | `/api/reviews/:id` | client, admin | Delete my review (admin: any review) |
| POST | `/api/users/me/photo` | Any signed-in | Upload my profile photo (JPG or PNG, up to 2 MB) |
| DELETE | `/api/users/me/photo` | Any signed-in | Remove my profile photo |
| POST | `/api/users/:id/reset-password` | admin | Issue a temporary password (forgot-password flow; shown once) and sign the user out everywhere |
| GET | `/api/verification/agent/me` | agent | My agent application and its review status |
| PUT | `/api/verification/agent/me` | agent | Resubmit or renew my agent application (license fields + files license, gov_id, resume, nbi, photo, ptr, cpd?, org?) |
| GET | `/api/verification/buyer/me` | client | My buyer ID check and its review status |
| PUT | `/api/verification/buyer/me` | client | Submit or resubmit my ID check (phone, idType, idNumber, idConsent + file idPhoto) |
| GET | `/api/verification/summary` | admin | Counts waiting for a decision (admin badge) |
| GET | `/api/verification/agents` | admin | Agent applications (filter by status) |
| GET | `/api/verification/agents/:userId` | admin | One agent application with signed document links |
| PATCH | `/api/verification/agents/:userId` | admin | Approve (verified) or reject an agent application. Approval activates a pending account and sets the PRC Verified label. |
| PATCH | `/api/verification/agents/:userId/documents/:documentId` | admin | Approve or reject one agent document |
| GET | `/api/verification/buyers` | admin | Buyer ID checks (filter by status) |
| GET | `/api/verification/buyers/:userId` | admin | One buyer ID check with a signed photo link |
| PATCH | `/api/verification/buyers/:userId` | admin | Approve (verified) or reject a buyer ID check |

## All routes

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/admin/activity` | admin | Admin activity log, newest first |
| GET | `/api/admin/stats` | admin | Get admin dashboard summary statistics |
| GET | `/api/admin/analytics` | admin | Waiting queues and chart data: listings per location and type, requests per week (8 weeks) |
| GET | `/api/agents` | Public | Public agent directory: name, verified label, rating, listings, closed deals, areas. No contact or license data. |
| GET | `/api/agents/:idOrSlug` | Public | One agent profile with rating bars and latest reviews |
| GET | `/api/amenities` | Public | List all amenities |
| POST | `/api/amenities` | admin | Create an amenity (admin only) |
| PATCH | `/api/amenities/:id` | admin | Update an amenity (admin only) |
| DELETE | `/api/amenities/:id` | admin | Delete an amenity (admin only) |
| GET | `/api/` | Public | Health check |
| GET | `/api/appointment-statuses` | Public | List all appointment statuses |
| POST | `/api/properties/:id/appointments` | client | Book a property viewing appointment (client) |
| GET | `/api/properties/:id/appointment-slots` | Public | Viewing time slots for one day (30-minute steps, 08:00-17:30 Manila) with availability |
| GET | `/api/appointments` | Any signed-in | List appointments (client: own, agent: own listings, admin: all) |
| GET | `/api/appointments/:id` | Any signed-in | Get appointment details (involved client, listing agent, or admin) |
| PATCH | `/api/appointments/:id` | Any signed-in | Update appointment (client: reschedule/cancel own pending; agent/admin: status transitions) |
| DELETE | `/api/appointments/:id` | admin | Delete an appointment (admin cleanup only) |
| POST | `/api/auth/register` | Public | Create a client (active) or agent (pending admin approval) account. Does not sign in. |
| POST | `/api/auth/login` | Public | Log in. Pending agents get a limited session (status  |
| POST | `/api/auth/refresh` | Public | Rotate the refresh token and issue an access token |
| POST | `/api/auth/logout` | Public | Revoke the refresh token and clear the cookie |
| POST | `/api/auth/forgot-password` | Public | Ask an admin for a password reset (no email service; same answer for unknown emails) |
| GET | `/api/auth/me` | Any signed-in | Get the currently authenticated user profile |
| GET | `/api/payment-records` | agent, admin | Payment log (admin: all; agent: own deals) |
| GET | `/api/payment-records/summary` | agent, admin | Totals, commission per agent and paid sales for the last 8 weeks |
| GET | `/api/payment-records/:id` | agent, admin |  |
| POST | `/api/payment-records` | agent, admin | Record a deal (starts pending; commission computed by the server) |
| PATCH | `/api/payment-records/:id` | admin | Admin: mark pending, paid or refunded; edit notes |
| DELETE | `/api/payment-records/:id` | admin |  |
| GET | `/api/developments` | Public | New-development projects; meta.summary has projects, totalUnits, startingPrice, readyForOccupancy |
| GET | `/api/developments/:idOrSlug` | Public | One project by id or slug, with its listed units count |
| POST | `/api/developments` | admin | Create a project with its address (admin) |
| PATCH | `/api/developments/:id` | admin | Update a project (admin) |
| DELETE | `/api/developments/:id` | admin | Delete a project (admin) |
| GET | `/api/favorites` | client | List logged-in client favorited properties |
| POST | `/api/favorites` | client | Add a property to client favorites (idempotent) |
| DELETE | `/api/favorites/:propertyId` | client | Remove a property from client favorites |
| GET | `/api/health` | Public | Health check with database ping (200 or 503) |
| POST | `/api/properties/:id/inquiries` | client | Submit a property inquiry (client) |
| GET | `/api/inquiries` | Any signed-in | List inquiries (client: own, agent: own listings, admin: all) |
| GET | `/api/inquiries/:id` | Any signed-in | Get inquiry details (involved client, listing agent, or admin) |
| GET | `/api/inquiries/:id/messages` | Any signed-in | List messages in an inquiry thread chronologically |
| POST | `/api/inquiries/:id/messages` | Any signed-in | Post a reply in an inquiry thread (auto-transitions new/read to replied for agent/admin) |
| PATCH | `/api/inquiries/:id` | agent, admin | Update inquiry status (read or closed; agent owner or admin) |
| PATCH | `/api/inquiries/:id/route` | agent, admin | Request routing. Admin: assign agent, priority, status. Agent (owner or assignee): progress status. |
| DELETE | `/api/inquiries/:id` | admin | Delete an inquiry (admin only) |
| GET | `/api/conversations` | Any signed-in | My conversations, latest first, with unread counts |
| GET | `/api/conversations/unread-count` | Any signed-in | Unread messages across all my conversations |
| GET | `/api/conversations/contacts` | Any signed-in | People I can message (different role, active) |
| POST | `/api/conversations` | Any signed-in | Open (or reuse) a conversation with a user, optionally about a listing, with a first message |
| GET | `/api/conversations/:id/messages` | Any signed-in | Messages in a conversation, oldest first |
| POST | `/api/conversations/:id/messages` | Any signed-in | Send a message (1 to 500 characters) |
| PATCH | `/api/conversations/:id/read` | Any signed-in | Mark the other person\'s messages as read |
| GET | `/api/meta/barangays` | Public | List all 86 official Butuan City barangays |
| GET | `/api/notifications` | Any signed-in | My notifications, newest first (also the polling fallback) |
| GET | `/api/notifications/unread-count` | Any signed-in | Unread notification count for the bell |
| PATCH | `/api/notifications/:id/read` | Any signed-in | Mark one notification as read |
| POST | `/api/notifications/read-all` | Any signed-in | Mark all my notifications as read |
| GET (SSE) | `/api/events` | Public | Server-sent events stream (?token=<accessToken>) |
| POST | `/api/properties/:id/offers` | client | Make a price offer on a listing (client; recorded only) |
| GET | `/api/offers` | Any signed-in | Offers (client: own; agent: on own listings; admin: all) |
| GET | `/api/offers/:id` | Any signed-in | One offer |
| PATCH | `/api/offers/:id` | Any signed-in | Agent/admin: counter, accept or decline. Buyer: withdraw, or accept a counter-offer. |
| GET | `/api/properties` | Public (optional JWT) | Search published listings (public, optional JWT). Default status: available,reserved |
| GET | `/api/properties/stats` | Public | Hero statistics computed from published listings |
| GET | `/api/properties/locations` | Public | Display locations with published listings (Location filter, chips) |
| GET | `/api/properties/mine` | agent | My listings in every status, with review status, views and inquiry counts |
| GET | `/api/properties/review-queue` | admin | Admin listing review queue (default awaiting_review) |
| GET | `/api/properties/:idOrSlug` | Public (optional JWT) | Listing details by id or slug (public, optional JWT); includes canReserve |
| POST | `/api/properties` | agent, admin | Create a listing. Agent listings go to admin review (or draft); admin listings publish at once. |
| PATCH | `/api/properties/:id` | agent, admin | Update a listing (owner agent or admin) |
| POST | `/api/properties/:id/submit` | agent, admin | Send a draft or revised listing to admin review |
| PATCH | `/api/properties/:id/moderation` | admin | Admin: publish, request revision, or reject a listing |
| PATCH | `/api/properties/:id/status` | agent, admin | Update availability (owner agent or admin) |
| PUT | `/api/properties/:id/amenities` | agent, admin | Replace amenities on a listing (owner agent or admin) |
| DELETE | `/api/properties/:id` | agent, admin | Soft-delete a listing (owner agent or admin) |
| POST | `/api/properties/:id/images` | agent, admin | Upload an image for a property listing (owner agent or admin) |
| PATCH | `/api/properties/:id/images/:imageId` | agent, admin | Update property image metadata or set as primary (owner agent or admin) |
| DELETE | `/api/properties/:id/images/:imageId` | agent, admin | Delete a property image (owner agent or admin) |
| GET | `/api/property-types` | Public | List all property types |
| POST | `/api/property-types` | admin | Create a property type (admin only) |
| PATCH | `/api/property-types/:id` | admin | Update a property type (admin only) |
| DELETE | `/api/property-types/:id` | admin | Delete a property type (admin only) |
| POST | `/api/properties/:id/reservations` | client | Request a property reservation (client) |
| GET | `/api/reservations` | Any signed-in | List reservations (client: own, agent: own listings, admin: all) |
| GET | `/api/reservations/:id` | Any signed-in | Get reservation details (involved client, listing agent, or admin) |
| PATCH | `/api/reservations/:id` | Any signed-in | Change status. Owning agent or admin: confirm or decline a pending request, cancel a confirmed one. Client: cancel own request. |
| GET | `/api/agents/:agentId/reviews` | Public (optional JWT) | Client reviews of an agent, newest first |
| PUT | `/api/agents/:agentId/reviews` | client | Write or update my review of an agent (one per client) |
| DELETE | `/api/reviews/:id` | client, admin | Delete my review (admin: any review) |
| GET | `/api/roles` | admin | List all roles |
| GET | `/api/users/me` | Any signed-in | Get current user profile |
| PATCH | `/api/users/me` | Any signed-in | Update current user profile |
| POST | `/api/users/me/photo` | Any signed-in | Upload my profile photo (JPG or PNG, up to 2 MB) |
| DELETE | `/api/users/me/photo` | Any signed-in | Remove my profile photo |
| POST | `/api/users/:id/reset-password` | admin | Issue a temporary password (forgot-password flow; shown once) and sign the user out everywhere |
| PATCH | `/api/users/me/password` | Any signed-in | Change current user password |
| GET | `/api/users` | admin | List users with pagination and filters |
| POST | `/api/users` | admin | Create an agent or admin account |
| GET | `/api/users/:id` | admin | Get user by id |
| PATCH | `/api/users/:id` | admin | Update user fields, status, or role |
| DELETE | `/api/users/:id` | admin | Soft-delete a user |
| GET | `/api/verification/agent/me` | agent | My agent application and its review status |
| PUT | `/api/verification/agent/me` | agent | Resubmit or renew my agent application (license fields + files license, gov_id, resume, nbi, photo, ptr, cpd?, org?) |
| GET | `/api/verification/buyer/me` | client | My buyer ID check and its review status |
| PUT | `/api/verification/buyer/me` | client | Submit or resubmit my ID check (phone, idType, idNumber, idConsent + file idPhoto) |
| GET | `/api/verification/summary` | admin | Counts waiting for a decision (admin badge) |
| GET | `/api/verification/agents` | admin | Agent applications (filter by status) |
| GET | `/api/verification/agents/:userId` | admin | One agent application with signed document links |
| PATCH | `/api/verification/agents/:userId` | admin | Approve (verified) or reject an agent application. Approval activates a pending account and sets the PRC Verified label. |
| PATCH | `/api/verification/agents/:userId/documents/:documentId` | admin | Approve or reject one agent document |
| GET | `/api/verification/buyers` | admin | Buyer ID checks (filter by status) |
| GET | `/api/verification/buyers/:userId` | admin | One buyer ID check with a signed photo link |
| PATCH | `/api/verification/buyers/:userId` | admin | Approve (verified) or reject a buyer ID check |
