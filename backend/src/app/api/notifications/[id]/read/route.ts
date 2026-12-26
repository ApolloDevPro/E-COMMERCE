import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { markNotificationRead } from "@/lib/services/notifications";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Ctx) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    const result = await markNotificationRead(user.id, id);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
