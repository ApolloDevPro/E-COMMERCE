import { handleError, ok } from "@/lib/http";
import { trackBannerClick } from "@/lib/services/banners";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    return ok(await trackBannerClick(id));
  } catch (error) {
    return handleError(error);
  }
}
