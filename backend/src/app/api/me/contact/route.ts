import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { contactChangeSchema, requestContactChange } from "@/lib/services/auth";

export async function POST(request: Request) {
  try {
    const { user } = await requireUser();
    const body = contactChangeSchema.parse(await readJson(request));
    return ok(await requestContactChange(user.id, body));
  } catch (error) {
    return handleError(error);
  }
}
