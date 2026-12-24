import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import {
  deleteWishlist,
  updateWishlist,
  wishlistUpdateSchema,
} from "@/lib/services/wishlist";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    const body = wishlistUpdateSchema.parse(await readJson(request));
    return ok(await updateWishlist(user.id, id, body));
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    return ok(await deleteWishlist(user.id, id));
  } catch (error) {
    return handleError(error);
  }
}
