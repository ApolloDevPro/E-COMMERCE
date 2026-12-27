export function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const isProduction = process.env.NODE_ENV === "production";

export const config = {
  appUrl: process.env.APP_URL ?? "http://localhost:3000",
  sessionCookieName: process.env.SESSION_COOKIE_NAME ?? "shopkart_session",
  guestCartCookieName:
    process.env.GUEST_CART_COOKIE_NAME ?? "shopkart_guest_cart",
  googleOAuthCookieName: "shopkart_google_oauth",
  googleClientId: (process.env.GOOGLE_CLIENT_ID ?? "").trim(),
  googleClientSecret: (process.env.GOOGLE_CLIENT_SECRET ?? "").trim(),
  googleRedirectUri: (
    process.env.GOOGLE_REDIRECT_URI ??
    `${(process.env.PUBLIC_URL ?? `http://localhost:${process.env.PORT ?? "4000"}`).replace(/\/$/, "")}/api/auth/google/callback`
  ).trim(),
  sessionTtlHours: envInt("SESSION_TTL_HOURS", 24),
  rememberMeTtlDays: envInt("REMEMBER_ME_TTL_DAYS", 30),
  loginMaxFailedAttempts: envInt("LOGIN_MAX_FAILED_ATTEMPTS", 5),
  loginLockMinutes: envInt("LOGIN_LOCK_MINUTES", 15),
  otpTtlMinutes: envInt("OTP_TTL_MINUTES", 10),
  otpMaxAttempts: envInt("OTP_MAX_ATTEMPTS", 5),
  taxRateBps: envInt("TAX_RATE_BPS", 0),
  isProduction,
  cookieSameSite: (isProduction ? "none" : "lax") as "none" | "lax",
  exposeDevCodes:
    process.env.NODE_ENV !== "production" &&
    process.env.EXPOSE_DEV_CODES !== "false",
};

// Guard: never expose dev OTP codes in production, even if misconfigured.
if (config.isProduction && config.exposeDevCodes) {
  // exposeDevCodes is already false in production by the logic above, but
  // emit a loud warning in case the logic is ever changed.
  console.error(
    "[config] FATAL: EXPOSE_DEV_CODES must not be enabled in production. " +
      "Set EXPOSE_DEV_CODES=false in your environment.",
  );
  process.exit(1);
}

export const TERMS_VERSION = "2026-12-v1";
