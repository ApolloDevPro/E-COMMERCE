import { AppError, handleError, ok } from "@/lib/http";
import { getSessionContext } from "@/lib/auth/session";
import { resolveCartOwner, setGuestCartCookie } from "@/lib/auth/cart-owner";
import { reorderOrder, verifyGuestOrderToken } from "@/lib/services/orders";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    const session = await getSessionContext();
    const owner = await resolveCartOwner({ createGuestToken: !session });

    if (session) {
      const result = await reorderOrder(id, owner, { userId: session.user.id });
      return ok(result);
    }

    const token = new URL(request.url).searchParams.get("token");
    if (!token) throw new AppError("Authentication required", 401, "UNAUTHENTICATED");
    const email = verifyGuestOrderToken(token, id.toUpperCase());
    if (!email) {
      throw new AppError("This order access link is invalid or has expired.", 401, "GUEST_TOKEN_INVALID");
    }
    const result = await reorderOrder(id, owner, { guestEmail: email });
    return setGuestCartCookie(ok(result), owner);
  } catch (error) {
    return handleError(error);
  }
}
