import type { NextRequest } from "next/server";
import { handleError, ok } from "@/lib/http";
import { listProducts, productQuerySchema } from "@/lib/services/catalog";

export async function GET(request: NextRequest) {
  try {
    const params = Object.fromEntries(request.nextUrl.searchParams.entries());
    const query = productQuerySchema.parse(params);
    return ok(await listProducts(query));
  } catch (error) {
    return handleError(error);
  }
}
