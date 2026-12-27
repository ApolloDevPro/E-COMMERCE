import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { toggleReviewHelpful } from "@/lib/services/reviews";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Ctx) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    return ok(await toggleReviewHelpful(user.id, id));
  } catch (error) {
    return handleError(error);
  }
}
