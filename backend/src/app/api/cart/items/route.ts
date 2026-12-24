import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { resolveCartOwner, setGuestCartCookie } from "@/lib/auth/cart-owner";
import { addItem } from "@/lib/services/cart";

const schema = z.object({
  variantId: z.string().min(1),
  quantity: z.unknown().optional().default(1),
});

export async function POST(request: Request) {
  try {
    const owner = await resolveCartOwner({ createGuestToken: true });
    const body = schema.parse(await readJson(request));
    const view = await addItem(owner, body.variantId, body.quantity ?? 1);
    const response = ok(view, 201);
    setGuestCartCookie(response, owner);
    return response;
  } catch (error) {
    return handleError(error);
  }
}
