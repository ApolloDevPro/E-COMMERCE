import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { listSellerReviews, sellerPageQuerySchema } from "@/lib/services/seller";

export async function GET(request: Request) {
  try {
    const session = await requireUser();
    const url = new URL(request.url);
    const query = sellerPageQuerySchema.parse(Object.fromEntries(url.searchParams));
    return ok(await listSellerReviews(session.user.id, query));
  } catch (error) {
    return handleError(error);
  }
}
