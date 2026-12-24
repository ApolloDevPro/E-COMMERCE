import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { categorySchema, createCategory } from "@/lib/services/catalog";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const categories = await prisma.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        _count: { select: { products: true, children: true } },
        parent: { select: { id: true, name: true } },
      },
    });
    return ok(categories);
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const body = categorySchema.parse(await readJson(request));
    const category = await createCategory(body);
    await writeAudit({
      userId: session.user.id,
      action: "category_created",
      entityType: "Category",
      entityId: category.id,
    });
    return ok(category, 201);
  } catch (error) {
    return handleError(error);
  }
}
