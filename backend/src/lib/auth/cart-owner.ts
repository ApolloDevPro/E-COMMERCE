import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { generateToken } from "@/lib/auth/crypto";
import { getSessionContext } from "@/lib/auth/session";

export type CartRequestOwner = {
  userId?: string;
  guestToken?: string;
  isNewGuest?: boolean;
};

export async function resolveCartOwner(options: {
  createGuestToken?: boolean;
} = {}): Promise<CartRequestOwner> {
  const session = await getSessionContext();
  if (session && session.user.status === "ACTIVE") {
    return { userId: session.user.id };
  }
  const store = await cookies();
  const existing = store.get(config.guestCartCookieName)?.value;
  if (existing) return { guestToken: existing };
  if (options.createGuestToken) {
    return { guestToken: generateToken(), isNewGuest: true };
  }
  return {};
}

export function setGuestCartCookie(
  response: NextResponse,
  owner: CartRequestOwner,
): NextResponse {
  if (owner.isNewGuest && owner.guestToken) {
    response.cookies.set(config.guestCartCookieName, owner.guestToken, {
      httpOnly: true,
      sameSite: config.cookieSameSite,
      secure: config.isProduction,
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
  }
  return response;
}
