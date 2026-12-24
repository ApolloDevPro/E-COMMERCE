import { z } from "zod";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";

const couponUpdateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .transform((v) => v.toUpperCase().replace(/\s+/g, ""))
    .optional(),
  description: z.string().trim().max(240).nullable().optional(),
  type: z.enum(["PERCENT", "FIXED"]).optional(),
  value: z.coerce.number().positive().optional(),
  minSubtotal: z.coerce.number().nonnegative().nullable().optional(),
  maxDiscount: z.coerce.number().positive().nullable().optional(),
  maxUses: z.coerce.number().int().positive().nullable().optional(),
  perUserLimit: z.coerce.number().int().positive().nullable().optional(),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

function parseOptionalDate(val: string | null | undefined): Date | null | undefined {
  if (val === undefined) return undefined;
  if (!val) return null;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) {
    throw new AppError("Invalid date value", 422, "INVALID_DATE");
  }
  return d;
}

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const { id } = await context.params;
    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing) throw new AppError("Coupon not found", 404, "COUPON_NOT_FOUND");

    const body = couponUpdateSchema.parse(await readJson(request));
    const nextType = body.type ?? existing.type;
    const nextValue = body.value ?? Number(existing.value);
    if (nextType === "PERCENT" && nextValue > 100) {
      throw new AppError("Percentage discount cannot exceed 100%", 422, "INVALID_DISCOUNT");
    }

    if (body.code && body.code !== existing.code) {
      const clash = await prisma.coupon.findUnique({
        where: { code: body.code },
        select: { id: true },
      });
      if (clash) throw new AppError("A coupon with this code already exists", 409, "CODE_IN_USE");
    }

    const startsAt = parseOptionalDate(body.startsAt);
    const endsAt = parseOptionalDate(body.endsAt);
    const finalStart = startsAt !== undefined ? startsAt : existing.startsAt;
    const finalEnd = endsAt !== undefined ? endsAt : existing.endsAt;
    if (finalStart && finalEnd && finalEnd <= finalStart) {
      throw new AppError("End date must be after start date", 422, "INVALID_DATE_RANGE");
    }

    const updated = await prisma.coupon.update({
      where: { id },
      data: {
        ...(body.code !== undefined ? { code: body.code } : {}),
        ...(body.description !== undefined ? { description: body.description || null } : {}),
        ...(body.type !== undefined ? { type: body.type } : {}),
        ...(body.value !== undefined ? { value: body.value } : {}),
        ...(body.minSubtotal !== undefined ? { minSubtotal: body.minSubtotal } : {}),
        ...(body.maxDiscount !== undefined ? { maxDiscount: body.maxDiscount } : {}),
        ...(body.maxUses !== undefined ? { maxUses: body.maxUses } : {}),
        ...(body.perUserLimit !== undefined ? { perUserLimit: body.perUserLimit } : {}),
        ...(startsAt !== undefined ? { startsAt } : {}),
        ...(endsAt !== undefined ? { endsAt } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      },
    });

    await writeAudit({
      userId: session.user.id,
      action: "coupon_updated",
      entityType: "Coupon",
      entityId: id,
      metadata: { fields: Object.keys(body) },
    });

    return ok(updated);
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const { id } = await context.params;
    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing) throw new AppError("Coupon not found", 404, "COUPON_NOT_FOUND");
    await prisma.coupon.delete({ where: { id } });
    await writeAudit({
      userId: session.user.id,
      action: "coupon_deleted",
      entityType: "Coupon",
      entityId: id,
      metadata: { code: existing.code },
    });
    return ok({ message: "Coupon deleted" });
  } catch (error) {
    return handleError(error);
  }
}
