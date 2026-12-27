import { cookies } from "next/headers";
import { config } from "@/lib/config";
import { handleError, ok, readJson } from "@/lib/http";
import { twoFactorSchema, verifyTwoFactor } from "@/lib/services/auth";
import { setSessionCookie } from "@/lib/auth/session";
import { mergeGuestCartIntoUser } from "@/lib/services/cart";

export async function POST(request: Request) {
  try {
    const body = twoFactorSchema.parse(await readJson(request));
    const result = await verifyTwoFactor(body, request);

    const store = await cookies();
    const guestToken = store.get(config.guestCartCookieName)?.value;
    let merged = false;
    if (guestToken) {
      try {
        await mergeGuestCartIntoUser(result.user.id, guestToken);
        merged = true;
      } catch (error) {
        console.error("[auth] guest cart merge failed", error);
      }
    }

    const response = ok({
      user: result.user,
      flagged: result.flagged,
      flagReason: result.flagReason,
    });
    setSessionCookie(response, result.token, result.expiresAt);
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
    return handleError(error);
  }
}
