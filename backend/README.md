# E-commerce Backend API

A production-ready E-commerce backend built with Node.js, Express.js, and MongoDB.

## Features

- **Admin Authentication**: JWT-based auth with access and refresh tokens
- **Product Management**: Full CRUD operations with search and filtering
- **Bulk Product Upload**: Excel (.xlsx) file upload with validation
- **User Management**: Registration, login, profile management
- **Shopping Cart**: Add, update, remove items
- **Order Management**: Create orders from cart, track status
- **Coupon System**: Create and apply discount coupons
- **Shipping Integration**: Shiprocket integration for shipment creation and tracking
- **Security**: JWT auth, input validation, rate limiting, Helmet, CORS

## Tech Stack

- Node.js
- Express.js
- MongoDB with Mongoose
- JWT Authentication
- Multer (file upload)
- XLSX (Excel parsing)

## Project Structure

```
/config         - Database configuration
/controllers    - Request handlers
/middleware    - Auth, validation, error handling
/models         - Mongoose schemas
/routes         - API route definitions
/services       - Business logic
/utils          - Helpers and validation schemas
/uploads        - File upload directory
```

## Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```

3. Create `.env` file (copy from `.env.example`):
   ```bash
   cp .env.example .env
   ```

4. Update environment variables in `.env`

5. Start MongoDB locally or provide MongoDB Atlas connection string. **Must be a replica set** — order
   creation and settlement runs use multi-document transactions, which a standalone `mongod` cannot run.
   Atlas is always a replica set already; for local development, initialize one once:
   ```bash
   # mongod.conf needs:  replication:\n  replSetName: rs0
   mongod --config /path/to/mongod.conf --fork
   mongosh --eval "rs.initiate()"
   ```

## Running the Application

Development mode:
```bash
npm run dev
```

Production mode:
```bash
npm start
```

## API Endpoints

### Authentication
Each portal has its own credential endpoints. The account role is decided by the endpoint, never by the request body.

- `POST /api/auth/register` - Customer registration (always role `user`)
- `POST /api/auth/login` - Customer / storefront login
- `POST /api/auth/seller/register` - Seller registration (role `seller`, `sellerStatus: pending`)
- `POST /api/auth/seller/login` - Seller portal login (rejects non-seller and blocked accounts)
- `POST /api/auth/admin/login` - Admin login (admins collection only)
- `POST /api/auth/refresh` - Refresh access token (`{ refreshToken }`)
- `GET /api/auth/profile` - Get current account (auth required)
- `PUT /api/auth/profile` - Update profile. Customers: `name`, `phone`, `address`. Admins: `name`, and `email` / `password` together with `currentPassword`.

- `POST /api/auth/verify-email` / `POST /api/auth/seller/verify-email` - `{ email, otp }` confirms the 6-digit code sent at registration and returns tokens
- `POST /api/auth/resend-otp` - `{ email }` re-sends the verification code (60 s cooldown, 5 per hour)
- `POST /api/auth/forgot-password` - `{ email }` sends a reset code (always 200; never reveals whether the account exists)
- `POST /api/auth/verify-reset-otp` - `{ email, otp }` returns a 15-minute single-use `resetToken`
- `POST /api/auth/reset-password` - `{ resetToken, password, confirmPassword }`

Email verification is enforced whenever the mail integration (Admin → Integrations) is enabled and configured.
Registration then returns `{ requiresVerification: true, email }` instead of tokens, and login answers
`403 { code: "EMAIL_NOT_VERIFIED" }` until the code is confirmed. Without a working mail setup accounts are
activated immediately (a warning is logged). Accounts created before this feature are marked verified by a
startup migration.

Login, register, OTP and refresh endpoints are rate limited per IP (`AUTH_RATE_LIMIT_*`).

### Products
- `GET /api/products` - Get all products (`?brand=<brandId>` filters by brand)
- `GET /api/products/:id` - Get product by ID
- `GET /api/products/slug/:slug` - Get product by slug
- `POST /api/products` - Create product (approved seller with a verified brand, or admin)
- `PUT /api/products/:id` - Update product (owning seller, or admin)
- `DELETE /api/products/:id` - Delete product (owning seller, or admin)
- `POST /api/products/upload` - Bulk upload products (approved seller with a verified brand, or admin)
- `GET /api/products/categories` - Get all categories
- `GET /api/products/brands` - Get all verified, active brands

A product's `brand` is always the caller's own verified `Brand` — it is never accepted as a field in the
request body. A seller cannot create or bulk-upload products until their `Brand` (see below) has been
verified by an admin, in addition to their own `sellerStatus: approved` gate.

