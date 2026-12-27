import { handleError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/services/settings";

export async function GET() {
  try {
    const settings = await getSettings();
    const [methods, zones] = await Promise.all([
      prisma.deliveryMethod.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { baseFee: "asc" }],
        select: {
          id: true,
          code: true,
          name: true,
          description: true,
          baseFee: true,
          perKgFee: true,
          freeThreshold: true,
          estimatedMinDays: true,
          estimatedMaxDays: true,
        },
      }),
      prisma.deliveryZone.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true, districts: true, feeOverride: true },
      }),
    ]);
    const districtSet = new Set<string>(settings.districts ?? []);
    for (const zone of zones) {
      for (const district of zone.districts) districtSet.add(district);
    }
    return ok({
      ...settings,
      availableDistricts: Array.from(districtSet).sort((a, b) => a.localeCompare(b)),
      deliveryMethods: methods.map((m) => ({
        ...m,
        baseFee: Number(m.baseFee),
        perKgFee: m.perKgFee !== null ? Number(m.perKgFee) : null,
        freeThreshold: m.freeThreshold !== null ? Number(m.freeThreshold) : null,
      })),
      deliveryZones: zones.map((z) => ({
        ...z,
        feeOverride: z.feeOverride !== null ? Number(z.feeOverride) : null,
      })),
    });
  } catch (error) {
    return handleError(error);
  }
}
