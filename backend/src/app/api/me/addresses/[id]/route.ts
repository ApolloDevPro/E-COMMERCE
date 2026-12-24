import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import {
  deleteAddress,
  setDefaultAddress,
  updateAddress,
  updateAddressSchema,
} from "@/lib/services/profile";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    const body = updateAddressSchema.parse(await readJson(request));
    return ok(await updateAddress(user.id, id, body));
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    return ok(await deleteAddress(user.id, id));
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(_request: Request, context: Ctx) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    return ok(await setDefaultAddress(user.id, id));
  } catch (error) {
    return handleError(error);
  }
}
