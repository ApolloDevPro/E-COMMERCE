import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { getSettings, updateSettings } from "@/lib/services/settings";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
    return ok(await getSettings());
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
    const body = (await readJson(request)) as Record<string, unknown>;
    return ok(await updateSettings(body, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
