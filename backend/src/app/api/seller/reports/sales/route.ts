import { handleError } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import {
  getSellerSalesReport,
  sellerReportQuerySchema,
  sellerReportToCsv,
} from "@/lib/services/seller";

export async function GET(request: Request) {
  try {
    const session = await requireUser();
    const url = new URL(request.url);
    const query = sellerReportQuerySchema.parse(Object.fromEntries(url.searchParams));
    const report = await getSellerSalesReport(session.user.id, query);
    if (query.format === "csv") {
      const csv = `\uFEFF${sellerReportToCsv(report)}`;
      return new Response(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="seller-sales-${report.seller.id}-${report.range.from.slice(0, 10)}-to-${report.range.to.slice(0, 10)}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }
    return Response.json({ data: report });
  } catch (error) {
    return handleError(error);
  }
}
