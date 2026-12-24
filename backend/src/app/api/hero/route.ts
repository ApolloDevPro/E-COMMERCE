import { handleError, ok } from "@/lib/http";
import { listPublicBanners } from "@/lib/services/banners";

export async function GET() {
  try {
    return ok(await listPublicBanners());
  } catch (error) {
    return handleError(error);
  }
}
