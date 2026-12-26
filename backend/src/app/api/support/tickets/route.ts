import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import {
  contactSchema,
  createContactTicket,
  listTicketsForUser,
} from "@/lib/services/support";

export async function GET() {
  try {
    const { user } = await requireUser();
    return ok(await listTicketsForUser(user.id));
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user } = await requireUser();
    const body = contactSchema.parse(await readJson(request));
    const ticket = await createContactTicket(
      { ...body, email: user.email ?? body.email, name: user.fullName },
      { userId: user.id, email: user.email, name: user.fullName },
    );
    return ok({ ticket }, 201);
  } catch (error) {
    return handleError(error);
  }
}
