# ShopKart E-Commerce Platform

ShopKart is a full-stack e-commerce web application built for online retail in Uganda. It pairs a **Next.js 16 (App Router + Tailwind CSS 4)** storefront and admin dashboard with an **Express 5 + Prisma + PostgreSQL** backend API.

---

## Key Features

### Storefront
- **Compact rounded hero banner carousel** supporting Offers (with live countdowns), New Arrivals, and Featured Categories, complete with arrows, dot indicators, touch swipe, autoplay, and impression/click tracking.
- **Marketplace homepage shelves** displaying **6 visible products on desktop** (`2.15` peeking on mobile, `3.15` on `sm`, `4.15` on `md`), horizontal scroll-snap scrolling, navigation arrows, native touch swipe, and **View all →** links across:
  - **Shop by category** (all top-level and subcategories with combined product counts)
  - **Featured products**
  - **Special deals**
  - **Best sellers**
  - **New arrivals**
- **Catalog, search & discovery**: full-text search with suggestions, category/brand/price/rating/availability filters, sorting, and pagination across `/shop`, `/deals`, `/best-sellers`, `/new-arrivals`, `/search`, `/category/[slug]`, and `/brand/[slug]`.
- **Product pages & shopping**: variant selection, image gallery, reviews, quick-add to cart, persistent guest/user cart with save-for-later & coupon support, and multiple/shareable wishlists. Marketplace products display their **Sold by** verified seller card.
- **Marketplace discovery**: seller-owned products are only listed publicly after seller and product approval, and the footer links to the **Sell on ShopKart** seller onboarding page (`/seller`).
- **Checkout & payments (`/checkout`)**: guest and signed-in checkout, delivery method/zone selection with live fee preview, coupon review, payment method choice (MTN MoMo, Airtel Money, card, bank transfer, cash on delivery), order placement with idempotency, and payment instructions with dev simulation for pending mobile money/card payments.
- **Orders & tracking**: order history (`/orders`), order detail with status timeline, per-seller parcels/sub-orders with individual shipment tracking, payment retry/simulation, cancellation, return requests (`/orders/[orderNumber]`), and guest order tracking via email OTP (`/orders/track`).
- **Account portals**: signed-in accounts link to their own **Seller portal** (`/seller`), and riders see a **Rider portal** (`/rider`) shortcut.
- **Notifications (`/notifications`)**: in-app notification centre for order, payment, return and account updates.
- **Support (`/support`, `/contact`)**: contact form, signed-in ticket list with replies/close, and guest support requests.
- **Accounts & security**: email/phone registration, verification OTPs, password reset, optional 2FA, session management, login history, address book, preferences, data export, and account deletion requests.

