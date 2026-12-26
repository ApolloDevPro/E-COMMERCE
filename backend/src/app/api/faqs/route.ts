import { handleError, ok } from "@/lib/http";
import { listFaqsPublic } from "@/lib/services/content";

export async function GET() {
  try {
    return ok(await listFaqsPublic());
  } catch (error) {
    return handleError(error);
  }
}
