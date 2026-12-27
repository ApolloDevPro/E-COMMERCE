import { z } from "zod";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { getSessionContext } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { verifyGuestOrderToken } from "@/lib/services/orders";
import { verifyRefundDestinationOtp } from "@/lib/services/refunds";

const bodySchema = z.object({
  code: z.string().trim().max(12).optional().nullable(),
  token: z.string().trim().max(400).optional().nullable(),
});

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    const body = bodySchema.parse(await readJson(request));
    const session = await getSessionContext();
    if (session) {
      return ok(
        await verifyRefundDestinationOtp(id, { code: body.code }, { userId: session.user.id }),
      );
    }
    if (!body.token) throw new AppError("Authentication required", 401, "UNAUTHENTICATED");
    const refund = await prisma.refund.findUnique({
      where: { id },
      select: { order: { select: { orderNumber: true, isGuest: true, email: true } } },
    });
    if (!refund || !refund.order.isGuest) throw new AppError("Refund not found", 404, "REFUND_NOT_FOUND");
    const email = verifyGuestOrderToken(body.token, refund.order.orderNumber);
    if (!email || email !== refund.order.email.toLowerCase()) {
      throw new AppError("This access link is invalid or has expired.", 401, "GUEST_TOKEN_INVALID");
    }
    return ok(await verifyRefundDestinationOtp(id, { code: body.code }, { guestEmail: email }));
  } catch (error) {
    return handleError(error);
  }
}
