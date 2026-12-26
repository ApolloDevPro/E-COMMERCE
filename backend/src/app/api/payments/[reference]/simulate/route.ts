import { z } from "zod";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { getSessionContext } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { config } from "@/lib/config";
import { verifyGuestOrderToken } from "@/lib/services/orders";
import { devSimulatePayment } from "@/lib/services/payments";

const bodySchema = z
  .object({
    guestToken: z.string().trim().max(400).optional().nullable(),
  })
  .optional();

type Ctx = { params: Promise<{ reference: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    if (!config.exposeDevCodes) {
      throw new AppError("Simulated payments are disabled", 403, "SIMULATION_DISABLED");
    }
    const { reference } = await context.params;
    const raw = await request.text();
    let parsed: unknown = {};
    if (raw) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new AppError("Request body must be valid JSON", 400, "INVALID_JSON");
      }
    }
    const body = bodySchema.parse(parsed);
    const payment = await prisma.payment.findUnique({
      where: { reference },
      include: {
        order: { select: { id: true, orderNumber: true, userId: true, isGuest: true, email: true } },
      },
    });
    if (!payment) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");

    const session = await getSessionContext();
    let allowed = Boolean(session && payment.order.userId === session.user.id);
    if (!allowed && body?.guestToken && payment.order.isGuest) {
      const email = verifyGuestOrderToken(body.guestToken, payment.order.orderNumber);
      allowed = Boolean(email && email === payment.order.email.toLowerCase());
    }
    if (!allowed) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");

    const result = await devSimulatePayment(reference);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
