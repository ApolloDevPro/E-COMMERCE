import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { getPurchaseOrder } from "@/lib/services/inventory";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
    const { id } = await context.params;
    return ok(await getPurchaseOrder(id));
  } catch (error) {
    return handleError(error);
  }
}
