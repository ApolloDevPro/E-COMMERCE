import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { getTicketForUser } from "@/lib/services/support";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    return ok(await getTicketForUser(id, user.id));
  } catch (error) {
    return handleError(error);
  }
}
