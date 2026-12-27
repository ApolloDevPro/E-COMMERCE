import { handleError } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { buildReportsData, reportQuerySchema, reportsToCsv, reportsToXlsHtml } from "@/lib/services/reports";

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.REPORTS_VIEW);
    const url = new URL(request.url);
    const query = reportQuerySchema.parse(Object.fromEntries(url.searchParams));
    const data = await buildReportsData({ from: query.from, to: query.to, period: query.period });
    if (query.format === "csv") {
      const csv = `\uFEFF${reportsToCsv(data)}`;
      return new Response(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="shopkart-report-${data.period}-${data.range.fromDate}-to-${data.range.toDate}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }
    if (query.format === "xls") {
      const html = reportsToXlsHtml(data);
      return new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.ms-excel; charset=utf-8",
          "Content-Disposition": `attachment; filename="shopkart-report-${data.period}-${data.range.fromDate}-to-${data.range.toDate}.xls"`,
          "Cache-Control": "no-store",
        },
      });
    }
    return Response.json({ data });
  } catch (error) {
    return handleError(error);
  }
}
