import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { resolveCartOwner } from "@/lib/auth/cart-owner";
import { removeItem, updateItem } from "@/lib/services/cart";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({ quantity: z.unknown() });

export async function PATCH(request: Request, context: Ctx) {
  try {
    const owner = await resolveCartOwner();
    const { id } = await context.params;
    const body = schema.parse(await readJson(request));
    return ok(await updateItem(owner, id, body.quantity));
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const owner = await resolveCartOwner();
    const { id } = await context.params;
    return ok(await removeItem(owner, id));
  } catch (error) {
    return handleError(error);
  }
}
