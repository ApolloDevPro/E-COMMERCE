import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import { cancelSellerOrder, sellerCancelSchema } from "@/lib/services/seller";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await context.params;
    const body = sellerCancelSchema.parse(await readJson(request));
    const order = await cancelSellerOrder(session.user.id, id, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_order_cancelled",
      entityType: "SellerOrder",
      entityId: order.id,
      metadata: { reason: body.reason, parcel: order.code },
    });
    return ok(order);
  } catch (error) {
    return handleError(error);
  }
}
