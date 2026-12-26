import { handleError, ok } from "@/lib/http";
import { requireAnyPermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { adminOrderQuerySchema, listOrdersAdmin } from "@/lib/services/orders";

function csvCell(value: unknown): string {
  const str = String(value ?? "");
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export async function GET(request: Request) {
  try {
    await requireAnyPermission([PERMISSIONS.ORDERS_VIEW, PERMISSIONS.ORDERS_MANAGE]);
    const url = new URL(request.url);
    const params = Object.fromEntries(url.searchParams);
    const format = params.format;
    const query = adminOrderQuerySchema.parse(params);

    if (format === "csv") {
      const result = await listOrdersAdmin({ ...query, page: 1, pageSize: 100 });
      const header = [
        "Order Number",
        "Placed At",
        "Customer",
        "Email",
        "Phone",
        "Status",
        "Payment Status",
        "Payment Method",
        "Currency",
        "Subtotal",
        "Delivery Fee",
        "Grand Total",
      ];
      const rows = result.items.map((o) =>
        [
          o.orderNumber,
          o.placedAt,
          o.customer.name,
          o.customer.email,
          o.customer.phone,
          o.status,
          o.paymentStatus,
          o.paymentMethodLabel,
          o.currency,
          o.totals.subtotal,
          o.totals.deliveryFee,
          o.totals.grandTotal,
        ]
          .map(csvCell)
          .join(","),
      );
      const csv = [header.join(","), ...rows].join("\n");
      return new Response(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="shopkart-orders.csv"',
          "Cache-Control": "no-store",
        },
      });
    }

    return ok(await listOrdersAdmin(query));
  } catch (error) {
    return handleError(error);
  }
}
