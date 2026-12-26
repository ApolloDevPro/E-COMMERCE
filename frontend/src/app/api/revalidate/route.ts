import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

const ALLOWED_TAGS = new Set(["catalog", "products", "categories", "brands"]);

function verifySecret(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: { code: "REVALIDATION_DISABLED", message: "REVALIDATE_SECRET is not configured" } },
      { status: 503 },
    );
  }

  if (!verifySecret(request.headers.get("x-revalidate-secret"), secret)) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Invalid revalidation secret" } },
      { status: 401 },
    );
  }

  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }

  const rawTags =
    body && typeof body === "object" && "tags" in body && Array.isArray((body as { tags: unknown }).tags)
      ? (body as { tags: unknown[] }).tags
      : ["catalog"];

  const tags = rawTags.filter(
    (tag): tag is string => typeof tag === "string" && ALLOWED_TAGS.has(tag),
  );
  if (tags.length === 0) {
    return NextResponse.json(
      { error: { code: "INVALID_TAGS", message: "No valid cache tags provided" } },
      { status: 400 },
    );
  }

  for (const tag of new Set(tags)) {
    revalidateTag(tag, { expire: 0 });
  }

  return NextResponse.json({ revalidated: true, tags: [...new Set(tags)] });
}
