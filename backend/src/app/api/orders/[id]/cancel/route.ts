import { z } from "zod";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { getSessionContext } from "@/lib/auth/session";
import {
  cancelOrder,
  cancelOrderSchema,
  verifyGuestOrderToken,
} from "@/lib/services/orders";

const bodySchema = cancelOrderSchema.extend({
  token: z.string().trim().max(400).optional(),
});

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    const body = bodySchema.parse(await readJson(request));
    const session = await getSessionContext();
    if (session) {
      const result = await cancelOrder(
        id,
        { reason: body.reason },
        { userId: session.user.id },
      );
      return ok(result);
    }
    if (!body.token) {
      throw new AppError("Authentication required", 401, "UNAUTHENTICATED");
    }
    const email = verifyGuestOrderToken(body.token, id.toUpperCase());
    if (!email) {
      throw new AppError(
        "This order access link is invalid or has expired. Please verify your order again.",
        401,
        "GUEST_TOKEN_INVALID",
      );
    }
    const result = await cancelOrder(id, { reason: body.reason }, { guestEmail: email });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
