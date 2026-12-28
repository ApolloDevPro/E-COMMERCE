import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import {
  getSellerPayoutAccount,
  payoutAccountSchema,
  requestPayoutAccountChange,
} from "@/lib/services/seller";

export async function GET() {
  try {
    const session = await requireUser();
    return ok(await getSellerPayoutAccount(session.user.id));
  } catch (error) {
    return handleError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const session = await requireUser();
    const body = payoutAccountSchema.parse(await readJson(request));
    const result = await requestPayoutAccountChange(session.user.id, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_payout_account_change_requested",
      entityType: "SellerPayoutAccount",
      entityId: result.account.id,
      metadata: { provider: body.provider },
    });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
