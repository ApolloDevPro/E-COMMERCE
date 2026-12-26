import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  createPurchaseOrder,
  listPurchaseOrders,
  purchaseOrderSchema,
} from "@/lib/services/inventory";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
    return ok(await listPurchaseOrders());
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
    const body = purchaseOrderSchema.parse(await readJson(request));
    return ok(await createPurchaseOrder(body, session.user.id), 201);
  } catch (error) {
    return handleError(error);
  }
}
