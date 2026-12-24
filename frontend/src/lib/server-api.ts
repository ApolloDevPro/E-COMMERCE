import { cookies } from "next/headers";
import { API_URL } from "@/lib/api";

const SERVER_API_URL = (process.env.API_URL ?? API_URL).replace(/\/$/, "");
const SESSION_COOKIE_NAME =
  process.env.SESSION_COOKIE_NAME ?? "shopkart_session";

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
  // Forward only the session cookie — not every cookie on the domain — to
  // avoid leaking unrelated third-party cookies to the backend.
  const sessionValue = store.get(SESSION_COOKIE_NAME)?.value;
  const cookieHeader = sessionValue
    ? `${SESSION_COOKIE_NAME}=${sessionValue}`
    : undefined;

  let res: Response;
  try {
    res = await fetch(`${SERVER_API_URL}${path}`, {
      headers: cookieHeader ? { cookie: cookieHeader } : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ServerApiError("The ShopKart API is unavailable", 503, "API_UNAVAILABLE");
  }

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
