import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { setTwoFactor, toggleTwoFactorSchema } from "@/lib/services/auth";

export async function POST(request: Request) {
  try {
    const { user } = await requireUser();
    const body = toggleTwoFactorSchema.parse(await readJson(request));
    return ok(await setTwoFactor(user.id, body));
  } catch (error) {
    return handleError(error);
  }
}
