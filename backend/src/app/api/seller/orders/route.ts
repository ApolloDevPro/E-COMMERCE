import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { listSellerOrders, sellerOrderQuerySchema } from "@/lib/services/seller";

export async function GET(request: Request) {
  try {
    const session = await requireUser();
    const url = new URL(request.url);
    const query = sellerOrderQuerySchema.parse(Object.fromEntries(url.searchParams));
    return ok(await listSellerOrders(session.user.id, query));
  } catch (error) {
    return handleError(error);
  }
}