**Low stock alerts.** Every product has its own `lowStockThreshold` (default 10, seller-editable — see the
"Update Stock" dialog on the seller Inventory page). There's no stored "already notified" flag: the check
happens once, inline, at the exact moment `orderService.createOrder` decrements stock, comparing the
pre- and post-decrement values against the threshold — only an order that takes stock from *at or above*
threshold to *below* it fires a `low_stock` email to the seller. This means it never re-notifies on every
subsequent order once already low, and automatically re-arms the moment stock goes back above threshold via
any restock, cancellation or return, with no extra bookkeeping. `GET /api/seller/products/low-stock` returns
the actual list (not just a count) of a seller's products currently at or below their threshold.

### Brands
Flipkart/Nykaa-style curated marketplace: each seller owns exactly one `Brand`, verified independently of
their KYC. A product always belongs to its seller's own brand — sellers can never list under a brand they
don't own, and admins acting on a seller's behalf must name both `sellerId` and `brandId` explicitly.

- `GET /api/brands` - Public: verified + active brands. Admin (authenticated): all brands, `?status=` filters
- `GET /api/brands/:idOrSlug` - Public storefront lookup by slug (or by id for admins)
- `GET /api/seller/brand` - Get my brand profile, or `null` if not created yet (seller)
- `PUT /api/seller/brand` - Create or update my brand `{ name, logo, description, story, category, website, socialLinks }` (seller). Editing an already-verified brand reopens it as `under_review`
- `PUT /api/brands/:id` - Correct a brand's fields / suspend via `isActive` (admin)
- `PATCH /api/brands/:id/review` - `{ status: verified | rejected | under_review, reason? }` (admin)

### Cart
- `GET /api/cart` - Get user cart
- `POST /api/cart` - Add item to cart
- `PUT /api/cart/:itemId` - Update cart item quantity
- `DELETE /api/cart/:itemId` - Remove item from cart
- `DELETE /api/cart` - Clear cart

