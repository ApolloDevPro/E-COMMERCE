# ShopKart Deployment Guide (Vercel + Render / Railway)

Architecture used for this setup:

- **Frontend (Next.js 16)** → Vercel, root directory `frontend`.
- **Backend (Express 5 + Prisma + PostgreSQL)** → Render Web Service (or Railway).
- **Database** → Render PostgreSQL / Railway PostgreSQL.
- **API proxy** → Vercel rewrites `/api/*` and `/uploads/*` to the backend, so the browser talks to one origin (the frontend domain). This keeps session cookies first-party and makes SSR auth (`serverApiSafe`) work without extra domains.

```
Browser ──► https://<frontend>.vercel.app
              ├── /api/*      ──rewrite──► https://<backend>.onrender.com/api/*
              ├── /uploads/*  ──rewrite──► https://<backend>.onrender.com/uploads/*
              └── SSR pages   ──server fetch──► https://<backend>.onrender.com
```

---

## 1. Deploy the backend on Render

1. **Create PostgreSQL**: Render Dashboard → New → PostgreSQL.
   - Copy the **Internal Database URL** (`postgresql://...`).
   - Note: Render free Postgres instances expire after 30 days; use a paid plan for production.
2. **Create Web Service**: New → Web Service → connect `ApolloDevPro/E-COMMERCE`.
   - **Root Directory**: `backend`
   - **Runtime**: Node
   - **Build Command**: `npm install && npx prisma migrate deploy`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/health`
3. **Environment variables** (Render → Environment):

| Key | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Internal Database URL from step 1 |
| `PORT` | `4000` (Render also injects `PORT`; the app reads it) |
| `PUBLIC_URL` | `https://<frontend>.vercel.app` (set after Vercel deploy; used for upload/OAuth URLs) |
| `APP_URL` | `https://<frontend>.vercel.app` |
| `CORS_ORIGINS` | `https://<frontend>.vercel.app` (comma-separated if you add domains/previews) |
| `EXPOSE_DEV_CODES` | `false` (mandatory in production — dev OTP codes must never be returned) |
| `SESSION_COOKIE_NAME` | `shopkart_session` |
| `GUEST_CART_COOKIE_NAME` | `shopkart_guest_cart` |
| `REVALIDATE_SECRET` | long random string (same value on Vercel) |
| `SEED_ADMIN_EMAIL` | your production admin email |
| `SEED_ADMIN_PASSWORD` | strong password (used only when running the seed) |
| `SEED_CUSTOMER_EMAIL` / `SEED_CUSTOMER_PASSWORD` | optional / change from defaults |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_SECURE`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM` | SMTP provider for real emails (leave blank to log) |
| `AT_API_KEY`, `AT_USERNAME`, `AT_SENDER_ID` | Africa's Talking SMS credentials |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | optional Google OAuth |
| `GOOGLE_REDIRECT_URI` | `https://<frontend>.vercel.app/api/auth/google/callback` |
| `UPLOADS_DIR` | `/var/data/uploads` (only if using a Render persistent disk) |

4. **Uploads (persistent disk)**: the backend writes uploaded images/videos to `backend/uploads` by default, which is **ephemeral** on Render/Railway containers. To keep uploads across restarts/redeploys:
   - Add a Render Disk mounted at `/var/data/uploads` (paid instance types only), and set `UPLOADS_DIR=/var/data/uploads`.
   - On Railway add a Volume mounted at `/data/uploads` and set `UPLOADS_DIR=/data/uploads`.
   - If you stay on a free instance, uploads disappear on every deploy/restart; use external object storage later for production-grade media.

5. **Seed once** (roles/permissions, admin user, demo catalogue):
   - Render Dashboard → your service → **Shell** → run: `npm run db:seed:prod`
   - Change the seeded admin password immediately (or provide your own `SEED_ADMIN_PASSWORD` before seeding).
   - The seed is idempotent; do not re-run with default demo passwords in production without overriding them.

### Railway alternative (backend)

1. New Project → Deploy from GitHub `ApolloDevPro/E-COMMERCE`, root directory `backend`.
2. Add PostgreSQL plugin; Railway exposes `DATABASE_URL`.
3. Set the same environment variables as above (`NODE_ENV=production`, `EXPOSE_DEV_CODES=false`, `APP_URL`, `PUBLIC_URL`, `CORS_ORIGINS`, `REVALIDATE_SECRET`, etc.).
4. Build command: `npm install && npx prisma migrate deploy`; Start command: `npm start`.
5. Add a Volume for uploads + `UPLOADS_DIR` if needed.

---

## 2. Deploy the frontend on Vercel

1. Vercel Dashboard → Add New → Project → import `ApolloDevPro/E-COMMERCE`.
2. **Root Directory**: `frontend` (Framework preset: Next.js).
3. **Environment variables** (Production; repeat for Preview if desired):

| Key | Value |
| --- | --- |
| `API_URL` | `https://<backend>.onrender.com` (no trailing slash) |
| `NEXT_PUBLIC_API_URL` | `/` (makes browser calls go to the Vercel origin, which proxies `/api/*`) |
| `NEXT_PUBLIC_SITE_URL` | `https://<frontend>.vercel.app` (used by `robots.ts` / `sitemap.ts`) |
| `REVALIDATE_SECRET` | same value as backend |
| `SESSION_COOKIE_NAME` | `shopkart_session` |
| `GUEST_CART_COOKIE_NAME` | `shopkart_guest_cart` |

> `NEXT_PUBLIC_API_URL` is inlined at build time — set it before the first build. `/` is stripped to an empty base, producing relative requests such as `/api/home`.
> `API_URL` is used by Vercel server components and, at build time, by `next.config.ts` to configure the `/api/*` and `/uploads/*` rewrites. If `API_URL` points to localhost, rewrites are disabled (local dev behavior unchanged).

4. Deploy. Then update backend env `PUBLIC_URL`, `APP_URL`, `CORS_ORIGINS` with the final Vercel domain and redeploy the backend.
5. If you use Google OAuth, add `https://<frontend>.vercel.app/api/auth/google/callback` as an authorized redirect URI in Google Cloud Console and set backend `GOOGLE_REDIRECT_URI` to the same value (the Vercel rewrite proxies it to the backend).

---

## 3. Post-deploy checklist

- [ ] `https://<backend>.onrender.com/health` returns `{"status":"ok",...}`.
- [ ] Homepage loads: `https://<frontend>.vercel.app/` shows hero, categories and shelves.
- [ ] Register/login works and session survives page refresh (cookie set on frontend domain via proxy).
- [ ] `/admin` login works and admin overview loads; `/admin` redirects unauthenticated users to `/login?next=/admin`.
- [ ] Product images and uploaded media load (`/uploads/...`).
- [ ] Admin catalogue edit refreshes storefront cache (backend calls `POST <frontend>/api/revalidate` with `REVALIDATE_SECRET`).
- [ ] `robots.txt` and `sitemap.xml` use the production URL (`NEXT_PUBLIC_SITE_URL`).
- [ ] Checkout/orders/returns smoke test against production DB.
- [ ] SMTP/SMS configured so real OTP/order notifications are delivered (with `EXPOSE_DEV_CODES=false`).
- [ ] Strong admin password and no seeded demo credentials in production.

## 4. Notes / limitations

- The backend cache and rate limiter are in-memory (per instance). Single Render/Railway instance works out of the box; for multiple instances use Redis or another shared store.
- Backend uploads are local-disk unless a persistent volume/object storage is configured.
- `/api/revalidate` is a Next.js route on the frontend and is not proxied to the backend.
