import Link from "next/link";
import type { Metadata } from "next";
import { serverApiPublic } from "@/lib/server-api";
import type { PublicFaq } from "@/lib/types";

export const metadata: Metadata = {
  title: "Frequently Asked Questions",
  description: "Answers to common questions about ordering, payments, delivery and returns on ShopKart.",
};

export default async function FaqsPage() {
  let faqs: Array<PublicFaq & { isActive?: boolean }> = [];
  try {
    faqs = await serverApiPublic<Array<PublicFaq & { isActive?: boolean }>>("/api/faqs", 30, ["content"]);
  } catch {
    faqs = [];
  }
  const active = faqs.filter((f) => f.isActive !== false);
  const groups = new Map<string, Array<PublicFaq & { isActive?: boolean }>>();
  for (const faq of active) {
    const key = faq.category?.trim() || "General";
    groups.set(key, [...(groups.get(key) ?? []), faq]);
  }
  return (
    <div className="mx-auto max-w-3xl">
      <nav className="mb-3 flex items-center gap-1 text-xs text-slate-500">
        <Link href="/" className="hover:text-orange-600">Home</Link>
        <span>/</span>
        <span className="text-slate-700">FAQs</span>
      </nav>
      <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Frequently asked questions</h1>
      <p className="mt-1 text-sm text-slate-500">
        Quick answers about shopping, delivery, payments and returns. Still stuck? Visit{" "}
        <Link href="/contact" className="text-orange-600 hover:underline">Contact us</Link> or{" "}
        <Link href="/support" className="text-orange-600 hover:underline">open a support ticket</Link>.
      </p>
      {active.length === 0 ? (
        <p className="mt-6 text-sm text-slate-500">No FAQs have been published yet.</p>
      ) : (
        <div className="mt-6 space-y-8">
          {Array.from(groups.entries()).map(([category, items]) => (
            <section key={category}>
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-orange-600">{category}</h2>
              <div className="space-y-2">
                {items.map((faq) => (
                  <details key={faq.id} className="card p-4">
                    <summary className="cursor-pointer text-sm font-semibold text-slate-900">{faq.question}</summary>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{faq.answer}</p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
