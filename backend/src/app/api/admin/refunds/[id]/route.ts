import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { decideRefund } from "@/lib/services/refunds";

type Ctx = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  action: z.enum(["approve", "reject", "process"]),
  note: z.string().trim().max(300).optional().nullable(),
});

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.REFUNDS_MANAGE);
    const { id } = await context.params;
    const body = bodySchema.parse(await readJson(request));
    return ok(
      await decideRefund({
        id,
        action: body.action,
        note: body.note,
        actorId: session.user.id,
      }),
    );
  } catch (error) {
    return handleError(error);
  }
}
