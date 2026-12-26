import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  createDeliveryZone,
  deliveryZoneSchema,
  listDeliveryZonesAdmin,
} from "@/lib/services/delivery";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.DELIVERIES_MANAGE);
    return ok(await listDeliveryZonesAdmin());
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.DELIVERIES_MANAGE);
    const body = deliveryZoneSchema.parse(await readJson(request));
    return ok(await createDeliveryZone(body, session.user.id), 201);
  } catch (error) {
    return handleError(error);
  }
}
