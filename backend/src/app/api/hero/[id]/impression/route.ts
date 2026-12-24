import { handleError, ok } from "@/lib/http";
import { trackBannerImpression } from "@/lib/services/banners";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    return ok(await trackBannerImpression(id));
  } catch (error) {
    return handleError(error);
  }
}