### Admin Dashboard (`/admin`)
- Persistent responsive sidebar shell (sticky desktop sidebar + mobile horizontal tabs) filtered by RBAC permissions.
- **Overview (`/admin`)**: live KPI cards (products, stock alerts, users, hero banner CTR), product status distribution bar, store taxonomy counts, top products, low/out-of-stock variant alerts, recent users, audit log activity feed, access-denied banner for unauthorized routes, and header notification alerts with mark-all-read.
- **Products (`/admin/products`)**: create/edit modal with image uploads, search & status filter, inline status updates (`ACTIVE`, `DRAFT`, `INACTIVE`, `ARCHIVED`), one-click **Featured** toggle, multi-select bulk actions, CSV import & export, stock updates, and deletion.
- **Categories (`/admin/categories`)**: create/edit/delete categories with hierarchy (parent/child), image uploads/URLs, slug, and sort order.
- **Brands (`/admin/brands`)**: create/edit/delete brands with logo uploads/URLs and product counts.
- **Coupons (`/admin/coupons`)**: create/edit/delete/toggle percentage and fixed promo codes with minimums, caps, usage limits, and date windows.
- **Reviews (`/admin/reviews`)**: moderate (`PENDING`, `APPROVED`, `REJECTED`) and delete customer product reviews with automatic rating recalculation.
- **Hero Banners (`/admin/banners`)**: full banner management with image uploads, scheduling, themes, targeting, live previews, and analytics.
- **Users & Roles (`/admin/users`, `/admin/users/[id]`)**: server-side search/filter/pagination, user creation, account status/unlock/session actions, user detail view (orders, addresses, login history), and RBAC role assignment (`roles:manage` permission required).
- **Audit Logs (`/admin/audit-logs`)**: searchable, paginated activity log with entity & date-range filters, IP addresses, metadata detail modal, and CSV export.
- **Orders (`/admin/orders`, `/admin/orders/[id]`)**: filter by status/payment/search (including header search `?q=`), CSV export, printable invoice view, inspect items/totals/status history, advance fulfilment statuses, assign riders, record cash on delivery, cancel orders, and view multi-seller **Seller parcels** and per-parcel shipments.
- **Marketplace (`/admin/sellers`)**: permission-gated tabs for seller applications/directory (review documents, payout account, products, orders, ledger, payouts; approve/reject/suspend/reinstate/close), seller product approvals, commission rules (platform/category/seller rate with effective dates), and seller payout requests (approve, reject, process, mark paid/failed with ledger reversal).
- **Payments (`/admin/payments`)**: confirm or reject manual mobile money/bank payments.
- **Inventory (`/admin/inventory`)**: stock levels with low/out-of-stock filters, manual stock adjustments, movement ledger, suppliers and purchase orders (create/approve/receive).
- **Delivery (`/admin/delivery`, `/admin/shipments`)**: delivery methods, zones and riders management; shipment list, rider assignment and delivery status updates with tracking events.
- **Returns & Refunds (`/admin/returns`, `/admin/refunds`)**: approve/reject/cancel return requests, receive items, record inspections, complete returns, and approve/reject/process refunds.
- **Support (`/admin/support`)**: ticket inbox with filters, customer replies, internal notes and status/priority/category updates.
- **Reports (`/admin/reports`)**: date-range sales, payments, refunds, returns, customer and inventory reports with CSV export.
- **Settings (`/admin/settings`)**: store profile, operating status, currency, tax, return window, COD limit, guest checkout and enabled payment methods.
- **Pages & FAQs (`/admin/content`)**: manage informational pages (SEO metadata, publish state) and FAQs.

### Seller Portal (`/seller`)
- **Onboarding**: accept the versioned seller agreement, submit a business application (profile, district/city, category focus, tax ID, logo and supporting documents) and track `PENDING`/`APPROVED`/`REJECTED`/`SUSPENDED`/`CLOSED` status with rejection reasons and re-apply when rejected.
- **Dashboard**: seller KPIs, recent orders, low-stock alerts and finance summary.
- **Products & inventory**: create/edit products with image uploads (up to 8), variants, pricing, stock thresholds and specifications; submit for admin approval; track approval/status badges; bulk stock editing in Inventory mode; delete (archives products that have order history).
- **Orders**: view orders containing the seller's items as sub-orders, expand items/customer/shipping details, advance (`PROCESSING`, `PACKED`, `DELIVERED`), record parcel handover (`RIDER_COLLECTION`, `HUB_DROP_OFF`, `SELLER_DELIVERY`), and cancel with a reason.
- **Earnings & payouts**: available/pending balance, lifetime net earnings, sales and commission totals, payout history, ledger entries, payout request (minimum UGX 10,000), payout account setup with OTP verification, and seller sales report CSV export.
- **Performance & profile**: product reviews with rating distribution, business profile editing, logo upload, and business document management.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | Next.js 16.5 (Turbopack, App Router), React 19, TypeScript, Tailwind CSS 4 |
| **Backend** | Express 5, TypeScript (`tsx`), Zod validation, cookie-parser, CORS, Nodemailer |
| **Database** | PostgreSQL 16 (via Docker Compose), Prisma ORM 6 |
| **Auth** | HTTP-only session cookies (`scrypt` password hashing), OTP & optional 2FA, RBAC |

---

## Project Structure

