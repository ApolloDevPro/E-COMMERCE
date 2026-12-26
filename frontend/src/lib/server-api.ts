import { cookies } from "next/headers";
import { API_URL } from "@/lib/api";

const SERVER_API_URL = (process.env.API_URL ?? API_URL).replace(/\/$/, "");
export const SESSION_COOKIE_NAME =
  process.env.SESSION_COOKIE_NAME ?? "shopkart_session";
export const GUEST_CART_COOKIE_NAME =
  process.env.GUEST_CART_COOKIE_NAME ?? "shopkart_guest_cart";

export class ServerApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ServerApiError";
    this.status = status;
    this.code = code;
  }
}

export async function serverApi<T>(path: string): Promise<T> {
  const store = await cookies();
  // Forward only ShopKart's own session and guest-cart cookies — not every
  // cookie on the domain — to avoid leaking unrelated third-party cookies.
  const forwarded: string[] = [];
  const sessionValue = store.get(SESSION_COOKIE_NAME)?.value;
  if (sessionValue) forwarded.push(`${SESSION_COOKIE_NAME}=${sessionValue}`);
  const guestCartValue = store.get(GUEST_CART_COOKIE_NAME)?.value;
  if (guestCartValue) forwarded.push(`${GUEST_CART_COOKIE_NAME}=${guestCartValue}`);
  const cookieHeader = forwarded.length > 0 ? forwarded.join("; ") : undefined;

  let res: Response;
  try {
    res = await fetch(`${SERVER_API_URL}${path}`, {
      headers: cookieHeader ? { cookie: cookieHeader } : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ServerApiError("The ShopKart API is unavailable", 503, "API_UNAVAILABLE");
  }

  return parseApiResponse<T>(res);
}

async function parseApiResponse<T>(res: Response): Promise<T> {
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ServerApiError(
      json?.error?.message ?? `API request failed (${res.status})`,
      res.status,
      json?.error?.code,
    );
  }
  return (json?.data ?? json) as T;
}

// Public catalogue endpoints (products, categories, brands) are identical for
// every visitor, so they can be served from Next.js' data cache instead of
// hitting the API on each request. Cached responses carry cache tags so
// POST /api/revalidate can expire them immediately after backend mutations.
export async function serverApiPublic<T>(
  path: string,
  revalidateSeconds: number,
  tags: string[] = ["catalog"],
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${SERVER_API_URL}${path}`, {
      next: { revalidate: revalidateSeconds, tags },
    });
  } catch {
    throw new ServerApiError("The ShopKart API is unavailable", 503, "API_UNAVAILABLE");
  }
  return parseApiResponse<T>(res);
}

export async function serverApiSafe<T>(
  path: string,
): Promise<
  { ok: true; data: T } | { ok: false; status: number; code?: string; message: string }
> {
  try {
    return { ok: true, data: await serverApi<T>(path) };
  } catch (error) {
    if (error instanceof ServerApiError) {
      return { ok: false, status: error.status, code: error.code, message: error.message };
    }
    return { ok: false, status: 500, message: "Unexpected error calling the API" };
  }
}
