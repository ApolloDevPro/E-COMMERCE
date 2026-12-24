import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  bannerCreateSchema,
  createBanner,
  listAdminBanners,
} from "@/lib/services/banners";
import { writeAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.CONTENT_MANAGE);
    return ok(await listAdminBanners());
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.CONTENT_MANAGE);
    const body = bannerCreateSchema.parse(await readJson(request));
    const banner = await createBanner(body);
    await writeAudit({
      userId: session.user.id,
      action: "banner_created",
      entityType: "Banner",
      entityId: banner.id,
    });
    return ok(banner, 201);
  } catch (error) {
    return handleError(error);
  }
}
