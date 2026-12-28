import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { writeAudit } from "@/lib/audit";
import {
  decideSellerApplication,
  sellerDecisionSchema,
} from "@/lib/services/seller";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.SELLERS_MANAGE);
    const { id } = await context.params;
    const body = sellerDecisionSchema.parse(await readJson(request));
    const seller = await decideSellerApplication(session.user.id, id, body);
    await writeAudit({
      userId: session.user.id,
      action: `seller_${body.action.toLowerCase()}`,
      entityType: "Seller",
      entityId: seller.id,
      metadata: { status: seller.status, reason: body.reason ?? null },
    });
    return ok(seller);
  } catch (error) {
    return handleError(error);
  }
}