```text
E-COMMERCE/
├── backend/
│   ├── docker-compose.yml        # PostgreSQL 16 container (default host port 5433)
│   ├── prisma/
│   │   ├── schema.prisma         # Database schema (Users, RBAC, Catalog, Sellers/Payouts, Cart, Wishlists, Coupons, Banners)
│   │   ├── migrations/           # Prisma migrations (including R2 marketplace)
│   │   └── seed.mjs              # Idempotent dev seed (users, RBAC, categories, brands, products, banners, sellers)
│   ├── src/
│   │   ├── server.ts             # Express entry point (auto-loads app/api/**/route.ts)
│   │   ├── app/api/              # REST API routes (auth, me, products, cart, wishlists, hero, seller, rider, admin)
│   │   ├── lib/                  # Prisma client, auth/RBAC, services (seller, seller-finance, orders…), pricing, uploads, validation
│   │   └── shims/                # Request cookie/NextResponse adapters for route handlers
│   ├── tests/                    # Unit tests (banners, pricing, validation, seller helpers)
│   ├── uploads/                  # Uploaded media (banners, products, seller assets)
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── app/                  # Next.js App Router pages (storefront + /admin, /seller, /rider)
│   │   ├── components/           # Storefront components (HeroCarousel, ProductShelf, CategoryShelf, etc.)
│   │   │   ├── admin/            # AdminSidebar, CRUD & marketplace admin client components
│   │   │   └── seller/           # Seller portal client components & onboarding
│   │   └── lib/                  # API helpers (api.ts, server-api.ts), formatting, shared types
│   ├── .env.example
│   └── package.json
├── ShopKart_FRS.pdf              # Functional Requirements Specification
└── README.md
```

---

## Prerequisites

- **Node.js** 20+ (Node 22+ recommended)
- **npm**
- **Docker** & Docker Compose (or a local PostgreSQL 16 instance)

---

## Quick Start

### 1. Start PostgreSQL

```bash
cd backend
docker compose up -d
```

The default container exposes PostgreSQL on `localhost:5433`.

### 2. Configure & run the Backend (port `4000`)

```bash
cd backend
cp .env.example .env
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

On Windows PowerShell, copy the env file with `Copy-Item .env.example .env`.

### 3. Configure & run the Frontend (port `3001`)

Open a second terminal:

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Open **http://localhost:3001** in your browser.

---

## Environment Variables

### `backend/.env`

| Variable | Default / Example | Description |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://shopkart:shopkart_dev_password@localhost:5433/shopkart?schema=public` | PostgreSQL connection string |
| `PORT` | `4000` | Backend HTTP port |
| `CORS_ORIGINS` | `http://localhost:3001` | Comma-separated allowed frontend origins |
| `APP_URL` | `http://localhost:3001` | Storefront base URL |
| `SESSION_COOKIE_NAME` | `shopkart_session` | Auth session cookie name |
| `GUEST_CART_COOKIE_NAME` | `shopkart_guest_cart` | Guest cart cookie name |
| `SESSION_TTL_HOURS` | `24` | Standard session lifetime |
| `REMEMBER_ME_TTL_DAYS` | `30` | Extended session lifetime |
| `LOGIN_MAX_FAILED_ATTEMPTS` | `5` | Failed logins before lockout |
| `LOGIN_LOCK_MINUTES` | `15` | Lockout duration |
| `OTP_TTL_MINUTES` | `10` | OTP expiry window |
| `OTP_MAX_ATTEMPTS` | `5` | Maximum OTP verification attempts |
| `TAX_RATE_BPS` | `0` | Tax rate in basis points |
| `EXPOSE_DEV_CODES` | `true` | Returns OTP codes in dev API responses — set to `false` in staging/production |
| `SEED_ADMIN_EMAIL` | `admin@shopkart.ug` | Seeded super admin email |
| `SEED_ADMIN_PASSWORD` | *(override in `.env`)* | Seeded super admin password |
| `SEED_CUSTOMER_EMAIL` | `customer@shopkart.ug` | Seeded customer email |
| `SEED_CUSTOMER_PASSWORD` | *(override in `.env`)* | Seeded customer password |
| `EMAIL_HOST` / `EMAIL_PORT` / `EMAIL_USER` / `EMAIL_PASS` | *(blank)* | Optional SMTP credentials (console logging when blank) |
| `AT_API_KEY` / `AT_USERNAME` / `AT_SENDER_ID` | *(blank)* | Optional Africa's Talking SMS config (console logging when blank) |

