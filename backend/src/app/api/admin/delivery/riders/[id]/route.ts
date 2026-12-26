import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { riderUpdateSchema, updateRider } from "@/lib/services/delivery";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.DELIVERIES_MANAGE);
    const { id } = await context.params;
    const body = riderUpdateSchema.parse(await readJson(request));
    return ok(await updateRider(id, body, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
