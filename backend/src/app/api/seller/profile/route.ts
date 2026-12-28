import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import { sellerProfileUpdateSchema, updateSellerProfile } from "@/lib/services/seller";

export async function PATCH(request: Request) {
  try {
    const session = await requireUser();
    const body = sellerProfileUpdateSchema.parse(await readJson(request));
    const seller = await updateSellerProfile(session.user.id, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_profile_updated",
      entityType: "Seller",
      entityId: seller.id,
      metadata: { fields: Object.keys(body) },
    });
    return ok(seller);
  } catch (error) {
    return handleError(error);
  }
}
