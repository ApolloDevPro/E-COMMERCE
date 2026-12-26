import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { updateSupplier, updateSupplierSchema } from "@/lib/services/inventory";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
    const { id } = await context.params;
    const body = updateSupplierSchema.parse(await readJson(request));
    return ok(await updateSupplier(id, body, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
