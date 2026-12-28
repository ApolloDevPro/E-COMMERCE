import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import { sellerProductStatusSchema, updateSellerOrderStatus } from "@/lib/services/seller";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await context.params;
    const body = sellerProductStatusSchema.parse(await readJson(request));
    const order = await updateSellerOrderStatus(session.user.id, id, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_order_status_updated",
      entityType: "SellerOrder",
      entityId: order.id,
      metadata: { status: order.status, parcel: order.code },
    });
    return ok(order);
  } catch (error) {
    return handleError(error);
  }
}
