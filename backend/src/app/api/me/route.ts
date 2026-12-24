import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { getProfile, updateProfile, updateProfileSchema } from "@/lib/services/profile";

export async function GET() {
  try {
    const { user } = await requireUser();
    return ok(await getProfile(user.id));
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await requireUser();
    const body = updateProfileSchema.parse(await readJson(request));
    return ok(await updateProfile(user.id, body));
  } catch (error) {
    return handleError(error);
  }
}
