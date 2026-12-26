import { z } from "zod";
import { handleError, ok } from "@/lib/http";
import { requireAnyPermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { listReturnsAdmin } from "@/lib/services/returns";

const querySchema = z.object({
  status: z
    .enum([
      "REQUESTED",
      "APPROVED",
      "REJECTED",
      "RECEIVED",
      "INSPECTED",
      "INSPECTION_FAILED",
      "REFUNDED",
      "COMPLETED",
      "CANCELLED",
    ])
    .optional(),
  orderId: z.string().trim().optional(),
});

export async function GET(request: Request) {
  try {
    await requireAnyPermission([
      PERMISSIONS.ORDERS_MANAGE,
      PERMISSIONS.ORDERS_VIEW,
      PERMISSIONS.REFUNDS_MANAGE,
      PERMISSIONS.SUPPORT_MANAGE,
    ]);
    const url = new URL(request.url);
    const query = querySchema.parse(Object.fromEntries(url.searchParams));
    return ok(await listReturnsAdmin(query));
  } catch (error) {
    return handleError(error);
  }
}
