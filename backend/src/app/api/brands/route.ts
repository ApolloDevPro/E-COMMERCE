import { handleError, ok } from "@/lib/http";
import { listBrandsPublic } from "@/lib/services/catalog";

export async function GET() {
  try {
    return ok(await listBrandsPublic());
  } catch (error) {
    return handleError(error);
  }
}
