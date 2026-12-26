import { z } from "zod";
import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { listPaymentsAdmin, PAYMENT_METHODS } from "@/lib/services/payments";

const querySchema = z.object({
  status: z
    .enum(["PENDING", "PROCESSING", "SUCCESSFUL", "FAILED", "CANCELLED", "EXPIRED", "REFUNDED"])
    .optional(),
  method: z.enum(PAYMENT_METHODS as [string, ...string[]]).optional(),
  search: z.string().trim().max(120).optional(),
});

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.PAYMENTS_MANAGE);
    const url = new URL(request.url);
    const query = querySchema.parse(Object.fromEntries(url.searchParams));
    return ok(
      await listPaymentsAdmin({
        status: query.status,
        method: query.method as (typeof PAYMENT_METHODS)[number] | undefined,
        search: query.search,
      }),
    );
  } catch (error) {
    return handleError(error);
  }
}
