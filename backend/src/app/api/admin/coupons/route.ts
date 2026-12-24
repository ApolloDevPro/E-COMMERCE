import { z } from "zod";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";

const couponCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .transform((v) => v.toUpperCase().replace(/\s+/g, "")),
  description: z.string().trim().max(240).optional().nullable(),
  type: z.enum(["PERCENT", "FIXED"]),
  value: z.coerce.number().positive(),
  minSubtotal: z.coerce.number().nonnegative().nullable().optional(),
  maxDiscount: z.coerce.number().positive().nullable().optional(),
  maxUses: z.coerce.number().int().positive().nullable().optional(),
  perUserLimit: z.coerce.number().int().positive().nullable().optional(),
  startsAt: z.string().datetime({ offset: true }).or(z.string().min(1)).nullable().optional(),
  endsAt: z.string().datetime({ offset: true }).or(z.string().min(1)).nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

function parseOptionalDate(val: string | null | undefined): Date | null {
  if (!val) return null;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) {
    throw new AppError("Invalid date value", 422, "INVALID_DATE");
  }
  return d;
}

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const coupons = await prisma.coupon.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { redemptions: true } } },
    });
    return ok(
      coupons.map((c) => ({
        id: c.id,
        code: c.code,
        description: c.description,
        type: c.type,
        value: Number(c.value),
        minSubtotal: c.minSubtotal ? Number(c.minSubtotal) : null,
        maxDiscount: c.maxDiscount ? Number(c.maxDiscount) : null,
        maxUses: c.maxUses,
        perUserLimit: c.perUserLimit,
        usedCount: c.usedCount,
        redemptionCount: c._count.redemptions,
        startsAt: c.startsAt,
        endsAt: c.endsAt,
        isActive: c.isActive,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      })),
    );
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const body = couponCreateSchema.parse(await readJson(request));

    if (body.type === "PERCENT" && body.value > 100) {
      throw new AppError("Percentage discount cannot exceed 100%", 422, "INVALID_DISCOUNT");
    }

    const startsAt = parseOptionalDate(body.startsAt);
    const endsAt = parseOptionalDate(body.endsAt);
    if (startsAt && endsAt && endsAt <= startsAt) {
      throw new AppError("End date must be after start date", 422, "INVALID_DATE_RANGE");
    }

    const clash = await prisma.coupon.findUnique({
      where: { code: body.code },
      select: { id: true },
    });
    if (clash) {
      throw new AppError("A coupon with this code already exists", 409, "CODE_IN_USE");
    }

    const coupon = await prisma.coupon.create({
      data: {
        code: body.code,
        description: body.description || null,
        type: body.type,
        value: body.value,
        minSubtotal: body.minSubtotal ?? null,
        maxDiscount: body.maxDiscount ?? null,
        maxUses: body.maxUses ?? null,
        perUserLimit: body.perUserLimit ?? null,
        startsAt,
        endsAt,
        isActive: body.isActive,
      },
    });

    await writeAudit({
      userId: session.user.id,
      action: "coupon_created",
      entityType: "Coupon",
      entityId: coupon.id,
      metadata: { code: coupon.code, type: coupon.type, value: body.value },
    });

    return ok(coupon, 201);
  } catch (error) {
    return handleError(error);
  }
}
