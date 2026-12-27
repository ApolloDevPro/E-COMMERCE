import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { reportReview, reportReviewSchema } from "@/lib/services/reviews";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    const input = reportReviewSchema.parse(await readJson(request));
    return ok(await reportReview(user.id, id, input), 201);
  } catch (error) {
    return handleError(error);
  }
}
