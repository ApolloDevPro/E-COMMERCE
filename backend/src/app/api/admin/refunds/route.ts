import { z } from "zod";
import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { listRefundsAdmin } from "@/lib/services/refunds";

const querySchema = z.object({
  status: z
    .enum(["REQUESTED", "APPROVED", "REJECTED", "PROCESSING", "PROCESSED", "FAILED"])
    .optional(),
  orderId: z.string().trim().optional(),
});

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.REFUNDS_MANAGE);
    const url = new URL(request.url);
    const query = querySchema.parse(Object.fromEntries(url.searchParams));
    return ok(await listRefundsAdmin(query));
  } catch (error) {
    return handleError(error);
  }
}
