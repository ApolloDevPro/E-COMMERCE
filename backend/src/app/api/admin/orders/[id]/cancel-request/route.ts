import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { decideOrderCancellation } from "@/lib/services/orders";

const bodySchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  note: z.string().trim().max(500).optional().nullable(),
});

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.ORDERS_MANAGE);
    const { id } = await context.params;
    const body = bodySchema.parse(await readJson(request));
    return ok(await decideOrderCancellation(id, body.action, body.note, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
