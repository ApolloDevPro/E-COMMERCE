import { z } from "zod";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { getSessionContext } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { verifyGuestOrderToken } from "@/lib/services/orders";
import { appealReturn, appealReturnSchema } from "@/lib/services/returns";

type Ctx = { params: Promise<{ id: string }> };

const bodySchema = appealReturnSchema.extend({
  token: z.string().trim().max(400).optional().nullable(),
});

export async function POST(request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    const body = bodySchema.parse(await readJson(request));
    const session = await getSessionContext();
    if (session) {
      return ok(await appealReturn(id, { reason: body.reason }, { userId: session.user.id }));
    }
    if (!body.token) throw new AppError("Authentication required", 401, "UNAUTHENTICATED");
    const record = await prisma.returnRequest.findUnique({
      where: { id },
      include: { order: { select: { orderNumber: true, isGuest: true, email: true } } },
    });
    if (!record || !record.order.isGuest) {
      throw new AppError("Return request not found", 404, "RETURN_NOT_FOUND");
    }
    const email = verifyGuestOrderToken(body.token, record.order.orderNumber);
    if (!email || email !== record.order.email.toLowerCase()) {
      throw new AppError("This access link is invalid or has expired.", 401, "GUEST_TOKEN_INVALID");
    }
    return ok(await appealReturn(id, { reason: body.reason }, { guestEmail: email }));
  } catch (error) {
    return handleError(error);
  }
}
