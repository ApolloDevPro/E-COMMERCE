import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import { recordSellerHandover, sellerHandoverSchema } from "@/lib/services/seller";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await context.params;
    const body = sellerHandoverSchema.parse(await readJson(request));
    const order = await recordSellerHandover(session.user.id, id, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_handover_recorded",
      entityType: "SellerOrder",
      entityId: order.id,
      metadata: { method: body.method, parcel: order.code },
    });
    return ok(order);
  } catch (error) {
    return handleError(error);
  }
}
