import { AppError, handleError, ok, readJson } from "@/lib/http";
import { getSessionContext } from "@/lib/auth/session";
import {
  cancellationRequestSchema,
  requestOrderCancellation,
  verifyGuestOrderToken,
} from "@/lib/services/orders";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    const body = (await readJson(request)) as Record<string, unknown>;
    const input = cancellationRequestSchema.parse({ reason: body.reason });
    const session = await getSessionContext();
    if (session) {
      return ok(await requestOrderCancellation(id, input, { userId: session.user.id }));
    }
    const token = typeof body.token === "string" ? body.token : null;
    if (!token) throw new AppError("Authentication required", 401, "UNAUTHENTICATED");
    const email = verifyGuestOrderToken(token, id.toUpperCase());
    if (!email) {
      throw new AppError("This order access link is invalid or has expired.", 401, "GUEST_TOKEN_INVALID");
    }
    return ok(await requestOrderCancellation(id, input, { guestEmail: email }));
  } catch (error) {
    return handleError(error);
  }
}
