import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { getSellerAdmin } from "@/lib/services/seller";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    await requirePermission(PERMISSIONS.SELLERS_MANAGE);
    const { id } = await context.params;
    return ok(await getSellerAdmin(id));
  } catch (error) {
    return handleError(error);
  }
}
