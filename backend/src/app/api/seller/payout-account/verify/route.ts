import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import { payoutVerifySchema, verifyPayoutAccountChange } from "@/lib/services/seller";

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const body = payoutVerifySchema.parse(await readJson(request));
    const account = await verifyPayoutAccountChange(session.user.id, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_payout_account_verified",
      entityType: "SellerPayoutAccount",
      entityId: account.id,
      metadata: { provider: account.provider },
    });
    return ok(account);
  } catch (error) {
    return handleError(error);
  }
}
