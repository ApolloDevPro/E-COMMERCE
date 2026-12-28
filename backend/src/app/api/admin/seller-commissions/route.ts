import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { writeAudit } from "@/lib/audit";
import {
  commissionRuleSchema,
  createCommissionRule,
  listCommissionRulesAdmin,
} from "@/lib/services/seller";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.SELLERS_MANAGE);
    return ok(await listCommissionRulesAdmin());
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.SELLERS_MANAGE);
    const body = commissionRuleSchema.parse(await readJson(request));
    const rule = await createCommissionRule(session.user.id, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_commission_rule_created",
      entityType: "SellerCommissionRule",
      entityId: rule.id,
      metadata: { rate: Number(rule.rate), sellerId: rule.sellerId, categoryId: rule.categoryId },
    });
    return ok(rule, 201);
  } catch (error) {
    return handleError(error);
  }
}
