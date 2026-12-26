import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { adjustStock, adjustStockSchema } from "@/lib/services/inventory";

type Ctx = { params: Promise<{ variantId: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
    const { variantId } = await context.params;
    const body = adjustStockSchema.parse(await readJson(request));
    return ok(await adjustStock(variantId, body, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
