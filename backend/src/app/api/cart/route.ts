import { handleError, ok } from "@/lib/http";
import { resolveCartOwner } from "@/lib/auth/cart-owner";
import { clearCart, getCartView } from "@/lib/services/cart";

export async function GET() {
  try {
    const owner = await resolveCartOwner();
    return ok(await getCartView(owner));
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE() {
  try {
    const owner = await resolveCartOwner();
    const view = await clearCart(owner);
    return ok(view);
  } catch (error) {
    return handleError(error);
  }
}
