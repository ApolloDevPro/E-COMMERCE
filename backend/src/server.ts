import express, {
  type NextFunction,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { mkdirSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { requestCookieStorage } from "./shims/next-headers";
import { uploadsRoot } from "./lib/uploads";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiDir = path.join(here, "app", "api");
const port = Number.parseInt(process.env.PORT ?? "4000", 10);
const corsOrigins = (process.env.CORS_ORIGINS ?? "http://localhost:3001")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

type RouteModule = Partial<
  Record<
    "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "OPTIONS" | "HEAD",
    (
      request: Request,
      context: { params: Promise<Record<string, string>> },
    ) => Promise<Response> | Response
  >
>;

const methods = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"] as const;

function collectRouteFiles(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...collectRouteFiles(full));
    } else if (entry === "route.ts") {
      files.push(full);
    }
  }
  return files;
}

function toExpressPath(file: string): string {
  const relative = path.relative(apiDir, file).replace(/\\/g, "/");
  const segments = relative.split("/").slice(0, -1);
  const mapped = segments.map((segment) => {
    const dynamic = /^\[(.+)\]$/.exec(segment);
    return dynamic ? `:${dynamic[1]}` : segment;
  });
  return `/api/${mapped.join("/")}`;
}

function createWebRequest(req: ExpressRequest, url: URL): Request & { nextUrl: URL } {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else if (value !== undefined) {
      headers.set(key, value);
    }
  }
  const init: RequestInit = { method: req.method, headers };
  if (req.method !== "GET" && req.method !== "HEAD" && Buffer.isBuffer(req.body) && req.body.length > 0) {
    init.body = new Uint8Array(req.body);
  }
  const webRequest = new Request(url, init) as Request & { nextUrl: URL };
  webRequest.nextUrl = url;
  return webRequest;
}

async function dispatch(
  handler: NonNullable<RouteModule[(typeof methods)[number]]>,
  req: ExpressRequest,
  res: ExpressResponse,
): Promise<void> {
  const host = req.headers.host ?? `localhost:${port}`;
  const url = new URL(req.originalUrl, `http://${host}`);
  const webRequest = createWebRequest(req, url);

  const cookieMap = new Map<string, string>();
  for (const [name, value] of Object.entries(req.cookies ?? {})) {
    if (typeof value === "string") cookieMap.set(name, value);
  }

  const response = await requestCookieStorage.run(
    { cookies: cookieMap, responseCookies: [] },
    () =>
      handler(webRequest, {
        params: Promise.resolve(req.params as Record<string, string>),
      }),
  );

  res.status(response.status);
  response.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower === "set-cookie" || lower === "content-encoding" || lower === "transfer-encoding") {
      return;
    }
    res.setHeader(key, value);
  });
  const setCookies =
    typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  if (setCookies.length > 0) {
    res.setHeader("Set-Cookie", setCookies);
  }
  const body = Buffer.from(await response.arrayBuffer());
  res.end(body);
}

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(
  cors({
    origin: corsOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  }),
);
app.use(cookieParser());

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(self), geolocation=(self), microphone=()");
  if (req.path.startsWith("/api/")) {
    res.setHeader("Cache-Control", "no-store");
  }
  next();
});

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

app.use((req, res, next) => {
  if (!MUTATING_METHODS.has(req.method)) return next();
  const originHeader = req.headers.origin;
  if (!originHeader) return next();
  const host = req.headers.host ?? `localhost:${port}`;
  const allowed = new Set([...corsOrigins, `http://${host}`, `https://${host}`]);
  if (!allowed.has(originHeader)) {
    res.status(403).json({
      error: { code: "CSRF_ORIGIN_MISMATCH", message: "Request origin is not allowed" },
    });
    return;
  }
  next();
});

type RateBucket = { count: number; resetAt: number };
const rateBuckets = new Map<string, RateBucket>();

