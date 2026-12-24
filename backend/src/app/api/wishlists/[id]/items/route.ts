import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { addToWishlist } from "@/lib/services/wishlist";

const schema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1).nullable().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    const body = schema.parse(await readJson(request));
    return ok(await addToWishlist(user.id, id, body), 201);
  } catch (error) {
    return handleError(error);
  }
}
