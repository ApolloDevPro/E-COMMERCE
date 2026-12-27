import { handleError, ok, readJson } from "@/lib/http";
import { requireAnyPermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { decideAppealSchema, decideReturnAppeal } from "@/lib/services/returns";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requireAnyPermission([
      PERMISSIONS.ORDERS_MANAGE,
      PERMISSIONS.REFUNDS_MANAGE,
      PERMISSIONS.SUPPORT_MANAGE,
    ]);
    const { id } = await context.params;
    const body = decideAppealSchema.parse(await readJson(request));
    return ok(await decideReturnAppeal(id, body, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
