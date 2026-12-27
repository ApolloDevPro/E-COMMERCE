import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { submitReview, submitReviewSchema } from "@/lib/services/reviews";

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    const { slug } = await context.params;
    const product = await prisma.product.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!product) return ok({ items: [] });
    const items = await prisma.review.findMany({
      where: { productId: product.id, status: "APPROVED" },
      orderBy: [{ helpfulCount: "desc" }, { createdAt: "desc" }],
      take: 50,
      include: { user: { select: { fullName: true } } },
    });
    return ok({
      items: items.map((r) => ({
        id: r.id,
        rating: r.rating,
        title: r.title,
        body: r.body,
        author: r.user.fullName,
        images: r.images,
        videos: r.videos,
        helpfulCount: r.helpfulCount,
        verifiedPurchase: r.verifiedPurchase,
        adminReply: r.adminReply,
        createdAt: r.createdAt,
      })),
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request, context: Ctx) {
  try {
    const { user } = await requireUser();
    const { slug } = await context.params;
    const input = submitReviewSchema.parse(await readJson(request));
    const result = await submitReview(user.id, slug, input);
    return ok(result, 201);
  } catch (error) {
    return handleError(error);
  }
}

