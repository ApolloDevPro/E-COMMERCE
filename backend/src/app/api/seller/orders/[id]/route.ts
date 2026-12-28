import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { getSellerOrder } from "@/lib/services/seller";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await context.params;
    return ok(await getSellerOrder(session.user.id, id));
  } catch (error) {
    return handleError(error);
  }
}
