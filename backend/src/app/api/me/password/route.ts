import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { changePassword, changePasswordSchema } from "@/lib/services/auth";

export async function POST(request: Request) {
  try {
    const context = await requireUser();
    const body = changePasswordSchema.parse(await readJson(request));
    return ok(await changePassword(context.user.id, context.sessionId, body));
  } catch (error) {
    return handleError(error);
  }
}
