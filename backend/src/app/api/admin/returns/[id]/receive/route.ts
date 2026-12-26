import { handleError, ok, readJson } from "@/lib/http";
import { requireAnyPermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { receiveReturn, receiveReturnSchema } from "@/lib/services/returns";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const session = await requireAnyPermission([
      PERMISSIONS.ORDERS_MANAGE,
      PERMISSIONS.REFUNDS_MANAGE,
    ]);
    const { id } = await context.params;
    const body = receiveReturnSchema.parse(await readJson(request));
    return ok(await receiveReturn(id, body, { userId: session.user.id }));
  } catch (error) {
    return handleError(error);
  }
}
