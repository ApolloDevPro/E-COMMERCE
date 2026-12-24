import { handleError, ok, readJson } from "@/lib/http";
import { verifyIdentifier, verifyIdentifierSchema } from "@/lib/services/auth";

export async function POST(request: Request) {
  try {
    const body = verifyIdentifierSchema.parse(await readJson(request));
    return ok(await verifyIdentifier(body));
  } catch (error) {
    return handleError(error);
  }
}
