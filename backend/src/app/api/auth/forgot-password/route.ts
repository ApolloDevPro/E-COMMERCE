import { handleError, ok, readJson } from "@/lib/http";
import { forgotPasswordSchema, requestPasswordReset } from "@/lib/services/auth";

export async function POST(request: Request) {
  try {
    const body = forgotPasswordSchema.parse(await readJson(request));
    return ok(await requestPasswordReset(body.identifier));
  } catch (error) {
    return handleError(error);
  }
}
