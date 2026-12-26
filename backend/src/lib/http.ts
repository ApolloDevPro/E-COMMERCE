import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class AppError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(
    message: string,
    status = 400,
    code = "BAD_REQUEST",
    details?: unknown,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function ok<T>(data: T, status = 200, headers?: HeadersInit): NextResponse {
  return NextResponse.json({ data }, { status, headers });
}

export function fail(
  message: string,
  status = 400,
  code = "BAD_REQUEST",
  details?: unknown,
): NextResponse {
  return NextResponse.json(
    { error: { code, message, ...(details !== undefined ? { details } : {}) } },
    { status },
  );
}

export function handleError(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return fail(error.message, error.status, error.code, error.details);
  }
  if (error instanceof ZodError) {
    return fail(
      "Validation failed",
      422,
      "VALIDATION_ERROR",
      error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    );
  }
  console.error("[api] unhandled error", error);
  return fail("Internal server error", 500, "INTERNAL_ERROR");
}

export function getClientIp(request: Request): string | undefined {
  const headers = request.headers;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim();
  return headers.get("x-real-ip") ?? undefined;
}

export function getUserAgent(request: Request): string | undefined {
  return request.headers.get("user-agent")?.slice(0, 500) ?? undefined;
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError("Request body must be valid JSON", 400, "INVALID_JSON");
  }
}
