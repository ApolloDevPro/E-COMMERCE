import { z } from "zod";
import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { listRiderShipments } from "@/lib/services/rider";

const querySchema = z.object({
  status: z
    .enum(["PENDING", "ASSIGNED", "DISPATCHED", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED", "RETURNED", "CANCELLED"])
    .optional(),
  scope: z.enum(["active", "completed", "all"]).optional(),
});

export async function GET(request: Request) {
  try {
    const session = await requireUser();
    const params = Object.fromEntries(new URL(request.url).searchParams.entries());
    const query = querySchema.parse(params);
    return ok(await listRiderShipments(session.user.id, query));
  } catch (error) {
    return handleError(error);
  }
}
