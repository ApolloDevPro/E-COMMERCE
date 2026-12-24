import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { toggleDefaultWishlist } from "@/lib/services/wishlist";

const schema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const { user } = await requireUser();
    const body = schema.parse(await readJson(request));
    return ok(await toggleDefaultWishlist(user.id, body.productId, body.variantId));
  } catch (error) {
    return handleError(error);
  }
}
