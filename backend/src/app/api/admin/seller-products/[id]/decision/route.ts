import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { writeAudit } from "@/lib/audit";
import { decideSellerProduct, sellerProductDecisionSchema } from "@/lib/services/seller";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const { id } = await context.params;
    const body = sellerProductDecisionSchema.parse(await readJson(request));
    const product = await decideSellerProduct(session.user.id, id, body);
    await writeAudit({
      userId: session.user.id,
      action: `seller_product_${body.action.toLowerCase()}`,
      entityType: "Product",
      entityId: product.id,
      metadata: { approvalStatus: product.approvalStatus, reason: body.reason ?? null },
    });
    return ok(product);
  } catch (error) {
    return handleError(error);
  }
}
