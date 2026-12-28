import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { getSellerFinance } from "@/lib/services/seller";

export async function GET() {
  try {
    const session = await requireUser();
    return ok(await getSellerFinance(session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
