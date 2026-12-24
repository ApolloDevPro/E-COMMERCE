import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { updatePreferences, updatePreferencesSchema } from "@/lib/services/profile";

export async function PATCH(request: Request) {
  try {
    const { user } = await requireUser();
    const body = updatePreferencesSchema.parse(await readJson(request));
    return ok(await updatePreferences(user.id, body));
  } catch (error) {
    return handleError(error);
  }
}
