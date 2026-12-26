"use client";

import { useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { formatDate } from "@/lib/format";

export type ContentPageRow = {
  id: string;
  slug: string;
  title: string;
  body: string;
  metaTitle: string | null;
  metaDescription: string | null;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
};

export type FaqRow = {
  id: string;
  question: string;
  answer: string;
  category: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

type Tab = "pages" | "faqs";

type PageForm = {
  slug: string;
  title: string;
  body: string;
  metaTitle: string;
  metaDescription: string;
  isPublished: boolean;
};

const EMPTY_PAGE: PageForm = {
  slug: "",
  title: "",
  body: "",
  metaTitle: "",
  metaDescription: "",
  isPublished: true,
};

type FaqForm = {
  question: string;
  answer: string;
  category: string;
  sortOrder: string;
  isActive: boolean;
};

const EMPTY_FAQ: FaqForm = { question: "", answer: "", category: "", sortOrder: "0", isActive: true };

export default function AdminContentClient({
  initialPages,
  initialFaqs,
}: {
  initialPages: ContentPageRow[];
  initialFaqs: FaqRow[];
}) {
  const [tab, setTab] = useState<Tab>("pages");
  const [pages, setPages] = useState(initialPages);
  const [faqs, setFaqs] = useState(initialFaqs);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [pageForm, setPageForm] = useState<PageForm>(EMPTY_PAGE);
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [faqForm, setFaqForm] = useState<FaqForm>(EMPTY_FAQ);
  const [editingFaqId, setEditingFaqId] = useState<string | null>(null);

  function run(action: () => Promise<void>, successText: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    action()
      .then(() => setMessage(successText))
      .catch((err) => setError(err instanceof ApiError ? err.message : "Something went wrong."))
      .finally(() => setBusy(false));
  }

  async function reloadPages() {
    setPages(await apiJson<ContentPageRow[]>("/api/admin/pages"));
  }
  async function reloadFaqs() {
    setFaqs(await apiJson<FaqRow[]>("/api/admin/faqs"));
  }

  function savePage(event: FormEvent) {
    event.preventDefault();
    const slug = pageForm.slug.trim().toLowerCase();
    const title = pageForm.title.trim();
    const body = pageForm.body.trim();
    if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      setError("Page slug must use lowercase letters, numbers, and hyphens only.");
      return;
    }
    if (title.length < 2) {
      setError("Page title must be at least 2 characters.");
      return;
    }
    if (body.length < 10) {
      setError("Page body must be at least 10 characters.");
      return;
    }
    const payload = {
      slug,
      title,
      body: pageForm.body,
      metaTitle: pageForm.metaTitle.trim() || null,
      metaDescription: pageForm.metaDescription.trim() || null,
      isPublished: pageForm.isPublished,
    };
    const id = editingPageId;
    run(async () => {
      await apiJson(id ? `/api/admin/pages/${id}` : "/api/admin/pages", {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setPageForm(EMPTY_PAGE);
      setEditingPageId(null);
      await reloadPages();
    }, id ? "Page updated." : "Page created.");
  }

  function deletePage(page: ContentPageRow) {
    if (!window.confirm(`Delete page "${page.title}" (${page.slug})?`)) return;
    run(async () => {
      await apiJson(`/api/admin/pages/${page.id}`, { method: "DELETE" });
      if (editingPageId === page.id) {
        setEditingPageId(null);
        setPageForm(EMPTY_PAGE);
      }
      await reloadPages();
    }, "Page deleted.");
  }

  function saveFaq(event: FormEvent) {
    event.preventDefault();
    const question = faqForm.question.trim();
    const answer = faqForm.answer.trim();
    const sortOrder = Number(faqForm.sortOrder || 0);
    if (question.length < 5) {
      setError("FAQ question must be at least 5 characters.");
      return;
    }
    if (answer.length < 5) {
      setError("FAQ answer must be at least 5 characters.");
      return;
    }
    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      setError("Sort order must be a whole number of 0 or greater.");
      return;
    }
    const payload = {
      question,
      answer,
      category: faqForm.category.trim() || null,
      sortOrder,
      isActive: faqForm.isActive,
    };
    const id = editingFaqId;
    run(async () => {
      await apiJson(id ? `/api/admin/faqs/${id}` : "/api/admin/faqs", {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setFaqForm(EMPTY_FAQ);
      setEditingFaqId(null);
      await reloadFaqs();
    }, id ? "FAQ updated." : "FAQ created.");
  }

  function deleteFaq(faq: FaqRow) {
    if (!window.confirm(`Delete FAQ "${faq.question}"?`)) return;
    run(async () => {
      await apiJson(`/api/admin/faqs/${faq.id}`, { method: "DELETE" });
      if (editingFaqId === faq.id) {
        setEditingFaqId(null);
        setFaqForm(EMPTY_FAQ);
      }
      await reloadFaqs();
    }, "FAQ deleted.");
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Content</p>
        <h1 className="mt-0.5 text-2xl font-bold text-slate-900 sm:text-3xl">Pages &amp; FAQs</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage informational pages (shipping, returns, privacy) and frequently asked questions.
        </p>
      </div>

      <div className="flex gap-1.5">
        {(
          [
            { id: "pages", label: `Pages (${pages.length})` },
            { id: "faqs", label: `FAQs (${faqs.length})` },
          ] as Array<{ id: Tab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setError(null);
              setMessage(null);
            }}
            className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
              tab === t.id
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

      {tab === "pages" && (
        <div className="grid gap-4 lg:grid-cols-5">
          <form onSubmit={savePage} noValidate className="card space-y-3 p-4 lg:col-span-3">
            <h2 className="text-sm font-bold text-slate-900">
              {editingPageId ? "Edit page" : "New page"}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="p-title" className="mb-1 block text-xs font-semibold text-slate-600">
                  Title
                </label>
                <input
                  id="p-title"
                  value={pageForm.title}
                  onChange={(e) => setPageForm({ ...pageForm, title: e.target.value })}
                  required
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="p-slug" className="mb-1 block text-xs font-semibold text-slate-600">
                  Slug
                </label>
                <input
                  id="p-slug"
                  value={pageForm.slug}
                  onChange={(e) => setPageForm({ ...pageForm, slug: e.target.value })}
                  placeholder="shipping-policy"
                  required
                  className="input"
                />
              </div>
            </div>
            <div>
              <label htmlFor="p-body" className="mb-1 block text-xs font-semibold text-slate-600">
                Body
              </label>
              <textarea
                id="p-body"
                value={pageForm.body}
                onChange={(e) => setPageForm({ ...pageForm, body: e.target.value })}
                rows={10}
                required
                className="input font-mono text-xs"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="p-meta-title" className="mb-1 block text-xs font-semibold text-slate-600">
                  Meta title (SEO)
                </label>
                <input
                  id="p-meta-title"
                  value={pageForm.metaTitle}
                  onChange={(e) => setPageForm({ ...pageForm, metaTitle: e.target.value })}
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="p-meta-desc" className="mb-1 block text-xs font-semibold text-slate-600">
                  Meta description (SEO)
                </label>
                <input
                  id="p-meta-desc"
                  value={pageForm.metaDescription}
                  onChange={(e) => setPageForm({ ...pageForm, metaDescription: e.target.value })}
                  className="input"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={pageForm.isPublished}
                onChange={(e) => setPageForm({ ...pageForm, isPublished: e.target.checked })}
              />
              Published
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className="btn-primary text-sm">
                {editingPageId ? "Save page" : "Create page"}
              </button>
              {editingPageId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPageId(null);
                    setPageForm(EMPTY_PAGE);
                  }}
                  className="btn-secondary text-sm"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="card overflow-x-auto lg:col-span-2">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Page</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pages.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-slate-500">
                      No content pages yet.
                    </td>
                  </tr>
                )}
                {pages.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{p.title}</p>
                      <p className="font-mono text-[11px] text-slate-500">/{p.slug}</p>
                      <p className="text-[11px] text-slate-400">Updated {formatDate(p.updatedAt)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`badge ${p.isPublished ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}
                      >
                        {p.isPublished ? "Published" : "Draft"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPageId(p.id);
                          setPageForm({
                            slug: p.slug,
                            title: p.title,
                            body: p.body,
                            metaTitle: p.metaTitle ?? "",
                            metaDescription: p.metaDescription ?? "",
                            isPublished: p.isPublished,
                          });
                        }}
                        className="text-xs font-semibold text-orange-600"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePage(p)}
                        className="ml-3 text-xs font-semibold text-red-600"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "faqs" && (
        <div className="grid gap-4 lg:grid-cols-5">
          <form onSubmit={saveFaq} noValidate className="card space-y-3 p-4 lg:col-span-2">
            <h2 className="text-sm font-bold text-slate-900">
              {editingFaqId ? "Edit FAQ" : "New FAQ"}
            </h2>
            <div>
              <label htmlFor="f-q" className="mb-1 block text-xs font-semibold text-slate-600">
                Question
              </label>
              <input
                id="f-q"
                value={faqForm.question}
                onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
                required
                className="input"
              />
            </div>
            <div>
              <label htmlFor="f-a" className="mb-1 block text-xs font-semibold text-slate-600">
                Answer
              </label>
              <textarea
                id="f-a"
                value={faqForm.answer}
                onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
                rows={4}
                required
                className="input"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="f-cat" className="mb-1 block text-xs font-semibold text-slate-600">
                  Category
                </label>
                <input
                  id="f-cat"
                  value={faqForm.category}
                  onChange={(e) => setFaqForm({ ...faqForm, category: e.target.value })}
                  placeholder="Orders"
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="f-sort" className="mb-1 block text-xs font-semibold text-slate-600">
                  Sort order
                </label>
                <input
                  id="f-sort"
                  type="number"
                  min={0}
                  value={faqForm.sortOrder}
                  onChange={(e) => setFaqForm({ ...faqForm, sortOrder: e.target.value })}
                  className="input"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={faqForm.isActive}
                onChange={(e) => setFaqForm({ ...faqForm, isActive: e.target.checked })}
              />
              Visible on storefront
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className="btn-primary text-sm">
                {editingFaqId ? "Save FAQ" : "Create FAQ"}
              </button>
              {editingFaqId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingFaqId(null);
                    setFaqForm(EMPTY_FAQ);
                  }}
                  className="btn-secondary text-sm"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="card overflow-x-auto lg:col-span-3">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">FAQ</th>
                  <th className="px-4 py-3">Sort</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {faqs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      No FAQs yet.
                    </td>
                  </tr>
                )}
                {faqs.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{f.question}</p>
                      <p className="line-clamp-2 text-xs text-slate-500">{f.answer}</p>
                      {f.category && (
                        <p className="text-[11px] text-slate-400">{f.category}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">{f.sortOrder}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`badge ${f.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}
                      >
                        {f.isActive ? "Active" : "Hidden"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingFaqId(f.id);
                          setFaqForm({
                            question: f.question,
                            answer: f.answer,
                            category: f.category ?? "",
                            sortOrder: String(f.sortOrder),
                            isActive: f.isActive,
                          });
                        }}
                        className="text-xs font-semibold text-orange-600"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFaq(f)}
                        className="ml-3 text-xs font-semibold text-red-600"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
