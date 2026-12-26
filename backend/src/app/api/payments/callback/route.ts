import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { applyPaymentResult } from "@/lib/services/payments";

const callbackSchema = z.object({
  reference: z.string().trim().min(1).max(80),
  status: z.enum(["SUCCESSFUL", "FAILED", "PENDING"]),
  providerTransactionId: z.string().trim().max(120).optional().nullable(),
  amount: z.coerce.number().nonnegative().optional().nullable(),
  reason: z.string().trim().max(300).optional().nullable(),
});

function webhookSecret(): string {
  return process.env.PAYMENT_WEBHOOK_SECRET ?? "shopkart-dev-webhook-secret";
}

export async function POST(request: Request) {
  try {
    const signature = request.headers.get("x-provider-signature");
    if (!signature) {
      throw new AppError("Missing webhook signature", 401, "INVALID_SIGNATURE");
    }
    const raw = await request.text();
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      throw new AppError("Request body must be valid JSON", 400, "INVALID_JSON");
    }
    const body = callbackSchema.parse(parsedJson);
    const payload = `${body.reference}:${body.status}:${body.providerTransactionId ?? ""}`;
    const expected = createHmac("sha256", webhookSecret()).update(payload).digest("hex");
    const a = Buffer.from(signature, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new AppError("Invalid webhook signature", 401, "INVALID_SIGNATURE");
    }
    const result = await applyPaymentResult({
      reference: body.reference,
      status: body.status,
      providerTransactionId: body.providerTransactionId ?? null,
      amount: body.amount ?? null,
      reason: body.reason ?? null,
      actorId: null,
    });
    return ok({ received: true, ...result });
  } catch (error) {
    return handleError(error);
  }
}
