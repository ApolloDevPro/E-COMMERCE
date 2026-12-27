import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { reconcileInventory } from "@/lib/services/inventory";

export async function POST() {
  try {
    const session = await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
    return ok(await reconcileInventory(session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