### `frontend/.env.local`

| Variable | Default / Example | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Backend API base URL for browser requests |
| `API_URL` | `http://localhost:4000` | Backend API base URL for server-side fetches |

---

## Default Development Accounts

Seeded by `backend/prisma/seed.mjs` (when `SEED_*` env vars are not overridden):

| Role | Email | Password |
| --- | --- | --- |
| **Super Admin / Admin** | `admin@shopkart.ug` | `Admin#ShopKart2026` |
| **Customer** | `customer@shopkart.ug` | `Customer#ShopKart2026` |
| **Delivery rider** | `rider@shopkart.ug` | `Rider#ShopKart2026` |
| **Approved seller** | `seller@shopkart.ug` | `Seller#ShopKart2026` |

- Sign in to the **Admin Dashboard** at **http://localhost:3001/login?next=/admin** (then navigate to `/admin`).
- Manage seller applications, product approvals, commission rules and payouts at **http://localhost:3001/admin/sellers**.
- Sign in to the **Seller Portal** at **http://localhost:3001/seller** with the seller account (seeded business: Nile Gadgets & Style). The seeded seller comes with an approved account, payout account and products.
- Always override `SEED_ADMIN_PASSWORD` and `SEED_CUSTOMER_PASSWORD` and set `EXPOSE_DEV_CODES=false` outside local development.

---

## API Routes Overview

`backend/src/server.ts` automatically discovers and mounts every `src/app/api/**/route.ts` file under `/api/...`:

