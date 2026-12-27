import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { listMyReviews } from "@/lib/services/reviews";

export async function GET() {
  try {
    const { user } = await requireUser();
    return ok(await listMyReviews(user.id));
  } catch (error) {
    return handleError(error);
  }
}
