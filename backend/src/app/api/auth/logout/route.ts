import { handleError, ok } from "@/lib/http";
import { getSessionContext, clearSessionCookie } from "@/lib/auth/session";
import { logout } from "@/lib/services/auth";

export async function POST() {
  try {
    const context = await getSessionContext();
    await logout(context?.sessionId ?? null);
    const response = ok({ message: "Signed out" });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    return handleError(error);
  }
}
