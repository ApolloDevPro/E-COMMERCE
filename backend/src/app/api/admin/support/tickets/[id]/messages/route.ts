import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { replyTicketSchema, replyToTicketAsStaff } from "@/lib/services/support";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.SUPPORT_MANAGE);
    const { id } = await context.params;
    const body = replyTicketSchema.parse(await readJson(request));
    return ok(
      await replyToTicketAsStaff(id, body, {
        userId: session.user.id,
        name: session.user.fullName,
      }),
      201,
    );
  } catch (error) {
    return handleError(error);
  }
}