### Orders
A checkout can span several sellers. `POST /api/orders` creates one parent `Order` (payment, shipping
address, totals) plus one `SellerOrder` per seller in the cart — each with its own status, shipment,
subtotal and payable amount. The platform charges sellers 0% commission: `payableAmount` is the seller's
item subtotal with no platform deduction (the platform's revenue is the buyer shipping fee, which stays on
the parent `Order` as `shippingCost`). Fulfilment happens per seller sub-order (below); the parent order is
read-only for status — its `orderStatus` in API responses is computed as the least-progressed of its
non-cancelled sub-orders ("delivered" only once every seller's part is delivered), or `cancelled` only when
every sub-order is cancelled.

**Concurrency safety.** `createOrder` runs inside a MongoDB transaction, and stock/coupon-usage are each
claimed with an atomic `findOneAndUpdate` guarded by the current value (`stock: { $gte: qty }` /
`$expr: usedCount < usageLimit`), not a separate read-then-write — two simultaneous checkouts for the last
unit of a product (or the last use of a coupon) can never both succeed, and a failure partway through (a
later item out of stock, a coupon that just got exhausted) rolls back everything already claimed in that
same attempt, including stock. This requires MongoDB to run as a replica set (even a single-node one — see
"Local development" below); a standalone `mongod` cannot run transactions.

**Idempotency.** `POST /api/orders` accepts an optional `idempotencyKey` (the storefront sends a fresh
UUID generated once per visit to the checkout page). A retried request with the same key — a network
retry, a double-click, a resubmit — returns the original order instead of creating a second one, enforced
by a partial unique index on `Order{userId, idempotencyKey}` (partial, not sparse: a *compound* sparse
index only skips a document when *every* indexed field is missing, and `userId` is never missing, so a
plain sparse index would still collide across every order with no key).

- `POST /api/orders` - Create order from cart `{ ..., idempotencyKey? }` (auth)
- `GET /api/orders` - Get my orders, each with its `sellerOrders[]` (auth)
- `GET /api/orders/:id` - Get order by ID — a seller viewer sees only their own sub-order, never another seller's
- `GET /api/orders/all` - Get all orders with every sub-order nested (admin)
- `GET /api/orders/:id/track` - Tracking for every seller sub-order on an order you can view (one shipment per seller)
- `GET /api/orders/track/:shipmentId` - Track one shipment by id (auth; resolved to its seller sub-order and permission-checked)
- `POST /api/orders/:id/cancel` - Customer cancels every still-cancellable (pending/processing) sub-order; already-shipped sub-orders are left alone (partial cancellation)
- `POST /api/orders/:id/return` - Request a return `{ reason }` — creates one `ReturnCase` per eligible (delivered, inside that seller's return window) sub-order; ineligible ones are skipped, not errored, unless none qualify
- `POST /api/orders/apply-coupon` - Apply coupon

### Seller Orders
- `GET /api/seller-orders` - My sub-orders (seller)
- `GET /api/seller-orders/:id` - One sub-order (owning seller, or admin)
- `PATCH /api/seller-orders/:id/status` - `{ status }` — `pending → processing → shipped → in_transit → out_for_delivery → delivered`, or `failed_delivery`/`rto`/`cancelled` (owning approved seller, restricted to the allowed next steps; admin may set any status as a correction). In normal operation the courier states (`shipped` onward) are driven by the Shiprocket webhook below, not a manual click — see Settlement's "Double-processing protection" note, since the exact same compare-and-swap core (`sellerOrderService.applyStatusChange`) backs both paths.
- `POST /api/seller-orders/:id/shipment` - `{ pickupLocationId? }` — creates the Shiprocket shipment for this sub-order and books a courier/AWB in the same call (owning approved seller, or admin). Omitting `pickupLocationId` uses whatever was auto-stamped on the sub-order at checkout (the seller's then-default location); passing one lets the seller ship from a different one of their own locations instead. AWB assignment is best-effort — a shipment can exist with no courier yet assigned if none is currently serviceable for that pincode; the seller can retry.
- `GET /api/seller-orders/:id/track` - Track this sub-order's shipment (proxies Shiprocket's live tracking API — for the platform's own record of status, prefer the `status`/`awb`/`trackingUrl` fields already on the sub-order, kept current by the webhook)

### Shipping webhook
- `POST /api/webhooks/shiprocket` - Courier status push from Shiprocket. Outside the normal JWT `authenticate` chain entirely (Shiprocket isn't a logged-in user) — instead gated by a shared secret set in both `SHIPROCKET_WEBHOOK_SECRET` and Shiprocket's dashboard (Settings > API > Webhooks), echoed back on the `x-api-key` header of every call. Always responds `200` once the secret checks out, even when there's nothing to do (unknown shipment id, unrecognized status text) or the event is deliberately ignored (see below) — Shiprocket retries non-2xx responses, and none of those cases are transient failures a retry would fix.

  Safety guarantees, all enforced in `sellerOrderService.applyCourierStatus`:
  - **Idempotent** — the same event replayed any number of times (Shiprocket's own retries, or a duplicate delivery) applies its side effects (settlement accrual, restock) at most once, via the same compare-and-swap used by the manual status route.
  - **Forward-only** — an out-of-order or stale event (e.g. a delayed "In Transit" arriving after "Out for Delivery" already landed) is silently ignored rather than dragging status backwards. `failed_delivery`/`rto`/`cancelled` are the one exception, reachable from any shipped-or-later state, since a courier can fail or trigger a return from several points.
  - **Terminal is terminal** — once `delivered`/`cancelled`/`returned`/`rto`, no further webhook event changes it.

  The mapping from Shiprocket's free-text status strings (`current_status`) to this app's status enum (`sellerOrderService.mapCourierStatus`) was built from their documented vocabulary, not verified against a live account's real payloads — treat it as a starting point to refine once real traffic arrives, not a guarantee every phrasing is covered.

### Dispatch SLA Enforcement
Every `SellerOrder` is stamped with a `dispatchDeadline` at checkout (`now + seller's agreed dispatch-time-days`,
default 2), computed once in `orderService.createOrder` from that seller's own `SellerProfile.agreement.sla`.
`sellerOrderService`'s `getMine`/`getOne` responses carry a live, computed-on-read `isDispatchOverdue` flag for
any UI to show immediately — the same established pattern as `Complaint.isOverdue` and `ReturnCase.isOverdue`.

Unlike those two, dispatch overdue also gets a real background job, not just a read-time flag: an hourly
`node-cron` sweep (`jobs/slaEnforcement.js`, started once from `index.js`) finds every still-`pending`/
`processing` sub-order past its deadline, atomically claims each one exactly once (`findOneAndUpdate` on
`slaViolatedAt: null` — a claim that survives the sweep crashing mid-run), emails the seller, and increments a
durable `SellerProfile.slaRecord.dispatchViolationCount`. Crossing `slaViolationsBeforeAdminAlert` (admin
setting, default 3) emails admin; crossing `slaViolationsBeforeFlag` (default 5) additionally sets
`slaRecord.flaggedForReview: true`. Nothing here suspends or blocks a seller automatically — flagging only
surfaces the account for admin to review and act on by hand (Sellers page shows a "Flagged for Review" count
and a badge per seller).

- `GET /api/seller/performance` - Computed-on-demand metrics for the logged-in seller: `dispatchSlaCompliance`,
  cancellation/return/complaint rates, plus the durable `dispatchViolationCount`/`flaggedForReview` from
  `slaRecord` (seller)
- `GET /api/seller/profile/:userId/performance` - Same, for any seller (admin)

### Returns &amp; Refunds
One `ReturnCase` per seller sub-order (see Orders above) — a return is that seller's own problem to review
and inspect, never something another seller in the same checkout sees.

Flow: `requested` → seller `approved`/`rejected` → (if approved) a real reverse pickup is booked with
Shiprocket (`pickup_scheduled`) → courier collects it (`picked_up`) → `in_transit` back to the seller →
seller marks it `received` with an inspection result → admin processes the `refunded`. The intermediate
pickup states are real logistics tracking, not a relabeling of "received" — `received` is set only by the
seller's own explicit confirmation, since whether an item actually came back sellable is a judgment call,
never inferred from a courier status. Pickup progression is currently advanced manually (by the seller or
admin), not webhook-driven like forward shipments (see Shipping webhook above) — a reasonable next step,
not yet built.

The refund itself is platform-controlled, not the seller's call. The refund amount is the sub-order's
`payableAmount`; if the sale was already accrued, a negative `refund` ledger entry for that amount reverses
it — see Settlement above. Stock is only
restored if the inspection passed; a failed inspection needs `override: true` from admin to still refund.
The parent `Order.paymentStatus` rolls up too: `partially_refunded` once at least one (but not all) of its
sellerOrders has refunded, `refunded` once every one of them has (see `returnService.syncOrderPaymentStatus`)
— there's no real payment gateway yet, so this is the accounting a future gateway integration will plug into,
not evidence money has actually moved (see architecture audit).

**Return timeout.** A return sitting at `requested` longer than `returnResponseHours` (admin-configurable,
default 48h) comes back with `isOverdue: true` — same computed-on-read pattern as `Complaint.isOverdue`, no
background job. `GET /api/returns/admin/all?overdueOnly=true` filters to just those. An admin can
`PATCH /api/returns/:id/escalate` to mark one as taken over (`escalatedAt`/`escalatedBy`) — a note for the
admin team, not a status change, since an admin could already act on any return regardless (admin bypasses
the seller-only status checks on every return endpoint).

- `GET /api/returns` - My own return requests, across every order (customer)
- `GET /api/returns/:id` - One case (the owning customer, owning seller, or admin)
- `GET /api/returns/admin/all` - Every case, `?status=` and `?overdueOnly=true` filters (admin)
- `POST /api/returns/:id/refund` - `{ override? }` — finalize the refund; requires `received` + inspection `pass` unless overridden (admin)
- `PATCH /api/returns/:id/escalate` - Mark an overdue (or otherwise stuck) case as taken over (admin)
- `GET /api/seller/returns` - Incoming return requests against my sub-orders (seller)
- `PATCH /api/seller/returns/:id/review` - `{ decision: approved | rejected, reason? }` — approving attempts to book a reverse pickup automatically, best-effort (owning seller, or admin)
- `POST /api/seller/returns/:id/schedule-pickup` - Retry booking a reverse pickup if the automatic attempt at approval didn't succeed (owning seller, or admin)
- `PATCH /api/seller/returns/:id/pickup-status` - `{ status: picked_up | in_transit }` — manually advance a scheduled pickup (owning seller, or admin)
- `PATCH /api/seller/returns/:id/received` - `{ inspectionResult: pass | fail, note? }` — valid from `approved` through `in_transit` (owning seller, or admin)

### Complaints
One `Complaint` per seller sub-order, with a shared message thread the customer, seller and admin all post
into (see architecture spec §19). Escalation is admin-driven, not automatic — there's no background job in
this codebase to flip status on a timer. Instead, every complaint response carries a computed `isOverdue`
(open longer than `complaintSlaHours`) so admin can see and act on stale ones without a cron.

- `POST /api/complaints` - `{ sellerOrderId, category?, description }` — raise a complaint (customer)
- `GET /api/complaints` - My own complaints (customer)
- `GET /api/complaints/:id` - One complaint (the owning customer, owning seller, or admin)
- `GET /api/complaints/admin/all` - Every complaint, each with `isOverdue` (admin)
- `POST /api/complaints/:id/messages` - `{ message }` — post into the shared thread (owning customer, owning seller, or admin)
- `PATCH /api/complaints/:id/escalate` - Admin pulls a complaint into active escalation (admin)
- `PATCH /api/complaints/:id/resolve` - `{ resolution? }` (admin)
- `GET /api/seller/complaints` - Incoming complaints against my sub-orders (seller)
- `PATCH /api/seller/complaints/:id/resolve` - `{ resolution? }` (owning seller, or admin)

### Reviews
One `Review` per customer per product — resubmitting (same customer, same product) updates the existing
review in place and resets it back to `pending`, rather than creating a duplicate. Every review requires
admin moderation before it's public: `Product.rating`/`reviewCount` are a stored aggregate recomputed from
`approved` reviews only (`reviewService.recomputeProductRating`), never computed live on every product read —
so approving, rejecting, or a customer resubmitting an already-approved review all trigger a recompute.

Creating a review requires a **verified purchase**: the customer must have a `delivered` SellerOrder
containing that product (`reviewService.hasVerifiedPurchase`) — there is no way to review a product never
bought, and no seller-side or admin-side way to submit a review on a customer's behalf.

- `GET /api/products/:id/reviews` - Approved reviews for a product, plus the caller's own review at any
  status if logged in (public, optional auth)
- `POST /api/products/:id/reviews` - `{ rating, comment }` — create or resubmit my own review (customer,
  requires a delivered order for this product)
- `GET /api/reviews` - Every review, newest first (admin moderation queue)
- `PATCH /api/reviews/:id/status` - `{ status: pending | approved | rejected }` (admin)
- `GET /api/seller/reviews` - Every review left on any of my own products — never another seller's (seller)

### Wishlist
One `Wishlist` per customer (`{userId, items: [{productId, addedAt}]}`), same shape as `Cart` — adding a
product already saved is a no-op rather than a duplicate entry.

- `GET /api/wishlist` - My wishlist, with each item's product populated (customer)
- `POST /api/wishlist` - `{ productId }` — save a product (customer)
- `DELETE /api/wishlist/:productId` - Remove a saved product (customer)

### Platform Settings (admin)
- `GET /api/settings` - Current business rules (admin): `settlementCycleDays` (default 14), `ticketFirstResponseHours` (default 24), `complaintSlaHours` (default 48), `returnResponseHours` (default 48), `refundResponseHours` (default 72), `slaViolationsBeforeAdminAlert` (default 3), `slaViolationsBeforeFlag` (default 5), `supportEmail` (default empty). There is no commission setting: the platform charges sellers 0%.
- `GET /api/settings/public` - `{ supportEmail }` only, for the storefront's Contact / Terms / Privacy pages (no auth)
- `PUT /api/settings` - `{ settlementCycleDays?, ticketFirstResponseHours?, complaintSlaHours?, returnResponseHours?, refundResponseHours?, slaViolationsBeforeAdminAlert?, slaViolationsBeforeFlag?, supportEmail? }` (admin). The two SLA-violation thresholds only affect the next hourly sweep, never past violations already counted.

### Settlement
A `SellerOrder` accrues to its seller's ledger the moment it's marked `delivered` (never at checkout — a
cancelled order never accrues): a single `sale` entry for +subtotal. There is no commission deduction (0%
commission); the `commission` ledger type is no longer posted and stays in the enum only so entries written
before commission was removed still load. Entries are immutable (`SettlementLedgerEntry` is append-only;
corrections are new offsetting entries, never edits).
Money sits for `settlementCycleDays` after delivery (a holdback for returns/disputes) before an admin-triggered
cycle sweeps it into a `Payout`. There's no live payment aggregator wired up yet, so a `Payout` is created
`pending` and an admin confirms the actual bank transfer manually.

**Double-processing protection.** A unique index on `SettlementLedgerEntry{sellerOrder, type}` means a
sellerOrder can only ever post one `sale` and one `refund` — accrual and refund posting are
both wrapped in a transaction and treat a duplicate-key error as "already done," not a failure, so retrying
either (e.g. re-saving a status) is always safe. `runSettlementCycle` claims each seller's entries into a
`Payout` inside its own transaction (create the `Payout`, then `updateMany` the entries with a `payout: null`
guard, verifying every targeted entry was actually claimed) — a unique index on
`Payout{seller, periodStart, periodEnd}` is the backstop in case two runs ever computed an identical period.
Two admins clicking "run settlement" at the same moment produce exactly one `Payout`; the second run's
response simply reports 0 created for that seller rather than erroring or double-paying. The same
compare-and-swap pattern protects `SellerOrder.status` itself (`sellerOrderService.updateStatus`) — two
concurrent requests marking the same sub-order `delivered` or `cancelled` cannot both run the accrual or
restock side effect; the loser sees its change was already made and returns the current state instead.

- `GET /api/seller/settlement` - My ledger entries + payout history + summary (seller)
- `GET /api/admin/settlements` - Every seller's running balance: total sales, pending payable (admin)
- `POST /api/admin/settlements/run` - Sweep everything past the holdback window into payouts (admin)
- `GET /api/admin/settlements/payouts` - List all payouts (admin)
- `PATCH /api/admin/settlements/payouts/:id/mark-paid` - `{ referenceId? }` — confirm a manual bank transfer (admin)

### Seller Onboarding (KYC)
Flipkart-style seller registration. Progress is computed server-side
(`utils/onboardingProgress.js`) and returned with every response as
`{ profile, progress }` so the seller panel's progress bar always matches the server.

Sections: contact, business (type-specific fields: individual / proprietorship /
partnership / LLP / private & public limited), tax (GSTIN, PAN, business PAN),
registeredAddress, pickupLocations (each with its own `locationId`), bank,
documents, grievanceOfficer, agreement (Terms + Seller Agreement + SLA).

- `GET /api/seller/profile` - Get my onboarding profile + progress (seller)
- `PUT /api/seller/profile` - Save one or more sections `{ contact?, business?, tax?, registeredAddress?, bank?, grievanceOfficer?, agreement? }` (seller)
- `POST /api/seller/profile/submit` - Submit for verification (requires 100%) (seller)
- `POST /api/seller/profile/pickup-locations` - Add pickup location (seller)
- `PUT /api/seller/profile/pickup-locations/:locationId` - Update pickup location (seller)
- `DELETE /api/seller/profile/pickup-locations/:locationId` - Remove pickup location (seller)
- `POST /api/seller/profile/documents` - Upload a KYC document; multipart `type` + `document` (image/PDF ≤ 5MB). Types: gstCertificate, panDocument, businessPanDocument, cancelledCheque, signature, addressProof, incorporationCertificate (seller)
- `DELETE /api/seller/profile/documents/:type` - Remove a document (seller)
- `GET /api/seller/profile/:userId` - View a seller's onboarding profile (admin)
- `PATCH /api/seller/profile/:userId/review` - `{ status: under_review | approved | rejected, reason? }` (admin)
- `GET /api/users?role=seller` now includes an `onboarding` summary per seller; `GET /api/users/:id` includes `sellerProfile` for sellers.

Uploaded documents are stored in `uploads/seller-docs/` (git-ignored). They are **not** served by the public
`/uploads` static route. API responses replace stored paths with short-lived signed links of the form
`GET /api/seller/documents/:filename?t=<token>` (lifetime `DOCUMENT_URL_TTL`, default 30m); the same route
also accepts a Bearer token belonging to the owning seller or an admin.

Sellers can sign in and complete onboarding immediately, but product, image-upload, order-status and shipment
endpoints require `sellerStatus: approved` (set by an admin via `PATCH /api/users/:id/status`).

**Pickup locations after onboarding.** The same three endpoints above aren't onboarding-only — the seller
frontend now also has a standalone `/locations` page (`seller/src/app/pages/Locations.tsx`) built on the
same `PickupLocationsManager` component the onboarding step uses, so adding a second warehouse later
doesn't require re-entering the onboarding wizard.

**Fulfillment location on an order.** `orderService.createOrder` stamps each new `SellerOrder` with that
seller's *default* pickup location at the moment of creation (`pickupLocationId`/`pickupLocationName`,
snapshotted at creation — a later rename/delete of the location doesn't change past
orders). This does **not** mean per-location inventory exists: `Product.stock` is one global number for the
seller's whole catalog regardless of how many pickup locations they have; this field only records where a
shipment physically originates from. Which location an order ships from is re-selectable up until shipment
creation (see Seller Orders below).

### Integrations (admin)
Configured from **Admin → Integrations**. Secrets are encrypted with `SETTINGS_ENCRYPTION_KEY` before being stored.
- `GET /api/integrations/mail` - Mail settings (API key masked), notification catalog and current toggles
- `PUT /api/integrations/mail` - Save ZeptoMail settings (`apiKey`, `host`, `fromAddress`, `fromName`, `adminEmail`, links) and `notifications` on/off map
- `POST /api/integrations/mail/test` - `{ to }` sends a test email and records the result
- `GET /api/integrations/mail/templates/:key/preview` - Rendered HTML of a template with sample data

Email templates live in `templates/email/*.html` (layout in `layout.html`, shared pieces in `partials/`), and the
catalog of notifications — trigger, recipient, subject, default state — is `templates/email/index.js`. Add a new
notification by adding an HTML file plus a catalog entry, then call `mailService.notifyAsync('<key>', { to, data })`
from the relevant flow. Sending is fire-and-forget and never fails a request.

### Coupons
A coupon is either platform-wide (`seller: null`, created by admin — the platform absorbs the discount) or
one seller's own promotion (`seller` set, created by that seller — the discount comes out of *their own*
payable at checkout, and only ever discounts their own items in a multi-seller cart, never anyone else's).
`seller` is always stamped from the session, never accepted in the request body.

- `POST /api/coupons/validate` - Check a single code `{ code }` (auth)
- `POST /api/coupons` - Create a platform-wide coupon (admin)
- `GET /api/coupons` - List coupons, each with its owning `seller` populated if any (admin)
- `GET /api/coupons/:id` - Get coupon by ID (admin)
- `PUT /api/coupons/:id` - Update coupon (admin)
- `DELETE /api/coupons/:id` - Delete coupon (admin)
- `GET /api/seller/coupons` - My own coupons (seller)
- `POST /api/seller/coupons` - Create my own coupon (approved seller)
- `PUT /api/seller/coupons/:id` - Update my own coupon (approved seller)
- `DELETE /api/seller/coupons/:id` - Delete my own coupon (approved seller)

Seller UI: `seller/src/app/pages/Promotions.tsx` — create, activate/deactivate, and delete a seller's own coupons.
Customer UI: the coupon box on `user/src/app/pages/CheckoutPage.tsx` previews the discount via
`POST /api/orders/apply-coupon` before the order is placed, then sends the code along with the order.

## Order Status Flow

Tracked per `SellerOrder`, not per order — a checkout spanning 3 sellers can have 3 sub-orders each at a
different stage at once. The customer's order-level status is the least-progressed of these (see Orders above).

```
pending → processing → shipped → delivered
                ↓
             cancelled
```

## Payment Status

- `pending`
- `paid`
- `failed`
- `refunded`

## Bulk Upload Excel Format

Every row is listed under the uploading seller's own verified brand — there is no Brand column;
one is ignored if present, since a seller can only ever list under the one brand tied to their account.

Required columns:
- Title
- Short Description
- Long Description
- Category
- Subcategory
- SKU
- Price
- Compare At Price
- Cost
- Stock
- Weight
- Weight Unit
- Meta Title
- Meta Description
- URL Slug

## Security Features

- Separate login/registration endpoints per portal; roles are never client-selectable
- Authorization is derived from the database record on every request (blocking / demoting an account takes effect immediately)
- Access and refresh tokens are typed (`kind`) and cannot be swapped
- Approved-seller gate on catalogue, upload and fulfilment endpoints; ownership checks on products and orders
- KYC documents served only through signed, expiring links or owner/admin Bearer auth
- Bcrypt password hashing (cost 12); minimum 8-character passwords
- Joi input validation with unknown-field rejection; MongoDB operator sanitisation on body/query/params; regex escaping for search
- Per-IP rate limiting for the API and a stricter limiter for credential endpoints
- Helmet security headers, CORS allow-list (`CORS_ORIGIN`), 2 MB body limit
- Request logs never contain credentials or financial identifiers; stack traces only in development
- Startup check refuses to boot in production with missing/placeholder/short JWT secrets

### Dashboard Stats (admin)
- `GET /api/stats` - Platform totals: users, sellers, revenue (delivered `SellerOrder`s), orders, pending/completed counts
- `GET /api/stats/revenue` - Platform-wide daily revenue/order counts for the last 7 days, for the dashboard chart — same aggregation shape as the seller-scoped `GET /api/seller/revenue`, summed across every seller

### First admin
```bash
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='a-strong-password' npm run seed
```

## Production Deployment

### File storage
`services/storageService.js` is the one place anything reads or writes an uploaded file (product images
today; seller KYC documents still go straight to local disk via `middleware/documentUpload.js`, unchanged —
see below). It defaults to local disk under `backend/uploads/` with zero config, same as this app has always
worked. Set `STORAGE_PROVIDER=s3` (plus `S3_BUCKET`/`S3_REGION`/`S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY`, and
`S3_ENDPOINT`/`S3_PUBLIC_URL` for a non-AWS S3-compatible service) to store uploads there instead — tested
end-to-end against a local MinIO instance (upload, public retrieval, and delete all verified working), not
just written and assumed correct. **Local disk does not survive a redeploy and does not work across multiple
instances** — anything beyond a single long-lived instance needs `STORAGE_PROVIDER=s3`.

Seller KYC documents deliberately were **not** migrated to this abstraction in this pass — they're served
through a narrower, more security-sensitive path (signed expiring JWT links or owner/admin auth, path-traversal
guarded, see `routes/seller.js` `GET /documents/:filename`) that would need its own careful redesign for S3
(presigned URLs, most likely) rather than reusing the public-file `getUrl()` shape used for product images. They
remain local-disk-only for now — a real gap for a genuine multi-instance production deployment, flagged rather
than silently left unaddressed.

### Database indexes
Every model's indexes are declared directly in `models/*.js` (`schema.index(...)`) and created automatically
by Mongoose on connection (`autoIndex`, on by default outside a hand-configured production setting) — there is
no separate migration step to run. See each model file for what's indexed and why (comments explain the query
pattern each index exists for, not just restate the index itself).

### Backups
```bash
./scripts/backup.sh                              # mongodump the current MONGODB_URI to backend/backups/<timestamp>/
./scripts/restore.sh backend/backups/<timestamp>  # DESTRUCTIVE: --drop restore back into MONGODB_URI
```
Both require the MongoDB Database Tools (`brew install mongodb-database-tools` on macOS) separately from the
`mongod`/`mongosh` server tools. Tested end-to-end locally: a full dump of every collection, restored into a
scratch database, came back byte-for-byte with all documents and indexes intact. For a managed deployment
(Atlas or similar), prefer that provider's own continuous/point-in-time backup feature over cron'd `mongodump`
where available — these scripts are the fallback for a self-hosted `mongod`.

### Deployment
Two supported paths, neither previously set up:
- **Docker**: a `Dockerfile` per app (`backend/`, `admin/`, `seller/`, `user/` — the three frontends build with
  Vite then serve the static output through nginx, see each app's `nginx.conf`) plus a root `docker-compose.yml`
  wiring all four together with MongoDB as the single-node replica set transactions require. `docker compose up
  --build` after copying `backend/.env.example` to `backend/.env`. The three frontend `VITE_*_URL` build args
  must be a URL the **browser** can reach — Vite bakes them into the static JS at build time, so the
  Docker-internal service name (`http://backend:5000`) is wrong once that JS is running in a visitor's browser;
  see the comment at the top of `docker-compose.yml`.
- **PM2** (no Docker): `backend/ecosystem.config.js` — `pm2 start ecosystem.config.js --env production`. Runs a
  single fork-mode instance deliberately, not PM2 cluster mode, since the SLA cron in `jobs/slaEnforcement.js`
  isn't guarded against running once per cluster worker instead of once per deploy. Scale out across hosts
  behind a load balancer instead of via PM2's built-in clustering.

Both were actually run and verified in this environment (a real `docker compose` isn't installed here so that
part is reviewed-but-unexecuted, consistent with how the Shiprocket/ZeptoMail integrations were handled earlier
in this project's hardening — real code, verified where verifiable, clearly flagged where not): PM2 start,
`--env production` applying `NODE_ENV=production` correctly, and a graceful `pm2 reload` all confirmed working
against the SIGTERM handler below.

### Health check, graceful shutdown, and crash handling
`GET /health` now checks live MongoDB connectivity (`mongoose.connection.readyState`), returning `503` with
`db: "disconnected"` rather than always `200` — a real readiness check for an orchestrator, not just a liveness
ping. `index.js` also now handles `SIGTERM`/`SIGINT` (stop the SLA cron, close the HTTP server so in-flight
requests finish, close the Mongo connection, then exit — with a 10s forced-exit fallback if something hangs)
and `uncaughtException`/`unhandledRejection` (log with full context, then exit so a process manager restarts
into a known clean state instead of continuing on possibly-corrupted state) — none of this existed before.

## Testing

Two suites, neither of which existed before this pass — every prior phase was verified by hand (curl,
mongosh, and a throwaway CDP browser-automation script), which finds real bugs but has to be redone by hand
every time. These replace that with something that can just be re-run.

### Backend integration tests (Jest + Supertest)
```bash
cd backend
npm test
```
Runs against a real MongoDB database (`ecommerce_test` by default, override with `TEST_MONGODB_URI` — see
`tests/setupEnv.js`), the same local replica set as dev, not a mock — consistent with how this codebase has
always preferred testing against the real thing (see the mock-Shiprocket-server precedent for third-party
integrations) over stubbing out the database. `tests/helpers/factories.js` builds fixtures through the real
Mongoose models (so password hashing, validation and defaults all run for real); `tests/helpers/db.js` handles
connect/clear/disconnect. Coverage focuses on the highest-risk logic actually fixed or built across this
project's phases, not everything:
- `orders.test.js` — the Phase 1 headline bugs: two concurrent checkouts on the last unit of stock (exactly
  one may win), and idempotency-key replay (a retried or truly concurrent duplicate request never double-books).
- `settlement.test.js` — the other Phase 1 bug: `accrueForDelivery` never double-posts a seller's ledger,
  including under two genuinely concurrent calls.
- `sla.test.js` — the Phase 5 dispatch-SLA sweep: atomic claim under concurrent runs, and the admin-alert /
  flag-for-review thresholds actually trip at the right violation count.
- `reviews.test.js` — the Phase 6 verified-purchase gate, and the moderation → `Product.rating` aggregate
  recompute (including the resubmit-an-approved-review edge case).
- `wishlist.test.js`, `auth.test.js` — CRUD correctness and the register/login/profile flow.

Writing these caught a real bug in the process, not a hypothetical one: `platformSettingsService.getSettings()`
did a `findOne`-then-`create` for its singleton row, so the first two concurrent requests to ever hit a fresh
deployment (any `createOrder` call reads it) would race and one would crash on the unique index — fixed to an
atomic `findOneAndUpdate(..., {upsert:true})`, the same pattern used everywhere else in this codebase for
exactly this reason.

### End-to-end tests (Playwright)
```bash
cd e2e
npm test              # headless, all three apps
npm run test:headed   # watch it click through the real UI
```
One Playwright project per frontend (`admin`, `seller`, `user`), each driving a real Chromium browser against
the real dev server and the real backend — requires the backend and MongoDB already running
(`playwright.config.ts` will start each frontend's own `npm run dev` for you if it isn't already up, via
`reuseExistingServer`). Every spec either creates its own fresh account through the real signup form (so
nothing depends on unknown pre-existing data) or uses the one genuinely stable fixture in this project, the
seeded superadmin (`backend/.env` `ADMIN_EMAIL`/`ADMIN_PASSWORD`). Several specs are deliberately regression
guards for specific bugs fixed in earlier phases — a signup that lands on a real dashboard instead of an
infinite loading spinner (seller, Phase 6), a Reviews page that renders instead of throwing a ReferenceError
(admin, Phase 6), a review actually visible on a product page instead of a hardcoded "4.5 / 128 reviews"
(user, Phase 6) — specifically so a future regression on any of these gets caught by `npm test`, not by
someone noticing it in production.

## License

ISC