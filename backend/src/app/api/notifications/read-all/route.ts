import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { markAllNotificationsRead } from "@/lib/services/notifications";

export async function POST() {
  try {
    const { user } = await requireUser();
    return ok(await markAllNotificationsRead(user.id));
  } catch (error) {
    return handleError(error);
  }
}
