export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://localhost:4000";

function resolveUrl(input: string): string {
  if (/^https?:\/\//i.test(input)) return input;
  return `${API_URL}${input.startsWith("/") ? "" : "/"}${input}`;
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  return fetch(resolveUrl(input), {
    credentials: "include",
    cache: "no-store",
    ...init,
  });
}

export async function apiJson<T>(input: string, init: RequestInit = {}): Promise<T> {
  const res = await apiFetch(input, init);
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const error = json?.error;
    throw new ApiError(
      error?.message ?? `Request failed with status ${res.status}`,
      res.status,
      error?.code,
      error?.details,
    );
  }
  return json?.data as T;
}
