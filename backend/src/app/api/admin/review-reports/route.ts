import type { NextRequest } from "next/server";
import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { listReviewReportsAdmin } from "@/lib/services/reviews";

export async function GET(request: NextRequest) {
  try {
    await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const status = request.nextUrl.searchParams.get("status") ?? undefined;
    return ok(await listReviewReportsAdmin(status));
  } catch (error) {
    return handleError(error);
  }
}
