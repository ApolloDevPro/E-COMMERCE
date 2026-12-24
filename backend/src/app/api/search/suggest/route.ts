import type { NextRequest } from "next/server";
import { handleError, ok } from "@/lib/http";
import { searchSuggestions } from "@/lib/services/catalog";

export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams.get("q") ?? "";
    return ok(await searchSuggestions(q));
  } catch (error) {
    return handleError(error);
  }
}
