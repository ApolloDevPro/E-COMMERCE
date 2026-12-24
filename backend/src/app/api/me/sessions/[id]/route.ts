import { handleError, ok } from "@/lib/http";
import { clearSessionCookie, requireUser } from "@/lib/auth/session";
import { revokeSession } from "@/lib/services/profile";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireUser();
    const { id } = await context.params;
    const result = await revokeSession(session.user.id, session.sessionId, id);
    const response = ok(result);
    if (result.current) clearSessionCookie(response);
    return response;
  } catch (error) {
    return handleError(error);
  }
}
