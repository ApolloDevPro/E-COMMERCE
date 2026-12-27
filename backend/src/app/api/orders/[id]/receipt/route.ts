import { handleError } from "@/lib/http";
import { getSessionContext } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getOrderForGuest, getOrderForUser } from "@/lib/services/orders";
import { getSettings } from "@/lib/services/settings";

type Ctx = { params: Promise<{ id: string }> };

function esc(input: unknown): string {
  return String(input ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function GET(request: Request, context: Ctx) {
  try {
    const { id } = await context.params;
    const session = await getSessionContext();
    const token = new URL(request.url).searchParams.get("token");
    let order;
    if (session && token) {
      try {
        order = await getOrderForUser(id, session.user.id);
      } catch {
        order = await getOrderForGuest(id, token);
      }
    } else if (session) {
      order = await getOrderForUser(id, session.user.id);
    } else {
      order = await getOrderForGuest(id, token);
    }

    const settings = await getSettings();
    let taxInvoiceNumber = order.taxInvoiceNumber;
    if (settings.efrisEnabled && !taxInvoiceNumber) {
      taxInvoiceNumber = `${settings.efrisTin || "EFRIS"}-${order.orderNumber}`;
      await prisma.order
        .update({ where: { id: order.id }, data: { taxInvoiceNumber } })
        .catch(() => undefined);
    }

    const address = order.shippingAddress as Record<string, unknown>;
    const rows = order.items
      .map(
        (item) => `<tr>
          <td>${esc(item.productName)}${item.variantTitle ? `<br><span class="muted">${esc(item.variantTitle)}</span>` : ""}</td>
          <td>${esc(item.sku)}</td>
          <td class="num">${item.quantity}</td>
          <td class="num">${esc(order.currency)} ${item.unitPrice.toLocaleString()}</td>
          <td class="num">${esc(order.currency)} ${item.lineTotal.toLocaleString()}</td>
        </tr>`,
      )
      .join("");

    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Receipt ${esc(order.orderNumber)}</title>
<style>
body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;margin:0;padding:32px;background:#f8fafc}
.sheet{max-width:760px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:32px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:14px;text-transform:uppercase;letter-spacing:.06em;color:#64748b;margin:24px 0 8px}
.brand{color:#ea580c;font-weight:800;font-size:20px}.muted{color:#64748b;font-size:12px}
.row{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}
table{width:100%;border-collapse:collapse;margin-top:8px;font-size:13px}
th,td{text-align:left;padding:8px 6px;border-bottom:1px solid #e2e8f0;vertical-align:top}
th{color:#475569;font-size:11px;text-transform:uppercase;letter-spacing:.05em}
.num{text-align:right;white-space:nowrap}
.totals{max-width:300px;margin-left:auto;margin-top:12px;font-size:13px}
.totals div{display:flex;justify-content:space-between;padding:4px 0}
.totals .grand{font-weight:800;font-size:16px;border-top:2px solid #0f172a;margin-top:6px;padding-top:8px}
.badge{display:inline-block;padding:2px 8px;border-radius:999px;background:#fff7ed;color:#c2410c;font-size:11px;font-weight:700}
.foot{margin-top:28px;color:#64748b;font-size:12px;line-height:1.6}
@media print{body{background:#fff;padding:0}.sheet{border:0;padding:0}}
</style></head><body>
<div class="sheet">
  <div class="row">
    <div>
      <div class="brand">${esc(settings.siteName)}</div>
      <div class="muted">${esc(settings.contactAddress)}<br>${esc(settings.contactPhone)} · ${esc(settings.contactEmail)}</div>
    </div>
    <div style="text-align:right">
      <h1>Payment receipt</h1>
      <div class="muted">Order <strong>${esc(order.orderNumber)}</strong><br>Placed ${esc(new Date(order.placedAt).toLocaleString(settings.timezone || "Africa/Kampala"))}</div>
      <div style="margin-top:6px"><span class="badge">${esc(order.statusLabel)} · ${esc(order.paymentStatus)}</span></div>
    </div>
  </div>
  <h2>Customer &amp; delivery</h2>
  <div class="row">
    <div style="font-size:13px">
      <strong>${esc(order.customer.name)}</strong><br>
      ${esc(order.customer.email)}<br>${esc(order.customer.phone)}
    </div>
    <div style="font-size:13px;max-width:320px">
      ${esc(address.fullName ?? order.customer.name)}<br>
      ${esc(address.line1 ?? "")}${address.line2 ? `, ${esc(address.line2)}` : ""}<br>
      ${esc(address.city ?? "")}, ${esc(address.district ?? "")}<br>
      ${order.delivery.methodName ? `Delivery: ${esc(order.delivery.methodName)}` : ""}
    </div>
  </div>
  <h2>Items</h2>
  <table><thead><tr><th>Item</th><th>SKU</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Total</th></tr></thead>
  <tbody>${rows}</tbody></table>
  <div class="totals">
    <div><span>Subtotal</span><span>${esc(order.currency)} ${order.totals.subtotal.toLocaleString()}</span></div>
    ${order.totals.catalogSavings > 0 ? `<div><span>Catalog savings</span><span>- ${esc(order.currency)} ${order.totals.catalogSavings.toLocaleString()}</span></div>` : ""}
    ${order.totals.couponDiscount > 0 ? `<div><span>Coupon ${esc(order.couponCode ?? "")}</span><span>- ${esc(order.currency)} ${order.totals.couponDiscount.toLocaleString()}</span></div>` : ""}
    <div><span>Delivery fee</span><span>${esc(order.currency)} ${order.totals.deliveryFee.toLocaleString()}</span></div>
    <div><span>Tax</span><span>${esc(order.currency)} ${order.totals.tax.toLocaleString()}</span></div>
    <div class="grand"><span>Grand total</span><span>${esc(order.currency)} ${order.totals.grandTotal.toLocaleString()}</span></div>
    <div><span>Paid</span><span>${esc(order.currency)} ${order.totals.amountPaid.toLocaleString()}</span></div>
    ${order.totals.refundedTotal > 0 ? `<div><span>Refunded</span><span>${esc(order.currency)} ${order.totals.refundedTotal.toLocaleString()}</span></div>` : ""}
    <div><span>Payment method</span><span>${esc(order.paymentMethodLabel)}</span></div>
    ${taxInvoiceNumber ? `<div><span>Tax invoice</span><span>${esc(taxInvoiceNumber)}</span></div>` : ""}
  </div>
  <div class="foot">
    Thank you for shopping with ${esc(settings.siteName)}. Keep this receipt for returns and warranty claims.<br>
    ${settings.efrisEnabled ? `EFRIS TIN: ${esc(settings.efrisTin)} · Device: ${esc(settings.efrisDeviceNo)}` : "This document is a payment receipt and not a tax invoice."}
  </div>
</div>
</body></html>`;

    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="receipt-${order.orderNumber}.html"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return handleError(error);
  }
}
