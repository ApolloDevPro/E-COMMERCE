import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { getRiderSummary } from "@/lib/services/rider";

export async function GET() {
  try {
    const session = await requireUser();
    return ok(await getRiderSummary(session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
