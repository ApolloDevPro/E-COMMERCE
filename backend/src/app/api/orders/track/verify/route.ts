import { handleError, ok, readJson } from "@/lib/http";
import {
  trackOrderVerifySchema,
  verifyGuestOrderAccess,
} from "@/lib/services/orders";

export async function POST(request: Request) {
  try {
    const body = trackOrderVerifySchema.parse(await readJson(request));
    return ok(await verifyGuestOrderAccess(body));
  } catch (error) {
    return handleError(error);
  }
}
