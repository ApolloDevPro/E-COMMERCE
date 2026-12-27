import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { config } from "@/lib/config";

function sanitizeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/")) return "/";
  if (raw.startsWith("//") || raw.startsWith("/\\")) return "/";
  // Google sign-in is strictly for customers — never redirect into /admin.
  if (raw === "/admin" || raw.startsWith("/admin/")) return "/";
  return raw;
}

function frontendErrorRedirect(page: "login" | "register", code: string): NextResponse {
  const base = config.appUrl.replace(/\/$/, "");
  return NextResponse.redirect(`${base}/${page}?oauthError=${encodeURIComponent(code)}`);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "register" ? "register" : "login";
  const next = sanitizeNext(url.searchParams.get("next"));
  const rememberMe = url.searchParams.get("rememberMe") === "1";

  if (!config.googleClientId || !config.googleClientSecret) {
    return frontendErrorRedirect(mode, "not_configured");
  }

  const state = randomBytes(24).toString("hex");
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", config.googleClientId);
  authUrl.searchParams.set("redirect_uri", config.googleRedirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "select_account");

  const response = NextResponse.redirect(authUrl.toString());
  const cookiePayload = Buffer.from(
    JSON.stringify({ state, codeVerifier, next, mode, rememberMe }),
  ).toString("base64url");

  response.cookies.set(config.googleOAuthCookieName, cookiePayload, {
    httpOnly: true,
    sameSite: config.cookieSameSite,
    secure: config.isProduction,
    path: "/",
    maxAge: 600,
  });

  return response;
}
