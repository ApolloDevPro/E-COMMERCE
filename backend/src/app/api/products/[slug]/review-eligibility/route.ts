import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { hasPurchasedProduct } from "@/lib/services/reviews";

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    const { user } = await requireUser();
    const { slug } = await context.params;
    const product = await prisma.product.findUnique({ where: { slug }, select: { id: true } });
    if (!product) return ok({ eligible: false, purchased: false, alreadyReviewed: null });
    const [purchased, existing] = await Promise.all([
      hasPurchasedProduct(user.id, product.id),
      prisma.review.findUnique({
        where: { productId_userId: { productId: product.id, userId: user.id } },
        select: { id: true, status: true },
      }),
    ]);
    return ok({ eligible: purchased && !existing, purchased, alreadyReviewed: existing });
  } catch (error) {
    return handleError(error);
  }
}
