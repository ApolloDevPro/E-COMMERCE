import { handleError, ok } from "@/lib/http";
import { cached } from "@/lib/cache";
import { listCategoriesPublic } from "@/lib/services/catalog";

export async function GET() {
  try {
    const result = await cached("categories", 60_000, () => listCategoriesPublic());
    return ok(result, 200, { "Cache-Control": "public, max-age=60, stale-while-revalidate=120" });
  } catch (error) {
    return handleError(error);
  }
}
