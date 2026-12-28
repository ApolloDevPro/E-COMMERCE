import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  adminPayoutQuerySchema,
  listSellerPayoutsAdmin,
} from "@/lib/services/seller";

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.PAYOUTS_MANAGE);
    const url = new URL(request.url);
    const query = adminPayoutQuerySchema.parse(Object.fromEntries(url.searchParams));
    return ok(await listSellerPayoutsAdmin(query));
  } catch (error) {
    return handleError(error);
  }
}
