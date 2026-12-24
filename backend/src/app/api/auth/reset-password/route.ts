import { handleError, ok, readJson } from "@/lib/http";
import { resetPassword, resetPasswordSchema } from "@/lib/services/auth";

export async function POST(request: Request) {
  try {
    const body = resetPasswordSchema.parse(await readJson(request));
    return ok(await resetPassword(body));
  } catch (error) {
    return handleError(error);
  }
}
