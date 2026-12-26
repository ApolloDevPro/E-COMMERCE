import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  deletePage,
  updatePage,
  updatePageSchema,
} from "@/lib/services/content";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CONTENT_MANAGE);
    const { id } = await context.params;
    const body = updatePageSchema.parse(await readJson(request));
    return ok(await updatePage(id, body, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CONTENT_MANAGE);
    const { id } = await context.params;
    return ok(await deletePage(id, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
