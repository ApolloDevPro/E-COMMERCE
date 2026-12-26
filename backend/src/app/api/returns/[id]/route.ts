import { z } from "zod";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { getSessionContext, requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { verifyGuestOrderToken } from "@/lib/services/orders";
import {
  decideReturn,
  getReturnRequest,
} from "@/lib/services/returns";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  action: z.literal("cancel"),
  note: z.string().trim().max(500).optional().nullable(),
  token: z.string().trim().max(400).optional().nullable(),
});

export async function GET(request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    const session = await getSessionContext();
    if (session) {
      const owned = await prisma.returnRequest.findFirst({
        where: { id, order: { userId: session.user.id } },
        select: { id: true },
      });
      if (!owned) throw new AppError("Return request not found", 404, "RETURN_NOT_FOUND");
      return ok(await getReturnRequest(id));
    }
    const token = new URL(request.url).searchParams.get("token");
    if (!token) throw new AppError("Authentication required", 401, "UNAUTHENTICATED");
    const requestRecord = await prisma.returnRequest.findUnique({
      where: { id },
      include: { order: { select: { orderNumber: true, isGuest: true, email: true } } },
    });
    if (!requestRecord || !requestRecord.order.isGuest) {
      throw new AppError("Return request not found", 404, "RETURN_NOT_FOUND");
    }
    const email = verifyGuestOrderToken(token, requestRecord.order.orderNumber);
    if (!email || email !== requestRecord.order.email.toLowerCase()) {
      throw new AppError("This access link is invalid or has expired.", 401, "GUEST_TOKEN_INVALID");
    }
    return ok(await getReturnRequest(id));
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    const body = patchSchema.parse(await readJson(request));
    const session = await getSessionContext();
    if (session) {
      const view = await decideReturn(
        id,
        { action: body.action, note: body.note },
        { userId: session.user.id, isStaff: false },
      );
      return ok(view);
    }
    if (!body.token) throw new AppError("Authentication required", 401, "UNAUTHENTICATED");
    const requestRecord = await prisma.returnRequest.findUnique({
      where: { id },
      include: { order: { select: { orderNumber: true, isGuest: true, email: true } } },
    });
    if (!requestRecord || !requestRecord.order.isGuest) {
      throw new AppError("Return request not found", 404, "RETURN_NOT_FOUND");
    }
    const email = verifyGuestOrderToken(body.token, requestRecord.order.orderNumber);
    if (!email || email !== requestRecord.order.email.toLowerCase()) {
      throw new AppError("This access link is invalid or has expired.", 401, "GUEST_TOKEN_INVALID");
    }
    const view = await decideReturn(
      id,
      { action: body.action, note: body.note },
      { guestEmail: email, isStaff: false },
    );
    return ok(view);
  } catch (error) {
    return handleError(error);
  }
}
