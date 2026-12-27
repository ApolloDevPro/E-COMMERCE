import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ServerApiError, serverApi } from "@/lib/server-api";

type ContentPage = {
  slug: string;
  title: string;
  body: string;
  metaTitle: string | null;
  metaDescription: string | null;
  updatedAt: string;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  try {
    const { slug } = await params;
    const page = await serverApi<ContentPage>(`/api/pages/${encodeURIComponent(slug)}`);
    return {
      title: page.metaTitle || page.title,
      description: page.metaDescription || undefined,
    };
  } catch {
    return { title: "Page not found" };
  }
}

function renderInline(text: string, keyPrefix: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return parts.map((part, index) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={`${keyPrefix}-${index}`}>{part.slice(2, -2)}</strong>
    ) : (
      <span key={`${keyPrefix}-${index}`}>{part}</span>
    ),
  );
}

function renderBody(body: string) {
  const blocks = body.split(/\r?\n/);
  const nodes: React.ReactNode[] = [];
  let list: string[] = [];
  const flushList = () => {
    if (list.length === 0) return;
    nodes.push(
      <ul key={`ul-${nodes.length}`} className="my-3 list-disc space-y-1 pl-5 text-sm text-slate-600">
        {list.map((item, index) => (
          <li key={index}>{renderInline(item, `li-${nodes.length}-${index}`)}</li>
        ))}
      </ul>,
    );
    list = [];
  };
  blocks.forEach((raw, index) => {
    const line = raw.trim();
    if (!line) {
      flushList();
      return;
    }
    if (line.startsWith("### ")) {
      flushList();
      nodes.push(
        <h3 key={index} className="mt-5 text-base font-semibold text-slate-900">
          {renderInline(line.slice(4), `h3-${index}`)}
        </h3>,
      );
    } else if (line.startsWith("## ")) {
      flushList();
      nodes.push(
        <h2 key={index} className="mt-6 text-lg font-bold text-slate-900">
          {renderInline(line.slice(3), `h2-${index}`)}
        </h2>,
      );
    } else if (line.startsWith("# ")) {
      flushList();
      nodes.push(
        <h1 key={index} className="text-2xl font-bold text-slate-900">
          {renderInline(line.slice(2), `h1-${index}`)}
        </h1>,
      );
    } else if (/^[-*]\s+/.test(line)) {
      list.push(line.replace(/^[-*]\s+/, ""));
    } else {
      flushList();
      nodes.push(
        <p key={index} className="my-2 text-sm leading-relaxed text-slate-600">
          {renderInline(line, `p-${index}`)}
        </p>,
      );
    }
  });
  flushList();
  return nodes;
}

export default async function ContentPageView({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let page: ContentPage;
  try {
    page = await serverApi<ContentPage>(`/api/pages/${encodeURIComponent(slug)}`);
  } catch (error) {
    if (error instanceof ServerApiError && error.status === 404) notFound();
    throw error;
  }
  return (
    <article className="mx-auto max-w-3xl">
      <nav className="mb-3 flex items-center gap-1 text-xs text-slate-500">
        <Link href="/" className="hover:text-orange-600">Home</Link>
        <span>/</span>
        <span className="text-slate-700">{page.title}</span>
      </nav>
      <div className="card p-5 sm:p-8">{renderBody(page.body)}</div>
      <p className="mt-3 text-xs text-slate-400">
        Last updated {new Date(page.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
      </p>
    </article>
  );
}
