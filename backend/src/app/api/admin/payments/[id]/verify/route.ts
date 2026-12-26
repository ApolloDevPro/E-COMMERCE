import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { verifyPaymentManually } from "@/lib/services/payments";

type Ctx = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  action: z.enum(["confirm", "reject"]),
  note: z.string().trim().max(300).optional().nullable(),
});

export async function POST(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.PAYMENTS_MANAGE);
    const { id } = await context.params;
    const body = bodySchema.parse(await readJson(request));
    return ok(await verifyPaymentManually(id, body.action, session.user.id, body.note));
  } catch (error) {
    return handleError(error);
  }
}
