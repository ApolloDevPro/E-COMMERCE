import { z } from "zod";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { getSessionContext, requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { verifyGuestOrderToken } from "@/lib/services/orders";
import {
  createReturnRequest,
  createReturnSchema,
  listReturnsForUser,
} from "@/lib/services/returns";

const bodySchema = createReturnSchema.extend({
  guestToken: z.string().trim().max(400).optional().nullable(),
});

export async function GET() {
  try {
    const { user } = await requireUser();
    return ok(await listReturnsForUser(user.id));
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = bodySchema.parse(await readJson(request));
    const session = await getSessionContext();
    const order = await prisma.order.findUnique({
      where: { id: body.orderId },
      select: { id: true, orderNumber: true, userId: true, isGuest: true, email: true },
    });
    if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");

    let actor: { userId?: string | null; guestEmail?: string | null };
    if (session && session.user.status === "ACTIVE") {
      actor = { userId: session.user.id };
    } else {
      const email = body.guestToken
        ? verifyGuestOrderToken(body.guestToken, order.orderNumber)
        : null;
      if (!order.isGuest || !email || email !== order.email.toLowerCase()) {
        throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
      }
      actor = { guestEmail: email };
    }
    const created = await createReturnRequest(
      {
        orderId: body.orderId,
        reason: body.reason,
        description: body.description,
        evidenceUrls: body.evidenceUrls,
        preferredMethod: body.preferredMethod,
        scheduledAt: body.scheduledAt,
        items: body.items,
      },
      actor,
    );
    return ok(created, 201);
  } catch (error) {
    return handleError(error);
  }
}

