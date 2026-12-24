import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { resolveCartOwner, setGuestCartCookie } from "@/lib/auth/cart-owner";
import { applyCoupon, removeCoupon } from "@/lib/services/cart";

const schema = z.object({ code: z.string().trim().min(1, "Enter a coupon code").max(40) });

export async function POST(request: Request) {
  try {
    const owner = await resolveCartOwner({ createGuestToken: true });
    const body = schema.parse(await readJson(request));
    const view = await applyCoupon(owner, body.code);
    const response = ok(view);
    setGuestCartCookie(response, owner);
    return response;
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE() {
  try {
    const owner = await resolveCartOwner();
    return ok(await removeCoupon(owner));
  } catch (error) {
    return handleError(error);
  }
}
