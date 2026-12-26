import { handleError, ok, readJson } from "@/lib/http";
import {
  requestGuestOrderAccess,
  trackOrderRequestSchema,
} from "@/lib/services/orders";

export async function POST(request: Request) {
  try {
    const body = trackOrderRequestSchema.parse(await readJson(request));
    return ok(await requestGuestOrderAccess(body));
  } catch (error) {
    return handleError(error);
  }
}
