import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { invalidateCatalogCache } from "@/lib/cache";
import { writeAudit } from "@/lib/audit";

const bulkSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("setStatus"),
    ids: z.array(z.string().trim().min(1)).min(1).max(100),
    status: z.enum(["ACTIVE", "DRAFT", "INACTIVE", "ARCHIVED"]),
  }),
  z.object({
    action: z.literal("setFeatured"),
    ids: z.array(z.string().trim().min(1)).min(1).max(100),
    isFeatured: z.boolean(),
  }),
]);

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const body = bulkSchema.parse(await readJson(request));
    const uniqueIds = [...new Set(body.ids)];

    let updatedCount = 0;
    if (body.action === "setStatus") {
      const result = await prisma.product.updateMany({
        where: { id: { in: uniqueIds } },
        data: {
          status: body.status,
          ...(body.status === "ACTIVE" ? { publishedAt: new Date() } : {}),
        },
      });
      updatedCount = result.count;
      await writeAudit({
        userId: session.user.id,
        action: "products_bulk_status",
        entityType: "Product",
        metadata: { count: updatedCount, status: body.status, ids: uniqueIds },
      });
    } else {
      const result = await prisma.product.updateMany({
        where: { id: { in: uniqueIds } },
        data: { isFeatured: body.isFeatured },
      });
      updatedCount = result.count;
      await writeAudit({
        userId: session.user.id,
        action: "products_bulk_featured",
        entityType: "Product",
        metadata: { count: updatedCount, isFeatured: body.isFeatured, ids: uniqueIds },
      });
    }

    invalidateCatalogCache();
    return ok({ updatedCount });
  } catch (error) {
    return handleError(error);
  }
}
