import { z } from "zod";
import { handleError, ok } from "@/lib/http";
import { requireAnyPermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { completeReturn } from "@/lib/services/returns";

type Ctx = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  note: z.string().trim().max(500).optional().nullable(),
});

export async function POST(request: Request, context: Ctx) {
  try {
    const session = await requireAnyPermission([
      PERMISSIONS.ORDERS_MANAGE,
      PERMISSIONS.REFUNDS_MANAGE,
    ]);
    const { id } = await context.params;
    const raw = await request.text();
    let parsed: unknown = {};
    if (raw) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = {};
      }
    }
    const body = bodySchema.parse(parsed);
    return ok(await completeReturn(id, body.note, { userId: session.user.id }));
  } catch (error) {
    return handleError(error);
  }
}
