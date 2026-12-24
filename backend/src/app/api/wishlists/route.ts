import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import {
  createWishlist,
  listWishlists,
  wishlistCreateSchema,
} from "@/lib/services/wishlist";

export async function GET() {
  try {
    const { user } = await requireUser();
    return ok(await listWishlists(user.id));
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user } = await requireUser();
    const body = wishlistCreateSchema.parse(await readJson(request));
    const wishlist = await createWishlist(user.id, body);
    return ok(wishlist, 201);
  } catch (error) {
    return handleError(error);
  }
}
