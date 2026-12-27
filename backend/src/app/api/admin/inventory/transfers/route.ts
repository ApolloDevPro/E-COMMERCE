import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  createStockTransfer,
  listStockTransfers,
  stockTransferSchema,
} from "@/lib/services/inventory";

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
    const url = new URL(request.url);
    return ok(
      await listStockTransfers({
        variantId: url.searchParams.get("variantId")?.trim() || undefined,
        location: url.searchParams.get("location")?.trim() || undefined,
      }),
    );
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
    const body = stockTransferSchema.parse(await readJson(request));
    return ok(await createStockTransfer(body, session.user.id), 201);
  } catch (error) {
    return handleError(error);
  }
}
