import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import { adjustSellerVariantStock, variantStockSchema } from "@/lib/services/seller";

type Ctx = { params: Promise<{ id: string; variantId: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requireUser();
    const { id, variantId } = await context.params;
    const body = variantStockSchema.parse(await readJson(request));
    const product = await adjustSellerVariantStock(session.user.id, id, variantId, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_inventory_updated",
      entityType: "ProductVariant",
      entityId: variantId,
      metadata: { productId: product.id, stockQuantity: body.stockQuantity },
    });
    return ok(product);
  } catch (error) {
    return handleError(error);
  }
}
