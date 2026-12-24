import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { setWishlistSharing } from "@/lib/services/wishlist";

const schema = z.object({ enabled: z.boolean() });

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    const body = schema.parse(await readJson(request));
    return ok(await setWishlistSharing(user.id, id, body.enabled));
  } catch (error) {
    return handleError(error);
  }
}