function rateRule(pathname: string): { max: number; windowMs: number; scope: string } {
  if (pathname.startsWith("/api/auth/") || pathname.startsWith("/api/otp/") || pathname.startsWith("/api/password/")) {
    return { max: 30, windowMs: 5 * 60 * 1000, scope: "auth" };
  }
  if (pathname.startsWith("/api/payments/")) {
    return { max: 60, windowMs: 5 * 60 * 1000, scope: "payments" };
  }
  if (pathname.includes("/upload")) {
    return { max: 30, windowMs: 5 * 60 * 1000, scope: "upload" };
  }
  if (pathname.startsWith("/api/products") || pathname.startsWith("/api/search") || pathname.startsWith("/api/categories")) {
    return { max: 600, windowMs: 60 * 1000, scope: "catalog" };
  }
  return { max: 300, windowMs: 60 * 1000, scope: "general" };
}

app.use((req, res, next) => {
  if (!req.path.startsWith("/api/")) return next();
  const ip =
    (typeof req.headers["x-forwarded-for"] === "string"
      ? req.headers["x-forwarded-for"].split(",")[0]?.trim()
      : null) ??
    req.ip ??
    req.socket.remoteAddress ??
    "unknown";
  const rule = rateRule(req.path);
  const key = `${rule.scope}:${ip}`;
  const now = Date.now();
  let bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + rule.windowMs };
    rateBuckets.set(key, bucket);
  }
  bucket.count += 1;
  const remaining = Math.max(0, rule.max - bucket.count);
  res.setHeader("X-RateLimit-Limit", String(rule.max));
  res.setHeader("X-RateLimit-Remaining", String(remaining));
  res.setHeader("X-RateLimit-Reset", String(Math.ceil(bucket.resetAt / 1000)));
  if (bucket.count > rule.max) {
    const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader("Retry-After", String(retryAfter));
    res.status(429).json({
      error: {
        code: "RATE_LIMITED",
        message: "Too many requests. Please slow down and try again shortly.",
        retryAfterSeconds: retryAfter,
      },
    });
    return;
  }
  next();
});

const ratePruner = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets) {
    if (bucket.resetAt <= now) rateBuckets.delete(key);
  }
}, 60_000);
ratePruner.unref?.();

mkdirSync(uploadsRoot, { recursive: true });
app.use(
  "/uploads",
  express.static(uploadsRoot, {
    fallthrough: false,
    maxAge: "7d",
    immutable: false,
  }),
);
app.use(express.raw({ type: () => true, limit: "10mb" }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "shopkart-backend" });
});

let registered = 0;

for (const file of collectRouteFiles(apiDir)) {
  const routePath = toExpressPath(file);
  const mod = (await import(pathToFileURL(file).href)) as RouteModule;
  for (const method of methods) {
    const handler = mod[method];
    if (typeof handler !== "function") continue;
    app[method.toLowerCase() as Lowercase<(typeof methods)[number]>](
      routePath,
      (req: ExpressRequest, res: ExpressResponse, next: NextFunction) => {
        dispatch(handler, req, res).catch(next);
      },
    );
    registered += 1;
  }
}

app.use((_req, res) => {
  res.status(404).json({
    error: { code: "NOT_FOUND", message: "API endpoint not found" },
  });
});

app.use((error: unknown, _req: ExpressRequest, res: ExpressResponse, _next: NextFunction) => {
  console.error("[backend] unhandled error", error);
  if (res.headersSent) return;
  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Internal server error" },
  });
});

app.listen(port, () => {
  console.log(`ShopKart backend listening on http://localhost:${port} (${registered} routes)`);
  void import("./lib/services/orders")
    .then((m) => m.expireAwaitingPaymentOrders())
    .catch(() => undefined);
  const timer = setInterval(() => {
    void import("./lib/services/orders")
      .then((m) => m.expireAwaitingPaymentOrders())
      .catch(() => undefined);
  }, 60_000);
  timer.unref?.();
});
