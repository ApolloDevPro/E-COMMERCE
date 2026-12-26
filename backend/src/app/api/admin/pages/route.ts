import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  createPage,
  listPagesAdmin,
  pageSchema,
} from "@/lib/services/content";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.CONTENT_MANAGE);
    return ok(await listPagesAdmin());
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.CONTENT_MANAGE);
    const body = pageSchema.parse(await readJson(request));
    return ok(await createPage(body, session.user.id), 201);
  } catch (error) {
    return handleError(error);
  }
}
