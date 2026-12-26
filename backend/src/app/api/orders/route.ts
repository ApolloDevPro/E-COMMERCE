import { AppError, handleError, ok, readJson } from "@/lib/http";
import { getSessionContext, requireUser } from "@/lib/auth/session";
import { resolveCartOwner } from "@/lib/auth/cart-owner";
import { listOrdersForUser, placeOrder, placeOrderSchema } from "@/lib/services/orders";

export async function GET(request: Request) {
  try {
    const { user } = await requireUser();
    const url = new URL(request.url);
    const page = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
    const pageSize = Number.parseInt(url.searchParams.get("pageSize") ?? "10", 10);
    return ok(
      await listOrdersForUser(user.id, {
        page: Number.isFinite(page) ? page : 1,
        pageSize: Number.isFinite(pageSize) ? pageSize : 10,
      }),
    );
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = placeOrderSchema.parse(await readJson(request));
    const session = await getSessionContext();
    if (session && session.user.status !== "ACTIVE") {
      throw new AppError(
        "Verify your email or phone number to activate your account before placing an order.",
        403,
        "ACCOUNT_NOT_ACTIVE",
      );
    }
    const owner = await resolveCartOwner();
    const result = await placeOrder(body, {
      userId: session?.user.id ?? owner.userId ?? null,
      guestToken: owner.guestToken ?? null,
    });
    return ok(result, result.existing ? 200 : 201);
  } catch (error) {
    return handleError(error);
  }
}