- **Auth**: `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/verify`, `/api/auth/resend-verification`, `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/auth/two-factor`
- **Account (`/api/me`)**: profile, `/addresses`, `/addresses/:id`, `/contact`, `/password`, `/preferences`, `/sessions`, `/sessions/:id`, `/login-history`, `/two-factor`, `/export`, `/deletion-request`
- **Storefront & Catalogue**: `/api/home`, `/api/hero`, `/api/hero/:id/impression`, `/api/hero/:id/click`, `/api/products`, `/api/products/:slug`, `/api/categories`, `/api/brands`, `/api/search/suggest`
- **Cart & Wishlists**: `/api/cart`, `/api/cart/coupon`, `/api/cart/items`, `/api/cart/items/:id` (`move-to-cart`, `save-for-later`), `/api/wishlists`, `/api/wishlists/toggle`, `/api/wishlists/:id` (`items`, `share`), `/api/wishlists/shared/:token`
- **Checkout, Orders & Payments**: `/api/checkout/preview`, `/api/orders`, `/api/orders/:id`, `/api/orders/:id/cancel`, `/api/orders/track`, `/api/orders/track/verify`, `/api/orders/track/:orderNumber`, `/api/payments/initiate`, `/api/payments/:reference`, `/api/payments/:reference/simulate`, `/api/payments/callback`
- **Returns, Notifications & Support**: `/api/returns`, `/api/returns/:id`, `/api/notifications`, `/api/notifications/:id/read`, `/api/notifications/read-all`, `/api/support/contact`, `/api/support/tickets`, `/api/support/tickets/:id`, `/api/support/tickets/:id/messages`, `/api/support/tickets/:id/close`
- **Storefront content**: `/api/settings/public`, `/api/pages/:slug`, `/api/faqs`
- **Seller Portal (`/api/seller`, ownership-scoped)**: `/api/seller/agreement`, `/api/seller/apply`, `/api/seller/me`, `/api/seller/profile`, `/api/seller/dashboard`, `/api/seller/uploads`, `/api/seller/documents` (+ `/:id`), `/api/seller/products` (+ `/:id`, `/:id/submit`, `/:id/variants/:variantId`), `/api/seller/orders` (+ `/:id`, `/:id/status`, `/:id/handover`, `/:id/cancel`), `/api/seller/finance`, `/api/seller/payouts`, `/api/seller/payout-account` (+ `/verify`), `/api/seller/reviews`, `/api/seller/reports/sales`
- **Admin (RBAC-protected)**:
  - `GET /api/admin/overview` — live KPIs (including commerce snapshot), inventory alerts, top products, recent users, audit logs
  - `/api/admin/products`, `/api/admin/products/:id`, `/api/admin/products/:id/status`, `/api/admin/products/bulk`, `/api/admin/products/import`
  - `/api/admin/categories`, `/api/admin/categories/:id`
  - `/api/admin/brands`, `/api/admin/brands/:id`
  - `/api/admin/coupons`, `/api/admin/coupons/:id`
  - `/api/admin/reviews`, `/api/admin/reviews/:id`
  - `/api/admin/uploads` — image uploads for products, categories, brands, and banners
  - `/api/admin/banners`, `/api/admin/banners/:id`, `/api/admin/banners/upload`
  - `/api/admin/users` (paginated + `POST` create), `/api/admin/users/:id`, `PUT /api/admin/users/:id/roles`, `PATCH /api/admin/users/:id/status`
  - `/api/admin/audit-logs` (`?format=csv` for export)
  - `/api/admin/orders` (`?format=csv` for export), `/api/admin/orders/:id`, `/api/admin/orders/:id/cancel`
  - `/api/admin/payments`, `POST /api/admin/payments/:id/verify`
  - `/api/admin/inventory`, `/api/admin/inventory/movements`, `POST /api/admin/inventory/:variantId/adjust`
  - `/api/admin/suppliers`, `/api/admin/suppliers/:id`, `/api/admin/purchase-orders`, `/api/admin/purchase-orders/:id` (`approve`, `receive`)
  - `/api/admin/delivery/methods`, `/api/admin/delivery/zones`, `/api/admin/delivery/riders` (+ `/:id`)
  - `/api/admin/shipments`, `/api/admin/shipments/:id`, `POST /api/admin/shipments/:id/assign`
  - `/api/admin/returns`, `/api/admin/returns/:id` (`receive`, `inspect`, `complete`)
  - `/api/admin/refunds`, `/api/admin/refunds/:id`
  - `/api/admin/support/tickets`, `/api/admin/support/tickets/:id` (`messages`)
  - `GET /api/admin/reports` (`?format=csv` for export)
  - `/api/admin/settings`, `/api/admin/pages`, `/api/admin/pages/:id`, `/api/admin/faqs`, `/api/admin/faqs/:id`
  - **Marketplace**: `/api/admin/sellers` (+ `/:id`, `/:id/decision`), `/api/admin/seller-products` (+ `/:id/decision`), `/api/admin/seller-commissions` (+ `/:id`), `/api/admin/seller-payouts` (+ `/:id/decision`)

See [`docs/API.md`](docs/API.md) for full Release 2 marketplace request/response details.

---

## RBAC Roles & Key Permissions

Roles seeded in the database: `SUPER_ADMIN`, `ADMINISTRATOR`, `CUSTOMER`, `SELLER`, `DELIVERY_PERSONNEL`, `CUSTOMER_SUPPORT_AGENT`, `FINANCE_OFFICER`, and `INVENTORY_MANAGER`.

Key admin permissions:
- `catalogue:manage` — Products, categories, brands, coupons and reviews
- `content:manage` — Homepage hero banners, content pages and FAQs
- `users:manage` — View registered users and audit logs
- `roles:manage` — Assign roles to users (`SUPER_ADMIN` only by default)
- `orders:view` / `orders:manage` — View and manage orders, shipments and returns
- `payments:manage` — Verify manual payments
- `refunds:manage` — Manage refunds
- `inventory:manage` — Stock adjustments, suppliers and purchase orders
- `deliveries:manage` — Delivery methods, zones, riders and shipments
- `sellers:manage` — Seller applications, seller directory/decisions and commission rules
- `payouts:manage` — Seller payout requests and payout decisions (granted to Finance Officer)
- `support:manage` — Support ticket inbox
- `settings:manage` — Store settings
- `reports:view` — Admin dashboard overview and reports

