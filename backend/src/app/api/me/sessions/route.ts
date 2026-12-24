import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { listSessions } from "@/lib/services/profile";

export async function GET() {
  try {
    const context = await requireUser();
    return ok(await listSessions(context.user.id, context.sessionId));
  } catch (error) {
    return handleError(error);
  }
}
