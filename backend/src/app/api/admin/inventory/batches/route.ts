import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { createStockBatch, listStockBatches, stockBatchSchema } from "@/lib/services/inventory";

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
    const url = new URL(request.url);
    const variantId = url.searchParams.get("variantId")?.trim() || undefined;
    const location = url.searchParams.get("location")?.trim() || undefined;
    const daysRaw = url.searchParams.get("expiringWithinDays");
    const expiringWithinDays = daysRaw !== null && daysRaw !== "" ? Number(daysRaw) : undefined;
    const includeEmpty = url.searchParams.get("includeEmpty") === "true";
    return ok(
      await listStockBatches({
        variantId,
        location,
        expiringWithinDays:
          expiringWithinDays !== undefined && Number.isFinite(expiringWithinDays)
            ? expiringWithinDays
            : undefined,
        includeEmpty,
      }),
    );
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
    const body = stockBatchSchema.parse(await readJson(request));
    return ok(await createStockBatch(body, session.user.id), 201);
  } catch (error) {
    return handleError(error);
  }
}
