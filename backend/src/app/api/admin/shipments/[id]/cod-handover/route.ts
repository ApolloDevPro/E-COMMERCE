import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { codHandoverSchema, handoverCod } from "@/lib/services/delivery";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.DELIVERIES_MANAGE);
    const { id } = await context.params;
    const body = codHandoverSchema.parse(await readJson(request));
    return ok(await handoverCod(id, body, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
