import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { createProduct } from "@/lib/services/catalog";
import { writeAudit } from "@/lib/audit";

const rowSchema = z.object({
  name: z.string().trim().min(2).max(200),
  sku: z.string().trim().min(1).max(80).optional(),
  price: z.coerce.number().positive(),
  discountPrice: z.coerce.number().positive().optional().nullable(),
  categorySlug: z.string().trim().min(1),
  brandSlug: z.string().trim().optional().nullable(),
  description: z.string().trim().max(5000).optional(),
  status: z.enum(["ACTIVE", "DRAFT", "INACTIVE", "ARCHIVED"]).optional().default("DRAFT"),
  isFeatured: z.boolean().optional().default(false),
  stockQuantity: z.coerce.number().int().min(0).max(1_000_000).optional().default(0),
  imageUrl: z.string().trim().optional().nullable(),
});

const importSchema = z.object({
  rows: z.array(rowSchema).min(1).max(100),
});

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const body = importSchema.parse(await readJson(request));

    const [categories, brands] = await Promise.all([
      prisma.category.findMany({ select: { id: true, slug: true, name: true } }),
      prisma.brand.findMany({ select: { id: true, slug: true, name: true } }),
    ]);

    const categoryMap = new Map<string, string>();
    for (const c of categories) {
      categoryMap.set(c.slug.toLowerCase(), c.id);
      categoryMap.set(c.name.toLowerCase(), c.id);
    }
    const brandMap = new Map<string, string>();
    for (const b of brands) {
      brandMap.set(b.slug.toLowerCase(), b.id);
      brandMap.set(b.name.toLowerCase(), b.id);
    }

    const created: Array<{ row: number; id: string; name: string; sku: string }> = [];
    const errors: Array<{ row: number; name: string; message: string }> = [];

    for (let i = 0; i < body.rows.length; i += 1) {
      const rowNum = i + 1;
      const row = body.rows[i];
      const categoryId = categoryMap.get(row.categorySlug.toLowerCase());
      if (!categoryId) {
        errors.push({
          row: rowNum,
          name: row.name,
          message: `Category "${row.categorySlug}" was not found`,
        });
        continue;
      }

      let brandId: string | undefined;
      if (row.brandSlug) {
        const matched = brandMap.get(row.brandSlug.toLowerCase());
        if (!matched) {
          errors.push({
            row: rowNum,
            name: row.name,
            message: `Brand "${row.brandSlug}" was not found`,
          });
          continue;
        }
        brandId = matched;
      }

      try {
        const sku =
          row.sku?.trim() ||
          `IMP-${Date.now().toString(36).toUpperCase()}-${String(rowNum).padStart(3, "0")}`;
        const description =
          row.description && row.description.trim().length >= 10
            ? row.description.trim()
            : `${row.name} — imported product listing.`;
        const product = await createProduct({
          name: row.name,
          sku,
          price: row.price,
          discountPrice: row.discountPrice ?? null,
          categoryId,
          brandId: brandId ?? null,
          description,
          status: row.status,
          isFeatured: row.isFeatured,
          images: row.imageUrl ? [{ url: row.imageUrl, isPrimary: true, sortOrder: 0 }] : [],
          videos: [],
          variants: [
            {
              sku: `${sku}-DEFAULT`,
              title: "Default",
              stockQuantity: row.stockQuantity ?? 0,
            },
          ],
        });
        created.push({
          row: rowNum,
          id: product.id,
          name: product.name,
          sku: product.sku,
        });
      } catch (err) {
        errors.push({
          row: rowNum,
          name: row.name,
          message: err instanceof Error ? err.message : "Could not create product",
        });
      }
    }

    await writeAudit({
      userId: session.user.id,
      action: "products_csv_imported",
      entityType: "Product",
      metadata: {
        totalRows: body.rows.length,
        createdCount: created.length,
        errorCount: errors.length,
      },
    });

    return ok({
      createdCount: created.length,
      errorCount: errors.length,
      created,
      errors,
    });
  } catch (error) {
    return handleError(error);
  }
}
