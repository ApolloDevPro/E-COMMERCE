import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { getLoginHistory } from "@/lib/services/profile";

export async function GET() {
  try {
    const { user } = await requireUser();
    return ok(await getLoginHistory(user.id));
  } catch (error) {
    return handleError(error);
  }
}
