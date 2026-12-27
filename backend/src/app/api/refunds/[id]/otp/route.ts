import { AppError, handleError, ok } from "@/lib/http";
import { getSessionContext } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { verifyGuestOrderToken } from "@/lib/services/orders";
import { sendRefundVerificationOtp } from "@/lib/services/refunds";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    const session = await getSessionContext();
    if (session) {
      return ok(await sendRefundVerificationOtp(id, { userId: session.user.id }));
    }
    const token = new URL(request.url).searchParams.get("token");
    if (!token) throw new AppError("Authentication required", 401, "UNAUTHENTICATED");
    const refund = await prisma.refund.findUnique({
      where: { id },
      select: { order: { select: { orderNumber: true, isGuest: true, email: true } } },
    });
    if (!refund || !refund.order.isGuest) throw new AppError("Refund not found", 404, "REFUND_NOT_FOUND");
    const email = verifyGuestOrderToken(token, refund.order.orderNumber);
    if (!email || email !== refund.order.email.toLowerCase()) {
      throw new AppError("This access link is invalid or has expired.", 401, "GUEST_TOKEN_INVALID");
    }
    return ok(await sendRefundVerificationOtp(id, { guestEmail: email }));
  } catch (error) {
    return handleError(error);
  }
}
