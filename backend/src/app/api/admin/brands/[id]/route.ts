import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { brandUpdateSchema, deleteBrand, updateBrand } from "@/lib/services/catalog";
import { writeAudit } from "@/lib/audit";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const { id } = await context.params;
    const body = brandUpdateSchema.parse(await readJson(request));
    const brand = await updateBrand(id, body);
    await writeAudit({
      userId: session.user.id,
      action: "brand_updated",
      entityType: "Brand",
      entityId: id,
    });
    return ok(brand);
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const { id } = await context.params;
    const result = await deleteBrand(id);
    await writeAudit({
      userId: session.user.id,
      action: "brand_deleted",
      entityType: "Brand",
      entityId: id,
    });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
