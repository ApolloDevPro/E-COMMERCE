import { handleError, ok, readJson } from "@/lib/http";
import { requireAnyPermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { assignRiderSchema, assignShipmentRider } from "@/lib/services/delivery";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const session = await requireAnyPermission([
      PERMISSIONS.ORDERS_MANAGE,
      PERMISSIONS.DELIVERIES_MANAGE,
    ]);
    const { id } = await context.params;
    const body = assignRiderSchema.parse(await readJson(request));
    return ok(await assignShipmentRider(id, body, { userId: session.user.id }));
  } catch (error) {
    return handleError(error);
  }
}
