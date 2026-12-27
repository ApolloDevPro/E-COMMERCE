import { handleError, ok } from "@/lib/http";
import { getProductBySlug } from "@/lib/services/catalog";
import { getSessionContext } from "@/lib/auth/session";
import { isProductWishlisted } from "@/lib/services/wishlist";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const session = await getSessionContext();
    const activeUser = session && session.user.status === "ACTIVE" ? session.user : null;
    const product = await getProductBySlug(slug, { viewerId: activeUser?.id });
    const wishlisted = activeUser
      ? await isProductWishlisted(activeUser.id, product.id)
      : false;
    return ok({ ...product, wishlisted });
  } catch (error) {
    return handleError(error);
  }
}
