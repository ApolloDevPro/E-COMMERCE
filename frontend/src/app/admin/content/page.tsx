import { redirect } from "next/navigation";
import AdminContentClient, {
  type ContentPageRow,
  type FaqRow,
} from "@/components/admin/AdminContentClient";
import { serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Content — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminContentPage() {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/content");
  if (!me.data.permissions.includes("content:manage")) redirect("/admin?denied=content");

  const [pages, faqs] = await Promise.all([
    serverApiSafe<ContentPageRow[]>("/api/admin/pages"),
    serverApiSafe<FaqRow[]>("/api/admin/faqs"),
  ]);

  if (!pages.ok || !faqs.ok) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Pages &amp; FAQs</h1>
        <p className="mt-2 text-sm text-red-700">
          {!pages.ok ? pages.message : !faqs.ok ? faqs.message : "Could not load content."}
        </p>
      </div>
    );
  }

  return <AdminContentClient initialPages={pages.data} initialFaqs={faqs.data} />;
}
