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
    const product = await getProductBySlug(slug);
    const session = await getSessionContext();
    const wishlisted = session && session.user.status === "ACTIVE"
      ? await isProductWishlisted(session.user.id, product.id)
      : false;
    return ok({ ...product, wishlisted });
  } catch (error) {
    return handleError(error);
  }
}
