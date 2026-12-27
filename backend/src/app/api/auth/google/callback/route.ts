import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { AppError } from "@/lib/http";
import { setSessionCookie } from "@/lib/auth/session";
import { loginOrRegisterWithGoogle } from "@/lib/services/auth";
import { mergeGuestCartIntoUser } from "@/lib/services/cart";

type OAuthStateCookie = {
  state: string;
  codeVerifier: string;
  next: string;
  mode: "login" | "register";
  rememberMe: boolean;
};

function parseStateCookie(raw: string | undefined): OAuthStateCookie | null {
  if (!raw) return null;
  try {
    const decoded = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<OAuthStateCookie>;
    if (
      typeof decoded.state !== "string" ||
      typeof decoded.codeVerifier !== "string" ||
      typeof decoded.next !== "string"
    ) {
      return null;
    }
    return {
      state: decoded.state,
      codeVerifier: decoded.codeVerifier,
      next: decoded.next.startsWith("/") && !decoded.next.startsWith("//") && !decoded.next.startsWith("/admin")
        ? decoded.next
        : "/",
      mode: decoded.mode === "register" ? "register" : "login",
      rememberMe: Boolean(decoded.rememberMe),
    };
  } catch {
    return null;
  }
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function redirectWithError(mode: "login" | "register", code: string): NextResponse {
  const base = config.appUrl.replace(/\/$/, "");
  const response = NextResponse.redirect(`${base}/${mode}?oauthError=${encodeURIComponent(code)}`);
  response.cookies.set(config.googleOAuthCookieName, "", {
    httpOnly: true,
    sameSite: config.cookieSameSite,
    secure: config.isProduction,
    path: "/",
    maxAge: 0,
  });
  return response;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const store = await cookies();
  const saved = parseStateCookie(store.get(config.googleOAuthCookieName)?.value);
  const mode = saved?.mode ?? "login";

  if (!config.googleClientId || !config.googleClientSecret) {
    return redirectWithError(mode, "not_configured");
  }

  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return redirectWithError(mode, oauthError === "access_denied" ? "cancelled" : "oauth_failed");
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!saved || !code || !state || !safeEqual(state, saved.state)) {
    return redirectWithError(mode, "invalid_state");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.googleClientId,
        client_secret: config.googleClientSecret,
        redirect_uri: config.googleRedirectUri,
        grant_type: "authorization_code",
        code_verifier: saved.codeVerifier,
      }),
    });
    if (!tokenRes.ok) {
      return redirectWithError(mode, "oauth_failed");
    }
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return redirectWithError(mode, "oauth_failed");
    }

    const userInfoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userInfoRes.ok) {
      return redirectWithError(mode, "oauth_failed");
    }
    const profile = (await userInfoRes.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.email || profile.email_verified !== true) {
      return redirectWithError(mode, "email_not_verified");
    }

    const result = await loginOrRegisterWithGoogle(
      {
        email: profile.email,
        fullName: profile.name?.trim() || profile.email.split("@")[0],
        avatarUrl: profile.picture ?? null,
        rememberMe: saved.rememberMe,
      },
      request,
    );

    const guestToken = store.get(config.guestCartCookieName)?.value;
    let merged = false;
    if (guestToken) {
      try {
        await mergeGuestCartIntoUser(result.user.id, guestToken);
        merged = true;
      } catch (err) {
        console.error("[auth] guest cart merge failed after Google login", err);
      }
    }

    const base = config.appUrl.replace(/\/$/, "");
    const response = NextResponse.redirect(`${base}${saved.next}`);
    setSessionCookie(response, result.token, result.expiresAt);
    response.cookies.set(config.googleOAuthCookieName, "", {
      httpOnly: true,
      sameSite: config.cookieSameSite,
      secure: config.isProduction,
      path: "/",
      maxAge: 0,
    });
    if (merged) {
      response.cookies.set(config.guestCartCookieName, "", {
        httpOnly: true,
        sameSite: config.cookieSameSite,
        secure: config.isProduction,
        path: "/",
        maxAge: 0,
      });
    }
    return response;
  } catch (error) {
    if (error instanceof AppError) {
      if (error.code === "ADMIN_GOOGLE_DISABLED") return redirectWithError(mode, "admin_google_disabled");
      if (error.code === "ACCOUNT_SUSPENDED") return redirectWithError(mode, "account_suspended");
      if (error.code === "ACCOUNT_DELETED" || error.code === "ACCOUNT_DELETION_REQUESTED") {
        return redirectWithError(mode, "account_unavailable");
      }
    }
    console.error("[auth] Google OAuth callback failed", error);
    return redirectWithError(mode, "oauth_failed");
  }
}
