import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import {
  deleteSellerProduct,
  getSellerProduct,
  sellerProductUpdateSchema,
  updateSellerProduct,
} from "@/lib/services/seller";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await context.params;
    return ok(await getSellerProduct(session.user.id, id));
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await context.params;
    const body = sellerProductUpdateSchema.parse(await readJson(request));
    const product = await updateSellerProduct(session.user.id, id, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_product_updated",
      entityType: "Product",
      entityId: product.id,
      metadata: { fields: Object.keys(body), approvalStatus: product.approvalStatus },
    });
    return ok(product);
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await context.params;
    const result = await deleteSellerProduct(session.user.id, id);
    await writeAudit({
      userId: session.user.id,
      action: "seller_product_deleted",
      entityType: "Product",
      entityId: id,
      metadata: { archived: result.archived },
    });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
