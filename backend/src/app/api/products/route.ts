import type { NextRequest } from "next/server";
import { handleError, ok } from "@/lib/http";
import { cached } from "@/lib/cache";
import { listProducts, productQuerySchema } from "@/lib/services/catalog";

export async function GET(request: NextRequest) {
  try {
    const params = Object.fromEntries(request.nextUrl.searchParams.entries());
    const query = productQuerySchema.parse(params);
    const result = await cached(`products:${JSON.stringify(query)}`, 15_000, () =>
      listProducts(query),
    );
    return ok(result, 200, { "Cache-Control": "public, max-age=15, stale-while-revalidate=30" });
  } catch (error) {
    return handleError(error);
  }
}
