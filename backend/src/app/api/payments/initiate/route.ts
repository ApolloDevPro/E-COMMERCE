import { z } from "zod";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { getSessionContext } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { verifyGuestOrderToken } from "@/lib/services/orders";
import { initiatePayment, PAYMENT_METHODS } from "@/lib/services/payments";

const bodySchema = z.object({
  orderId: z.string().trim().min(1),
  method: z.enum(PAYMENT_METHODS as [string, ...string[]]).optional().nullable(),
  guestToken: z.string().trim().max(400).optional().nullable(),
});

export async function POST(request: Request) {
  try {
    const body = bodySchema.parse(await readJson(request));
    const session = await getSessionContext();
    const order = await prisma.order.findUnique({
      where: { id: body.orderId },
      select: { id: true, orderNumber: true, userId: true, isGuest: true, email: true },
    });
    if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");

    let actorId: string | null = null;
    if (session && session.user.status === "ACTIVE") {
      if (order.userId !== session.user.id) {
        throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
      }
      actorId = session.user.id;
    } else {
      const email = body.guestToken
        ? verifyGuestOrderToken(body.guestToken, order.orderNumber)
        : null;
      if (!order.isGuest || !email || email !== order.email.toLowerCase()) {
        throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
      }
    }
    const result = await initiatePayment(
      order.id,
      (body.method as (typeof PAYMENT_METHODS)[number] | null | undefined) ?? null,
      actorId,
    );
    return ok(result, 201);
  } catch (error) {
    return handleError(error);
  }
}
