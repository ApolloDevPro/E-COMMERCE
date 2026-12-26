import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { replyToTicketAsCustomer } from "@/lib/services/support";

type Ctx = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  message: z.string().trim().min(1, "Enter a message").max(4000),
});

export async function POST(request: Request, context: Ctx) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    const body = bodySchema.parse(await readJson(request));
    const ticket = await replyToTicketAsCustomer(
      id,
      { message: body.message, isInternal: false },
      { userId: user.id, name: user.fullName },
    );
    return ok(ticket, 201);
  } catch (error) {
    return handleError(error);
  }
}
