import type { NextRequest } from "next/server";
import { handleError, ok } from "@/lib/http";
import { cached } from "@/lib/cache";
import { searchSuggestions } from "@/lib/services/catalog";

export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams.get("q") ?? "";
    const result = await cached(`suggest:${q.trim().toLowerCase()}`, 15_000, () =>
      searchSuggestions(q),
    );
    return ok(result, 200, { "Cache-Control": "public, max-age=15, stale-while-revalidate=30" });
  } catch (error) {
    return handleError(error);
  }
}