The `SELLER` role carries no staff permissions; `/api/seller/*` routes are authorized by ownership of the seller record instead. `catalogue:manage` also governs seller product approvals.

---

## Scripts & Verification

### Backend (`cd backend`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start API dev server with watch mode (`tsx watch`) |
| `npm run start` | Start API server without watch mode |
| `npm run typecheck` | Run TypeScript check (`tsc --noEmit`) |
| `npm run test` | Run backend unit tests (`node --test tests/*.test.mjs`) |
| `npm run db:generate` | Regenerate Prisma Client |
| `npm run db:migrate` | Run/create development migrations |
| `npm run db:deploy` | Apply migrations in production |
| `npm run db:seed` | Seed RBAC roles, demo accounts, catalog, coupons, hero banners, and the marketplace seller |

### Frontend (`cd frontend`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js dev server on port `3001` |
| `npm run build` | Create production build |
| `npm run start` | Serve production build on port `3001` |
| `npm run typecheck` | Run TypeScript check (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |

---

## Release 1 Additions (Gap Closure)

The following features from the Release 1 FRS scope were added on top of the base platform. See [`docs/API.md`](docs/API.md) for the new endpoint reference.

### Storefront
- **Homepage**: flash sale section with live countdown, popular and recommended shelves, value propositions, customer testimonials, FAQ preview, newsletter subscription form, and recently viewed products (stored in the browser).
- **Discovery**: grid/list catalog toggle, recent search history in the search box, typo-tolerant search, related suggestions.
- **Product pages**: product-specific SEO title/description and Open Graph image, share buttons (copy link, WhatsApp, Facebook, X), full review submission with photo/video uploads (verified-purchase badge), helpful votes, abuse reporting, and store replies.
- **SEO & content**: dynamic `/pages/[slug]` informational pages, `/faqs`, `/sitemap.xml`, `/robots.txt`, and metadata driven by store settings.
- **Orders**: printable/receipt download (with EFRIS-style tax invoice number when enabled), reorder to cart, post-confirmation cancellation request flow, return evidence uploads with drop-off/pickup scheduling, inspection appeal flow, and refund destination OTP verification for customers and guests.

### Admin Dashboard
- **Users**: delete/anonymise a user account (`DELETE /api/admin/users/[id]`) while preserving order records; profile edit.
- **Roles (`/admin/roles`)**: permission matrix editor for every role except the locked super administrator role.
- **Settings**: storefront/regional/operations section — country, districts, languages, timezone, maintenance message, newsletter/flash-sale controls, return shipping fee/free-return toggle, delivery attempt cap, payment timeout, social links, WhatsApp, SEO defaults, EFRIS toggle/TIN.
- **Reports**: daily/weekly/monthly/annual grouping plus CSV, Excel (`.xls`) and print/PDF export.
- **Shipments**: proof-of-delivery fields (photo/signature/code) and cash-on-delivery handover with shortfall tracking.
- **Returns & Refunds**: customer pickup/drop-off preferences, appeal review actions, and refund destination verification status before processing.
- **Reviews**: abuse reports API for moderation.

### Backend Services & Security
- Notification delivery retries (3 attempts with backoff) and suspicious-login security notifications.
- Rider portal APIs and page (`/rider`) for assigned shipments, delivery proof capture, failed-attempt handling with automatic return after the configured maximum attempts.
- Inventory batches (expiry tracking), stock transfers and stock reconciliation endpoints.
- Coupon eligibility scoping (allowed users, first-order-only, product/category scope).
- Security headers, CSRF origin validation, in-memory rate limiting on auth/payment/upload/general/catalog scopes, malware-signature checks on uploads, and awaiting-payment order expiry.
- Database backup/restore script: `npm run db:backup` and `npm run db:restore -- <file>` (uses local `pg_dump`/`psql` or the `shopkart-db` Docker container). Backups are written to `backend/backups/`.

> **Integration caveat**: mobile money/card gateways and EFRIS are configuration- and reconciliation-level integrations in this build. Live provider credentials and the EFRIS API client are not bundled; EFRIS-style invoice numbers are generated locally when `efrisEnabled` is on.

---

## Release 2 Additions (Marketplace & Sellers)

Implements the Release 2 FRS **Marketplace & sellers** scope on top of Release 1. See [`docs/API.md`](docs/API.md) for all new endpoints and payloads.

### Seller lifecycle & onboarding
- Versioned seller agreement acceptance and seller application/re-application with business profile, district/city, category focus, tax ID, logo, and supporting documents (`BUSINESS_REGISTRATION`, `TAX_ID`, `NATIONAL_ID`, `TRADING_LICENSE`, `BANK_STATEMENT`, `OTHER`).
- Admin decisions: `APPROVE`, `REJECT` (reason required), `SUSPEND`, `REINSTATE`, `CLOSE` (permanent). Seller statuses: `PENDING`, `APPROVED`, `REJECTED`, `SUSPENDED`, `CLOSED`.
- Suspended/closed sellers are removed from public catalog visibility; approved products of suspended sellers are hidden from storefront queries.

### Seller products & approval
- Seller-created products start as `DRAFT` with approval status `NOT_SUBMITTED`; submitting moves them to `PENDING`; admin approval (`catalogue:manage`) makes them `APPROVED` + `ACTIVE`.
- Editing an approved product resets it to `PENDING`/`INACTIVE` for re-review. Products with existing order items are archived (`INACTIVE`) rather than deleted.
- Uploads use `POST /api/seller/uploads` with folder `products` or `sellers` (JPEG/PNG/WebP/GIF, up to 5 MB, malware-screened).

### Seller orders, finance & payouts
- Master orders are split into one `SellerOrder` per seller (`${orderNumber}-S{n}`), with pro-rata item discount/shipping allocation, commission snapshots per item, parcel handover methods (`RIDER_COLLECTION`, `HUB_DROP_OFF`, `SELLER_DELIVERY`), sub-order status updates and cancellations.
- Seller ledger tracks sales, commission, refunds, cancellations, payouts and payout reversals; seller finance summary exposes available/pending balance and lifetime net earnings.
- Payout requests require a verified payout account (OTP verification via `POST /api/seller/payout-account/verify`) and a minimum of UGX 10,000. Payout statuses: `REQUESTED`, `APPROVED`, `REJECTED`, `PROCESSING`, `PAID`, `FAILED`; rejection/failure credits a ledger reversal.
- Seller sales report (`GET /api/seller/reports/sales`) with CSV download (UTF-8 BOM) for a date range.

### Marketplace administration
- `/admin/sellers` page with permission-gated tabs: **Applications**, **Sellers**, **Commission rules** (`sellers:manage`), **Product approvals** (`catalogue:manage`), **Seller payouts** (`payouts:manage`).
- Seller detail modal shows profile, documents, payout account, commission rules, products, orders, ledger and payouts, plus decision controls.
- Commission rules are scoped to platform, category or seller with rate %, active flag, effective date window and note.

> **Integration caveat**: seller payouts are recorded, approved, processed and reconciled in the ledger; live mobile money/bank disbursement APIs and automated KYC verification are not bundled in this build.

---

## Troubleshooting

- **Backend API unavailable / `503` on frontend**: ensure PostgreSQL is running (`docker compose up -d` in `backend/`) and the backend server is listening on `http://localhost:4000`.
- **Transient `500 Internal server error` during initial dev compile**: check the backend terminal for `[api] unhandled error` details; this can happen if PostgreSQL is still warming up or restarting while Next.js sends parallel SSR requests.
- **Featured products shelf shows no scroll arrows**: scroll arrows appear automatically when a shelf has more than 6 products on desktop. Mark more products as **Featured** in `/admin/products` to enable scrolling on the Featured shelf.
- **Changes to backend routes not showing up**: restart `npm run dev` in `backend/` so `src/server.ts` re-discovers newly added route files.
- **CORS or login cookie issues**: confirm `CORS_ORIGINS` in `backend/.env` matches the exact frontend URL (e.g., `http://localhost:3001`).
