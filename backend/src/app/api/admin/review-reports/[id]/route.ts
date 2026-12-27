import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { resolveReviewReport } from "@/lib/services/reviews";

const bodySchema = z.object({
  action: z.enum(["DISMISS", "REMOVE_REVIEW"]),
});

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const { id } = await context.params;
    const body = bodySchema.parse(await readJson(request));
    return ok(await resolveReviewReport(id, body.action, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
