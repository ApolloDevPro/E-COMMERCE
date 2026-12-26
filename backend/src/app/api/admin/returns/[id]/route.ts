import { handleError, ok, readJson } from "@/lib/http";
import { requireAnyPermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  decideReturn,
  decideReturnSchema,
  getReturnRequest,
} from "@/lib/services/returns";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    await requireAnyPermission([
      PERMISSIONS.ORDERS_MANAGE,
      PERMISSIONS.ORDERS_VIEW,
      PERMISSIONS.REFUNDS_MANAGE,
      PERMISSIONS.SUPPORT_MANAGE,
    ]);
    const { id } = await context.params;
    return ok(await getReturnRequest(id));
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requireAnyPermission([
      PERMISSIONS.ORDERS_MANAGE,
      PERMISSIONS.REFUNDS_MANAGE,
      PERMISSIONS.SUPPORT_MANAGE,
    ]);
    const { id } = await context.params;
    const body = decideReturnSchema.parse(await readJson(request));
    return ok(
      await decideReturn(id, body, { userId: session.user.id, isStaff: true }),
    );
  } catch (error) {
    return handleError(error);
  }
}
