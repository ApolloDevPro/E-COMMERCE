import { z } from "zod";
import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { listTicketsAdmin } from "@/lib/services/support";

const querySchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "WAITING_CUSTOMER", "RESOLVED", "CLOSED"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  category: z
    .enum(["QUESTION", "COMPLAINT", "FEEDBACK", "ORDER_ISSUE", "RETURN_REFUND", "OTHER"])
    .optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.SUPPORT_MANAGE);
    const url = new URL(request.url);
    const query = querySchema.parse(Object.fromEntries(url.searchParams));
    return ok(await listTicketsAdmin(query));
  } catch (error) {
    return handleError(error);
  }
}
