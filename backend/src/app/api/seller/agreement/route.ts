import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import {
  acceptSellerAgreement,
  getSellerAgreement,
  SELLER_AGREEMENT_VERSION,
} from "@/lib/services/seller";

const acceptSchema = z.object({
  version: z.string().trim().min(1),
  accepted: z.literal(true),
});

export async function GET() {
  try {
    return ok(getSellerAgreement());
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const body = acceptSchema.parse(await readJson(request));
    const seller = await acceptSellerAgreement(session.user.id, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_agreement_accepted",
      entityType: "Seller",
      entityId: seller.id,
      metadata: { version: SELLER_AGREEMENT_VERSION },
    });
    return ok(seller);
  } catch (error) {
    return handleError(error);
  }
}
