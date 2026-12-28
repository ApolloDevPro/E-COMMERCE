import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { writeAudit } from "@/lib/audit";
import {
  commissionRuleUpdateSchema,
  deleteCommissionRule,
  updateCommissionRule,
} from "@/lib/services/seller";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.SELLERS_MANAGE);
    const { id } = await context.params;
    const body = commissionRuleUpdateSchema.parse(await readJson(request));
    const rule = await updateCommissionRule(id, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_commission_rule_updated",
      entityType: "SellerCommissionRule",
      entityId: rule.id,
      metadata: { fields: Object.keys(body) },
    });
    return ok(rule);
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.SELLERS_MANAGE);
    const { id } = await context.params;
    const result = await deleteCommissionRule(id);
    await writeAudit({
      userId: session.user.id,
      action: "seller_commission_rule_deleted",
      entityType: "SellerCommissionRule",
      entityId: id,
    });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
