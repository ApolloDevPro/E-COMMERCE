import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  createRider,
  listRidersAdmin,
  riderSchema,
} from "@/lib/services/delivery";

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.DELIVERIES_MANAGE);
    const activeOnly = new URL(request.url).searchParams.get("activeOnly") === "true";
    return ok(await listRidersAdmin({ activeOnly }));
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.DELIVERIES_MANAGE);
    const body = riderSchema.parse(await readJson(request));
    return ok(await createRider(body, session.user.id), 201);
  } catch (error) {
    return handleError(error);
  }
}
