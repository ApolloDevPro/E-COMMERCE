import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import { applyAsSeller, sellerApplySchema } from "@/lib/services/seller";

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const body = sellerApplySchema.parse(await readJson(request));
    const seller = await applyAsSeller(session.user.id, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_application_submitted",
      entityType: "Seller",
      entityId: seller.id,
      metadata: { businessName: seller.businessName },
    });
    return ok(seller, 201);
  } catch (error) {
    return handleError(error);
  }
}
