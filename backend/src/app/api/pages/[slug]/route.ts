import { handleError, ok } from "@/lib/http";
import { getPagePublic } from "@/lib/services/content";

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    const { slug } = await context.params;
    return ok(await getPagePublic(slug));
  } catch (error) {
    return handleError(error);
  }
}
