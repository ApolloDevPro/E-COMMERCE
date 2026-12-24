import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  categoryUpdateSchema,
  deleteCategory,
  updateCategory,
} from "@/lib/services/catalog";
import { writeAudit } from "@/lib/audit";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const { id } = await context.params;
    const body = categoryUpdateSchema.parse(await readJson(request));
    const category = await updateCategory(id, body);
    await writeAudit({
      userId: session.user.id,
      action: "category_updated",
      entityType: "Category",
      entityId: id,
    });
    return ok(category);
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const { id } = await context.params;
    const result = await deleteCategory(id);
    await writeAudit({
      userId: session.user.id,
      action: "category_deleted",
      entityType: "Category",
      entityId: id,
    });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
