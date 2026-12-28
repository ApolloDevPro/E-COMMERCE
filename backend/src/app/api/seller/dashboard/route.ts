import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { getSellerDashboard } from "@/lib/services/seller";

export async function GET() {
  try {
    const session = await requireUser();
    return ok(await getSellerDashboard(session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
