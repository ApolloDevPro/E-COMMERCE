import { handleError, ok } from "@/lib/http";
import { listCategoriesPublic } from "@/lib/services/catalog";

export async function GET() {
  try {
    return ok(await listCategoriesPublic());
  } catch (error) {
    return handleError(error);
  }
}
