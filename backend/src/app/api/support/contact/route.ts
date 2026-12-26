import { handleError, ok, readJson } from "@/lib/http";
import { getSessionContext } from "@/lib/auth/session";
import { contactSchema, createContactTicket } from "@/lib/services/support";

export async function POST(request: Request) {
  try {
    const body = contactSchema.parse(await readJson(request));
    const session = await getSessionContext();
    const ticket = await createContactTicket(body, {
      userId: session?.user.status === "ACTIVE" ? session.user.id : null,
      email: session?.user.email ?? body.email,
      name: session?.user.fullName ?? body.name,
    });
    return ok({ ticket }, 201);
  } catch (error) {
    return handleError(error);
  }
}
