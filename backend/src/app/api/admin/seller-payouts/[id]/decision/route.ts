import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  adminPayoutDecisionSchema,
  decideSellerPayout,
} from "@/lib/services/seller";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.PAYOUTS_MANAGE);
    const { id } = await context.params;
    const body = adminPayoutDecisionSchema.parse(await readJson(request));
    return ok(await decideSellerPayout(session.user.id, id, body));
  } catch (error) {
    return handleError(error);
  }
}
