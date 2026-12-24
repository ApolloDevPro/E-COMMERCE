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
- **Product pages & shopping**: variant selection, image gallery, reviews, quick-add to cart, persistent guest/user cart with save-for-later & coupon support, and multiple/shareable wishlists.
- **Accounts & security**: email/phone registration, verification OTPs, password reset, optional 2FA, session management, login history, address book, preferences, data export, and account deletion requests.

### Admin Dashboard (`/admin`)
- Persistent responsive sidebar shell (sticky desktop sidebar + mobile horizontal tabs) filtered by RBAC permissions.
- **Overview (`/admin`)**: live KPI cards (products, stock alerts, users, hero banner CTR), product status distribution bar, store taxonomy counts, top products, low/out-of-stock variant alerts, recent users, and audit log activity feed.
- **Products (`/admin/products`)**: create/edit modal, search & status filter, inline status updates (`ACTIVE`, `DRAFT`, `INACTIVE`, `ARCHIVED`), one-click **Featured** toggle, stock updates, and deletion.
- **Categories (`/admin/categories`)**: create/edit/delete categories with hierarchy (parent/child), images, slug, and sort order.
- **Brands (`/admin/brands`)**: create/edit/delete brands with logo URLs and product counts.
- **Hero Banners (`/admin/banners`)**: full banner management with image uploads, scheduling, themes, targeting, live previews, and analytics.
- **Users & Roles (`/admin/users`)**: search & filter user accounts and assign RBAC roles (`roles:manage` permission required).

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
│   │   ├── schema.prisma         # Database schema (Users, RBAC, Catalog, Cart, Wishlists, Coupons, Banners)
│   │   ├── migrations/           # Prisma migrations
│   │   └── seed.mjs              # Idempotent dev seed (users, RBAC, categories, brands, products, banners)
│   ├── src/
│   │   ├── server.ts             # Express entry point (auto-loads app/api/**/route.ts)
│   │   ├── app/api/              # REST API routes (auth, me, products, cart, wishlists, hero, admin)
│   │   ├── lib/                  # Prisma client, auth/RBAC, services, pricing, uploads, validation
│   │   └── shims/                # Request cookie/NextResponse adapters for route handlers
│   ├── tests/                    # Unit tests (banners, pricing, validation)
│   ├── uploads/                  # Uploaded media (e.g., banners)
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── app/                  # Next.js App Router pages (storefront + /admin)
│   │   ├── components/           # Storefront components (HeroCarousel, ProductShelf, CategoryShelf, etc.)
│   │   │   └── admin/            # AdminSidebar & CRUD client components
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

- Sign in to the **Admin Dashboard** at **http://localhost:3001/login?next=/admin** (then navigate to `/admin`).
- Always override `SEED_ADMIN_PASSWORD` and `SEED_CUSTOMER_PASSWORD` and set `EXPOSE_DEV_CODES=false` outside local development.

---

## API Routes Overview

`backend/src/server.ts` automatically discovers and mounts every `src/app/api/**/route.ts` file under `/api/...`:

- **Auth**: `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/verify`, `/api/auth/resend-verification`, `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/auth/two-factor`
- **Account (`/api/me`)**: profile, `/addresses`, `/addresses/:id`, `/contact`, `/password`, `/preferences`, `/sessions`, `/sessions/:id`, `/login-history`, `/two-factor`, `/export`, `/deletion-request`
- **Storefront & Catalogue**: `/api/home`, `/api/hero`, `/api/hero/:id/impression`, `/api/hero/:id/click`, `/api/products`, `/api/products/:slug`, `/api/categories`, `/api/brands`, `/api/search/suggest`
- **Cart & Wishlists**: `/api/cart`, `/api/cart/coupon`, `/api/cart/items`, `/api/cart/items/:id` (`move-to-cart`, `save-for-later`), `/api/wishlists`, `/api/wishlists/toggle`, `/api/wishlists/:id` (`items`, `share`), `/api/wishlists/shared/:token`
- **Admin (RBAC-protected)**:
  - `GET /api/admin/overview` — live KPIs, inventory alerts, top products, recent users, audit logs
  - `/api/admin/products`, `/api/admin/products/:id`, `/api/admin/products/:id/status`
  - `/api/admin/categories`, `/api/admin/categories/:id`
  - `/api/admin/brands`, `/api/admin/brands/:id`
  - `/api/admin/banners`, `/api/admin/banners/:id`, `/api/admin/banners/upload`
  - `/api/admin/users`, `PUT /api/admin/users/:id/roles`

---

## RBAC Roles & Key Permissions

Roles seeded in the database: `SUPER_ADMIN`, `ADMINISTRATOR`, `CUSTOMER`, `SELLER`, `DELIVERY_PERSONNEL`, `CUSTOMER_SUPPORT_AGENT`, `FINANCE_OFFICER`, and `INVENTORY_MANAGER`.

Key admin permissions:
- `catalogue:manage` — Products, categories, and brands
- `content:manage` — Homepage hero banners
- `users:manage` — View registered users
- `roles:manage` — Assign roles to users (`SUPER_ADMIN` only by default)
- `reports:view` — Admin dashboard overview metrics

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
| `npm run db:seed` | Seed RBAC roles, demo accounts, catalog, coupons, and hero banners |

### Frontend (`cd frontend`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js dev server on port `3001` |
| `npm run build` | Create production build |
| `npm run start` | Serve production build on port `3001` |
| `npm run typecheck` | Run TypeScript check (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |

---

## Troubleshooting

- **Backend API unavailable / `503` on frontend**: ensure PostgreSQL is running (`docker compose up -d` in `backend/`) and the backend server is listening on `http://localhost:4000`.
- **Transient `500 Internal server error` during initial dev compile**: check the backend terminal for `[api] unhandled error` details; this can happen if PostgreSQL is still warming up or restarting while Next.js sends parallel SSR requests.
- **Featured products shelf shows no scroll arrows**: scroll arrows appear automatically when a shelf has more than 6 products on desktop. Mark more products as **Featured** in `/admin/products` to enable scrolling on the Featured shelf.
- **Changes to backend routes not showing up**: restart `npm run dev` in `backend/` so `src/server.ts` re-discovers newly added route files.
- **CORS or login cookie issues**: confirm `CORS_ORIGINS` in `backend/.env` matches the exact frontend URL (e.g., `http://localhost:3001`).
