import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  getTicketAdmin,
  updateTicketAdmin,
  updateTicketSchema,
} from "@/lib/services/support";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    await requirePermission(PERMISSIONS.SUPPORT_MANAGE);
    const { id } = await context.params;
    return ok(await getTicketAdmin(id));
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.SUPPORT_MANAGE);
    const { id } = await context.params;
    const body = updateTicketSchema.parse(await readJson(request));
    return ok(await updateTicketAdmin(id, body, { userId: session.user.id }));
  } catch (error) {
    return handleError(error);
  }
}
