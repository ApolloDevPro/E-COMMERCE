import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { removeSellerDocument } from "@/lib/services/seller";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await context.params;
    return ok(await removeSellerDocument(session.user.id, id));
  } catch (error) {
    return handleError(error);
  }
}
