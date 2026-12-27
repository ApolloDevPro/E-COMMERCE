import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { unsubscribeById } from "@/lib/services/newsletter";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CONTENT_MANAGE);
    const { id } = await context.params;
    return ok(await unsubscribeById(id, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
