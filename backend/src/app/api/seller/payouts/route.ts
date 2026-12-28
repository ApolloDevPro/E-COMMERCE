import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import {
  getSellerFinance,
  payoutRequestSchema,
  requestSellerPayout,
} from "@/lib/services/seller";

export async function GET() {
  try {
    const session = await requireUser();
    const finance = await getSellerFinance(session.user.id);
    return ok({
      balance: finance.balance,
      pendingPayouts: finance.pendingPayouts,
      minPayoutAmount: finance.minPayoutAmount,
      payoutAccount: finance.payoutAccount,
      payouts: finance.payouts,
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const body = payoutRequestSchema.parse(await readJson(request));
    const payout = await requestSellerPayout(session.user.id, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_payout_requested",
      entityType: "SellerPayout",
      entityId: payout.id,
      metadata: { amount: payout.amount, reference: payout.reference },
    });
    return ok(payout, 201);
  } catch (error) {
    return handleError(error);
  }
}
