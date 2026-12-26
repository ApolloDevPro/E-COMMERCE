import { handleError, ok } from "@/lib/http";
import { getOrderForGuest } from "@/lib/services/orders";

type Ctx = { params: Promise<{ orderNumber: string }> };

export async function GET(request: Request, context: Ctx) {
  try {
    const { orderNumber } = await context.params;
    const token = new URL(request.url).searchParams.get("token");
    return ok(await getOrderForGuest(orderNumber, token));
  } catch (error) {
    return handleError(error);
  }
}
