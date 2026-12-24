import { handleError, ok } from "@/lib/http";
import { clearSessionCookie, requireUser } from "@/lib/auth/session";
import { requestAccountDeletion } from "@/lib/services/profile";

export async function POST() {
  try {
    const { user } = await requireUser();
    const result = await requestAccountDeletion(user.id);
    const response = ok(result);
    clearSessionCookie(response);
    return response;
  } catch (error) {
    return handleError(error);
  }
}
