import { handleError, ok, readJson } from "@/lib/http";
import { register, registerSchema } from "@/lib/services/auth";

export async function POST(request: Request) {
  try {
    const body = registerSchema.parse(await readJson(request));
    const result = await register(body, request);
    return ok(result, 201);
  } catch (error) {
    return handleError(error);
  }
}
