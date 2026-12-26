import { AppError, handleError, ok } from "@/lib/http";
import { getSessionContext } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { verifyGuestOrderToken } from "@/lib/services/orders";
import { toPaymentView } from "@/lib/services/payments";

type Ctx = { params: Promise<{ reference: string }> };

export async function GET(request: Request, context: Ctx) {
  try {
    const { reference } = await context.params;
    const payment = await prisma.payment.findUnique({
      where: { reference },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            userId: true,
            isGuest: true,
            email: true,
            status: true,
            grandTotal: true,
          },
        },
      },
    });
    if (!payment) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");

    const session = await getSessionContext();
    let allowed = Boolean(session && payment.order.userId === session.user.id);
    if (!allowed) {
      const token = new URL(request.url).searchParams.get("token");
      if (token && payment.order.isGuest) {
        const email = verifyGuestOrderToken(token, payment.order.orderNumber);
        allowed = Boolean(email && email === payment.order.email.toLowerCase());
      }
    }
    if (!allowed) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");

    return ok({
      ...toPaymentView(payment, true),
      orderNumber: payment.order.orderNumber,
      orderStatus: payment.order.status,
      orderGrandTotal: Number(payment.order.grandTotal),
    });
  } catch (error) {
    return handleError(error);
  }
}
