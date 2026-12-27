import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import {
  getRiderShipment,
  riderShipmentUpdateSchema,
  updateRiderShipment,
} from "@/lib/services/rider";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await context.params;
    return ok(await getRiderShipment(session.user.id, id));
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await context.params;
    const body = riderShipmentUpdateSchema.parse(await readJson(request));
    return ok(await updateRiderShipment(session.user.id, id, body));
  } catch (error) {
    return handleError(error);
  }
}
