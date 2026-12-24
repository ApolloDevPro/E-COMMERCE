import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { moveWishlistItemToCart } from "@/lib/services/wishlist";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string; productId: string }> },
) {
  try {
    const { user } = await requireUser();
    const { id, productId } = await context.params;
    return ok(await moveWishlistItemToCart(user.id, id, productId));
  } catch (error) {
    return handleError(error);
  }
}
