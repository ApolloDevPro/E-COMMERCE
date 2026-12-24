import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  bannerUpdateSchema,
  deleteBanner,
  getAdminBanner,
  updateBanner,
} from "@/lib/services/banners";
import { writeAudit } from "@/lib/audit";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    await requirePermission(PERMISSIONS.CONTENT_MANAGE);
    const { id } = await context.params;
    return ok(await getAdminBanner(id));
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CONTENT_MANAGE);
    const { id } = await context.params;
    const body = bannerUpdateSchema.parse(await readJson(request));
    const banner = await updateBanner(id, body);
    await writeAudit({
      userId: session.user.id,
      action: "banner_updated",
      entityType: "Banner",
      entityId: id,
    });
    return ok(banner);
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CONTENT_MANAGE);
    const { id } = await context.params;
    const result = await deleteBanner(id);
    await writeAudit({
      userId: session.user.id,
      action: "banner_deleted",
      entityType: "Banner",
      entityId: id,
    });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
