import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  createDeliveryMethod,
  deliveryMethodSchema,
  listDeliveryMethodsAdmin,
} from "@/lib/services/delivery";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.DELIVERIES_MANAGE);
    return ok(await listDeliveryMethodsAdmin());
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.DELIVERIES_MANAGE);
    const body = deliveryMethodSchema.parse(await readJson(request));
    return ok(await createDeliveryMethod(body, session.user.id), 201);
  } catch (error) {
    return handleError(error);
  }
}
