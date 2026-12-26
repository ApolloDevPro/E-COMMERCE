import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { listStockMovements } from "@/lib/services/inventory";

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
    const url = new URL(request.url);
    const variantId = url.searchParams.get("variantId")?.trim() || undefined;
    const take = Number.parseInt(url.searchParams.get("take") ?? "100", 10);
    return ok(
      await listStockMovements({
        variantId,
        take: Number.isFinite(take) ? take : 100,
      }),
    );
  } catch (error) {
    return handleError(error);
  }
}
