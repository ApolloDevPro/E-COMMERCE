import { handleError, ok } from "@/lib/http";
import { resolveCartOwner } from "@/lib/auth/cart-owner";
import { saveForLater } from "@/lib/services/cart";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const owner = await resolveCartOwner();
    const { id } = await context.params;
    return ok(await saveForLater(owner, id));
  } catch (error) {
    return handleError(error);
  }
}
