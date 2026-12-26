import { handleError, ok } from "@/lib/http";
import { cached } from "@/lib/cache";
import { getHomepageSections } from "@/lib/services/catalog";

export async function GET() {
  try {
    const result = await cached("home", 15_000, () => getHomepageSections());
    return ok(result, 200, { "Cache-Control": "public, max-age=15, stale-while-revalidate=30" });
  } catch (error) {
    return handleError(error);
  }
}
