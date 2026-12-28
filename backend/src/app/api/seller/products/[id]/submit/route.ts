import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import { submitSellerProduct } from "@/lib/services/seller";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await context.params;
    const product = await submitSellerProduct(session.user.id, id);
    await writeAudit({
      userId: session.user.id,
      action: "seller_product_submitted",
      entityType: "Product",
      entityId: product.id,
      metadata: { sku: product.sku },
    });
    return ok(product);
  } catch (error) {
    return handleError(error);
  }
}
