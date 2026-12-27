import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { listSubscribersAdmin } from "@/lib/services/newsletter";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.CONTENT_MANAGE);
    return ok(await listSubscribersAdmin());
  } catch (error) {
    return handleError(error);
  }
}
