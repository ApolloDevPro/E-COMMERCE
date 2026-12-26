import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { listInventory } from "@/lib/services/inventory";

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
    const url = new URL(request.url);
    const search = url.searchParams.get("search")?.trim() || undefined;
    const lowOnly = url.searchParams.get("lowOnly") === "true";
    const page = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
    const pageSize = Number.parseInt(url.searchParams.get("pageSize") ?? "50", 10);
    return ok(
      await listInventory({
        search,
        lowOnly,
        page: Number.isFinite(page) ? page : 1,
        pageSize: Number.isFinite(pageSize) ? pageSize : 50,
      }),
    );
  } catch (error) {
    return handleError(error);
  }
}
