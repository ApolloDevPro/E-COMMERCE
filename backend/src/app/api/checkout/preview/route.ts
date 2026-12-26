import { handleError, ok, readJson } from "@/lib/http";
import { resolveCartOwner } from "@/lib/auth/cart-owner";
import { checkoutPreviewSchema, getCheckoutPreview } from "@/lib/services/orders";

export async function POST(request: Request) {
  try {
    const owner = await resolveCartOwner();
    const body = checkoutPreviewSchema.parse(await readJson(request));
    return ok(await getCheckoutPreview(owner, body));
  } catch (error) {
    return handleError(error);
  }
}
