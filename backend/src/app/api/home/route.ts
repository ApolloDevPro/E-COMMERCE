import { handleError, ok } from "@/lib/http";
import { getHomepageSections } from "@/lib/services/catalog";

export async function GET() {
  try {
    return ok(await getHomepageSections());
  } catch (error) {
    return handleError(error);
  }
}
