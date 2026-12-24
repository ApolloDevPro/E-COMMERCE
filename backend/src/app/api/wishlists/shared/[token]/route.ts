import { handleError, ok } from "@/lib/http";
import { getSharedWishlist } from "@/lib/services/wishlist";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    return ok(await getSharedWishlist(token));
  } catch (error) {
    return handleError(error);
  }
}
