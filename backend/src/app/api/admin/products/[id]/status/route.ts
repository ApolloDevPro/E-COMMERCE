import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { setProductStatus } from "@/lib/services/catalog";
import { writeAudit } from "@/lib/audit";

const schema = z.object({
  status: z.enum(["DRAFT", "ACTIVE", "INACTIVE", "ARCHIVED"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const { id } = await context.params;
    const body = schema.parse(await readJson(request));
    const product = await setProductStatus(id, body.status);
    await writeAudit({
      userId: session.user.id,
      action: "product_status_changed",
      entityType: "Product",
      entityId: id,
      metadata: { status: body.status },
    });
    return ok(product);
  } catch (error) {
    return handleError(error);
  }
}
