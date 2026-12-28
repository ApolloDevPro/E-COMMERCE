import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import {
  createSellerProduct,
  listSellerProducts,
  sellerProductQuerySchema,
  sellerProductSchema,
} from "@/lib/services/seller";

export async function GET(request: Request) {
  try {
    const session = await requireUser();
    const url = new URL(request.url);
    const query = sellerProductQuerySchema.parse(Object.fromEntries(url.searchParams));
    return ok(await listSellerProducts(session.user.id, query));
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const body = sellerProductSchema.parse(await readJson(request));
    const product = await createSellerProduct(session.user.id, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_product_created",
      entityType: "Product",
      entityId: product.id,
      metadata: { sku: product.sku, sellerId: product.sellerId },
    });
    return ok(product, 201);
  } catch (error) {
    return handleError(error);
  }
}
