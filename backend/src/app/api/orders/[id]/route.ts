import { handleError, ok } from "@/lib/http";
import { getSessionContext } from "@/lib/auth/session";
import { getOrderForGuest, getOrderForUser } from "@/lib/services/orders";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    const session = await getSessionContext();
    if (session) {
      return ok(await getOrderForUser(id, session.user.id));
    }
    const token = new URL(request.url).searchParams.get("token");
    return ok(await getOrderForGuest(id, token));
  } catch (error) {
    return handleError(error);
  }
}
