import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { updateOwnReview, submitReviewSchema } from "@/lib/services/reviews";

const patchSchema = submitReviewSchema.partial();

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    const input = patchSchema.parse(await readJson(request));
    return ok(await updateOwnReview(user.id, id, input));
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    const existing = await prisma.review.findUnique({ where: { id } });
    if (!existing) return ok({ deleted: true });
    if (existing.userId !== user.id) {
      return ok({ deleted: false }, 403);
    }
    await prisma.review.delete({ where: { id } });
    return ok({ deleted: true });
  } catch (error) {
    return handleError(error);
  }
}
