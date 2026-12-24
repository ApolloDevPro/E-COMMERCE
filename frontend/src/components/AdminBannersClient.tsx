"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ApiError, apiFetch, apiJson } from "@/lib/api";
import type {
  AdminBanner,
  AdminBannersResponse,
  CategoryNode,
} from "@/lib/types";

const KAMPALA_TZ = "Africa/Kampala";

const TYPE_OPTIONS: Array<{ value: AdminBanner["type"]; label: string; hint: string }> = [
  { value: "OFFER", label: "Special offers", hint: "Discounts, promotions and flash sales" },
  { value: "NEW_ARRIVALS", label: "New arrivals", hint: "Showcase recently added products" },
  {
    value: "FEATURED_CATEGORIES",
    label: "Featured categories",
    hint: "Promote categories and seasonal collections",
  },
];

const THEME_OPTIONS = [
  { value: "orange", label: "Orange" },
  { value: "slate", label: "Slate" },
  { value: "emerald", label: "Emerald" },
  { value: "rose", label: "Rose" },
  { value: "violet", label: "Violet" },
  { value: "amber", label: "Amber" },
];

const PRESET_TARGETS = [
  { value: "/deals", label: "Deals page (/deals)" },
  { value: "/new-arrivals", label: "New arrivals page (/new-arrivals)" },
  { value: "/shop", label: "Shop all products (/shop)" },
  { value: "/best-sellers", label: "Best sellers (/best-sellers)" },
  { value: "/", label: "Homepage (/)" },
];

const STATUS_STYLES: Record<AdminBanner["status"], { label: string; className: string }> = {
  LIVE: { label: "Live", className: "bg-emerald-100 text-emerald-700" },
  SCHEDULED: { label: "Scheduled", className: "bg-sky-100 text-sky-700" },
  EXPIRED: { label: "Expired", className: "bg-slate-200 text-slate-600" },
  INACTIVE: { label: "Inactive", className: "bg-amber-100 text-amber-800" },
};

const TYPE_LABELS: Record<AdminBanner["type"], string> = {
  OFFER: "Special offer",
  NEW_ARRIVALS: "New arrivals",
  FEATURED_CATEGORIES: "Featured categories",
};

type PreviewData = {
  type: AdminBanner["type"];
  theme: string;
  title: string;
  subtitle: string;
  eyebrow: string;
  offerText: string;
  discountPercent: number | null;
  imageDesktopUrl: string;
  imageMobileUrl: string;
  imageAlt: string;
  ctaLabel: string;
  ctaUrl: string;
  startsAt: string;
  endsAt: string;
  countdownEnabled: boolean;
};

type FormState = {
  type: AdminBanner["type"];
  theme: string;
  title: string;
  subtitle: string;
  eyebrow: string;
  offerText: string;
  discountPercent: string;
  imageDesktopUrl: string;
  imageMobileUrl: string;
  imageAlt: string;
  ctaLabel: string;
  ctaUrl: string;
  ctaTarget: string;
  ctaCategory: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  displayOrder: string;
  countdownEnabled: boolean;
};

const PREVIEW_THEMES: Record<string, { button: string; badge: string; dot: string }> = {
  orange: {
    button: "bg-orange-500 text-white",
    badge: "bg-orange-500 text-white",
    dot: "bg-orange-500",
  },
  slate: {
    button: "bg-white text-slate-900",
    badge: "bg-slate-800 text-white",
    dot: "bg-slate-900",
  },
  emerald: {
    button: "bg-emerald-500 text-white",
    badge: "bg-emerald-500 text-white",
    dot: "bg-emerald-500",
  },
  rose: {
    button: "bg-rose-500 text-white",
    badge: "bg-rose-500 text-white",
    dot: "bg-rose-500",
  },
  violet: {
    button: "bg-violet-500 text-white",
    badge: "bg-violet-500 text-white",
    dot: "bg-violet-500",
  },
  amber: {
    button: "bg-amber-400 text-slate-900",
    badge: "bg-amber-400 text-slate-900",
    dot: "bg-amber-400",
  },
};

function themePreview(name: string) {
  return PREVIEW_THEMES[name] ?? PREVIEW_THEMES.orange;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toLocalInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInput(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: KAMPALA_TZ,
  }).format(new Date(iso));
}

function formatShortDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: KAMPALA_TZ,
  }).format(new Date(iso));
}

function flattenCategories(
  nodes: CategoryNode[],
  depth = 0,
): Array<{ id: string; name: string; slug: string; depth: number }> {
  const out: Array<{ id: string; name: string; slug: string; depth: number }> = [];
  for (const node of nodes) {
    out.push({ id: node.id, name: node.name, slug: node.slug, depth });
    out.push(...flattenCategories(node.children, depth + 1));
  }
  return out;
}

function blankForm(): FormState {
  const now = new Date();
  const end = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  return {
    type: "OFFER",
    theme: "orange",
    title: "",
    subtitle: "",
    eyebrow: "Limited-time offer",
    offerText: "",
    discountPercent: "",
    imageDesktopUrl: "",
    imageMobileUrl: "",
    imageAlt: "",
    ctaLabel: "Shop Deals",
    ctaUrl: "/deals",
    ctaTarget: "/deals",
    ctaCategory: "",
    startsAt: toLocalInput(now.toISOString()),
    endsAt: toLocalInput(end.toISOString()),
    isActive: false,
    displayOrder: "0",
    countdownEnabled: false,
  };
}

function formFromBanner(banner: AdminBanner): FormState {
  let ctaTarget = "custom";
  let ctaCategory = "";
  if (PRESET_TARGETS.some((target) => target.value === banner.ctaUrl)) {
    ctaTarget = banner.ctaUrl;
  } else if (banner.ctaUrl.startsWith("/category/")) {
    ctaTarget = "category";
    ctaCategory = banner.ctaUrl.slice("/category/".length);
  }
  return {
    type: banner.type,
    theme: banner.theme,
    title: banner.title,
    subtitle: banner.subtitle ?? "",
    eyebrow: banner.eyebrow ?? "",
    offerText: banner.offerText ?? "",
    discountPercent: banner.discountPercent != null ? String(banner.discountPercent) : "",
    imageDesktopUrl: banner.imageDesktopUrl,
    imageMobileUrl: banner.imageMobileUrl ?? "",
    imageAlt: banner.imageAlt ?? "",
    ctaLabel: banner.ctaLabel,
    ctaUrl: banner.ctaUrl,
    ctaTarget,
    ctaCategory,
    startsAt: toLocalInput(banner.startsAt),
    endsAt: toLocalInput(banner.endsAt),
    isActive: banner.isActive,
    displayOrder: String(banner.displayOrder),
    countdownEnabled: banner.countdownEnabled,
  };
}

function previewFromForm(form: FormState): PreviewData {
  return {
    type: form.type,
    theme: form.theme,
    title: form.title,
    subtitle: form.subtitle,
    eyebrow: form.eyebrow,
    offerText: form.offerText,
    discountPercent: form.discountPercent.trim()
      ? Number(form.discountPercent)
      : null,
    imageDesktopUrl: form.imageDesktopUrl,
    imageMobileUrl: form.imageMobileUrl,
    imageAlt: form.imageAlt,
    ctaLabel: form.ctaLabel,
    ctaUrl: form.ctaUrl,
    startsAt: fromLocalInput(form.startsAt),
    endsAt: fromLocalInput(form.endsAt),
    countdownEnabled: form.countdownEnabled,
  };
}

function previewFromBanner(banner: AdminBanner): PreviewData {
  return {
    type: banner.type,
    theme: banner.theme,
    title: banner.title,
    subtitle: banner.subtitle ?? "",
    eyebrow: banner.eyebrow ?? "",
    offerText: banner.offerText ?? "",
    discountPercent: banner.discountPercent,
    imageDesktopUrl: banner.imageDesktopUrl,
    imageMobileUrl: banner.imageMobileUrl ?? "",
    imageAlt: banner.imageAlt ?? "",
    ctaLabel: banner.ctaLabel,
    ctaUrl: banner.ctaUrl,
    startsAt: banner.startsAt,
    endsAt: banner.endsAt,
    countdownEnabled: banner.countdownEnabled,
  };
}

function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    const extra = Array.isArray(error.details)
      ? error.details
          .map((detail) => {
            if (detail && typeof detail === "object" && "message" in detail) {
              return String((detail as { message: unknown }).message);
            }
            return String(detail);
          })
          .filter(Boolean)
      : [];
    return [error.message, ...extra].join(" ");
  }
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function BannerPreviewCard({
  preview,
  label,
  imageOverride,
}: {
  preview: PreviewData;
  label?: string;
  imageOverride?: string;
}) {
  const theme = themePreview(preview.theme);
  const image = imageOverride || preview.imageDesktopUrl;
  const starts = preview.startsAt ? formatShortDate(preview.startsAt) : "";
  const ends = preview.endsAt ? formatShortDate(preview.endsAt) : "";

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 shadow-sm">
      {label && (
        <div className="flex items-center justify-between bg-slate-950 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-300">
          <span>{label}</span>
          <span>{TYPE_LABELS[preview.type]}</span>
        </div>
      )}
      <div className="relative flex min-h-[240px] flex-col justify-end overflow-hidden p-5 text-white">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={preview.imageAlt || preview.title || "Banner preview"}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-700 to-slate-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/60 to-slate-950/20" />
        <div className="relative max-w-lg">
          <div className="flex flex-wrap items-center gap-2">
            {preview.eyebrow && (
              <span className={`badge ${theme.badge}`}>{preview.eyebrow}</span>
            )}
            {preview.discountPercent != null && !Number.isNaN(preview.discountPercent) && (
              <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold ring-1 ring-white/30">
                {preview.discountPercent}% OFF
              </span>
            )}
          </div>
          <p className="mt-2 text-2xl font-black leading-tight">
            {preview.title || "Banner headline"}
          </p>
          {preview.subtitle && (
            <p className="mt-1.5 text-sm text-slate-100/90">{preview.subtitle}</p>
          )}
          {(preview.offerText || preview.discountPercent != null) && (
            <p className="mt-2.5 text-sm font-semibold">
              {preview.discountPercent != null && !Number.isNaN(preview.discountPercent)
                ? `-${preview.discountPercent}% `
                : ""}
              {preview.offerText}
            </p>
          )}
          {starts && ends && (
            <p className="mt-1.5 text-xs text-white/75">
              Valid {starts} &ndash; {ends}
            </p>
          )}
          {preview.countdownEnabled && (
            <p className="mt-1.5 text-xs font-semibold text-amber-300">
              Flash sale countdown shown on this slide
            </p>
          )}
          <span
            className={`mt-3 inline-flex rounded-lg px-4 py-2 text-xs font-bold shadow ${theme.button}`}
          >
            {preview.ctaLabel || "Call to action"}
          </span>
        </div>
      </div>
    </div>
  );
}

function ModalShell({
  title,
  onClose,
  children,
  maxWidth = "max-w-5xl",
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative mx-auto w-full ${maxWidth} rounded-2xl bg-white shadow-2xl`}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            &times;
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export default function AdminBannersClient({
  initial,
  categories,
  adminName,
}: {
  initial: AdminBannersResponse;
  categories: CategoryNode[];
  adminName: string;
}) {
  const [list, setList] = useState<AdminBannersResponse>(initial);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(blankForm);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploading, setUploading] = useState<"desktop" | "mobile" | null>(null);
  const [previewBanner, setPreviewBanner] = useState<AdminBanner | null>(null);

  const flatCategories = useMemo(() => flattenCategories(categories), [categories]);

  const stats = useMemo(() => {
    const impressions = list.banners.reduce((sum, b) => sum + b.impressions, 0);
    const clicks = list.banners.reduce((sum, b) => sum + b.clicks, 0);
    const live = list.banners.filter((b) => b.status === "LIVE").length;
    const ctr = impressions > 0 ? Math.round((clicks / impressions) * 1000) / 10 : 0;
    return { impressions, clicks, live, ctr };
  }, [list.banners]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function refresh(): Promise<void> {
    const next = await apiJson<AdminBannersResponse>("/api/admin/banners");
    setList(next);
  }

  function openCreate() {
    setEditingId(null);
    setForm(blankForm());
    setError(null);
    setNotice(null);
    setFormOpen(true);
  }

  function openEdit(banner: AdminBanner) {
    setEditingId(banner.id);
    setForm(formFromBanner(banner));
    setError(null);
    setNotice(null);
    setFormOpen(true);
  }

  function handleTargetChange(value: string) {
    setForm((prev) => {
      if (value === "category") {
        const slug = prev.ctaCategory;
        return {
          ...prev,
          ctaTarget: value,
          ctaUrl: slug ? `/category/${slug}` : "",
        };
      }
      if (value === "custom") {
        return { ...prev, ctaTarget: value };
      }
      return { ...prev, ctaTarget: value, ctaUrl: value };
    });
  }

  function handleCategoryChange(slug: string) {
    setForm((prev) => ({
      ...prev,
      ctaCategory: slug,
      ctaUrl: slug ? `/category/${slug}` : "",
    }));
  }

  async function handleUpload(kind: "desktop" | "mobile", file: File | undefined) {
    if (!file) return;
    setError(null);
    setUploading(kind);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await apiFetch("/api/admin/banners/upload", {
        method: "POST",
        body,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new ApiError(
          json?.error?.message ?? "Image upload failed",
          res.status,
          json?.error?.code,
          json?.error?.details,
        );
      }
      const url = json.data.url as string;
      update(kind === "desktop" ? "imageDesktopUrl" : "imageMobileUrl", url);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setUploading(null);
    }
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const startsAt = fromLocalInput(form.startsAt);
    const endsAt = fromLocalInput(form.endsAt);
    if (!startsAt || !endsAt) {
      setError("Enter a valid start date and end date.");
      return;
    }
    if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
      setError("End date must be after the start date.");
      return;
    }
    if (!form.title.trim()) {
      setError("Banner title is required.");
      return;
    }
    if (!form.imageDesktopUrl.trim()) {
      setError("Upload or enter a desktop image.");
      return;
    }
    if (!form.ctaLabel.trim() || !form.ctaUrl.trim()) {
      setError("CTA label and destination are required.");
      return;
    }
    if (form.ctaUrl.trim() === "/category/") {
      setError("Choose a category for the CTA destination.");
      return;
    }
    let discountPercent: number | null = null;
    if (form.discountPercent.trim()) {
      discountPercent = Number(form.discountPercent);
      if (!Number.isInteger(discountPercent) || discountPercent < 1 || discountPercent > 95) {
        setError("Discount must be a whole number between 1 and 95.");
        return;
      }
    }

    const payload = {
      title: form.title.trim(),
      subtitle: form.subtitle.trim() || null,
      eyebrow: form.eyebrow.trim() || null,
      offerText: form.offerText.trim() || null,
      discountPercent,
      type: form.type,
      theme: form.theme,
      imageDesktopUrl: form.imageDesktopUrl.trim(),
      imageMobileUrl: form.imageMobileUrl.trim() || null,
      imageAlt: form.imageAlt.trim() || null,
      ctaLabel: form.ctaLabel.trim(),
      ctaUrl: form.ctaUrl.trim(),
      startsAt,
      endsAt,
      isActive: form.isActive,
      displayOrder: Math.max(0, Math.min(999, Number(form.displayOrder) || 0)),
      countdownEnabled: form.countdownEnabled,
    };

    setSaving(true);
    try {
      if (editingId) {
        await apiJson<AdminBanner>(`/api/admin/banners/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await apiJson<AdminBanner>("/api/admin/banners", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      await refresh();
      setFormOpen(false);
      setNotice(editingId ? "Banner updated." : "Banner created.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(banner: AdminBanner) {
    setError(null);
    setNotice(null);
    setBusyId(banner.id);
    try {
      await apiJson<AdminBanner>(`/api/admin/banners/${banner.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !banner.isActive }),
      });
      await refresh();
      setNotice(banner.isActive ? `"${banner.title}" deactivated.` : `"${banner.title}" activated.`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyId(null);
    }
  }

  async function removeBanner(banner: AdminBanner) {
    if (!window.confirm(`Delete banner "${banner.title}"? This cannot be undone.`)) {
      return;
    }
    setError(null);
    setNotice(null);
    setBusyId(banner.id);
    try {
      await apiJson(`/api/admin/banners/${banner.id}`, { method: "DELETE" });
      await refresh();
      setNotice(`"${banner.title}" deleted.`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyId(null);
    }
  }

  async function moveBanner(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= list.banners.length) return;
    setError(null);
    setNotice(null);
    setBusyId(list.banners[index].id);
    try {
      const ordered = [...list.banners];
      const [moved] = ordered.splice(index, 1);
      ordered.splice(target, 0, moved);
      await Promise.all(
        ordered.map((banner, position) =>
          banner.displayOrder === position + 1
            ? Promise.resolve()
            : apiJson<AdminBanner>(`/api/admin/banners/${banner.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ displayOrder: position + 1 }),
              }),
        ),
      );
      await refresh();
      setNotice("Display order updated.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyId(null);
    }
  }

  const preview = previewFromForm(form);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">
            Admin dashboard
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Homepage hero banners
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage the promotional carousel on the storefront. Signed in as {adminName}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/" className="btn-secondary">
            View storefront
          </Link>
          <button type="button" onClick={openCreate} className="btn-primary">
            Create banner
          </button>
        </div>
      </div>

      {notice && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}
      {error && !formOpen && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="card p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Banners</p>
          <p className="mt-1 text-2xl font-black text-slate-900">{list.banners.length}</p>
          <p className="text-xs text-slate-400">Total configured</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Active</p>
          <p className="mt-1 text-2xl font-black text-slate-900">
            {list.activeCount}
            <span className="text-sm font-semibold text-slate-400"> / {list.maxActive}</span>
          </p>
          <p className="text-xs text-slate-400">{stats.live} live right now</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Impressions</p>
          <p className="mt-1 text-2xl font-black text-slate-900">
            {stats.impressions.toLocaleString("en-US")}
          </p>
          <p className="text-xs text-slate-400">Slide views tracked</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Clicks</p>
          <p className="mt-1 text-2xl font-black text-slate-900">
            {stats.clicks.toLocaleString("en-US")}
          </p>
          <p className="text-xs text-slate-400">CTA clicks tracked</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Click-through rate</p>
          <p className="mt-1 text-2xl font-black text-slate-900">{stats.ctr}%</p>
          <p className="text-xs text-slate-400">Clicks &divide; impressions</p>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
        Recommended: keep 3&ndash;5 active banners. Up to {list.maxActive} banners can be active at
        once and the homepage carousel shows at most {list.maxActive}. Banners outside their start
        and end dates, or deactivated ones, are hidden from shoppers automatically.
      </div>

      <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-[980px] w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Banner</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Schedule</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Performance</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.banners.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  No banners yet. Create your first promotional banner to replace the default
                  homepage hero.
                </td>
              </tr>
            )}
            {list.banners.map((banner, index) => {
              const status = STATUS_STYLES[banner.status];
              const busy = busyId === banner.id;
              return (
                <tr key={banner.id} className="align-top">
                  <td className="px-4 py-3">
                    <div className="flex items-start gap-3">
                      <div className="h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                        {banner.imageDesktopUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={banner.imageDesktopUrl}
                            alt={banner.imageAlt ?? banner.title}
                            className="h-full w-full object-cover"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{banner.title}</p>
                        <p className="text-xs text-slate-500">
                          {banner.eyebrow || "No eyebrow"}
                        </p>
                        <p className="mt-0.5 line-clamp-2 max-w-xs text-xs text-slate-400">
                          {banner.subtitle || "No description"}
                        </p>
                        {banner.discountPercent != null && (
                          <span className="mt-1 inline-flex rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-700">
                            -{banner.discountPercent}% off
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {TYPE_LABELS[banner.type]}
                    <p className="mt-0.5 text-slate-400">CTA: {banner.ctaLabel}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <p>Start: {formatDateTime(banner.startsAt)}</p>
                    <p className="mt-0.5">End: {formatDateTime(banner.endsAt)}</p>
                    {banner.countdownEnabled && (
                      <p className="mt-0.5 font-semibold text-amber-700">Countdown enabled</p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge ${status.className}`}>{status.label}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <span className="w-6 text-xs font-semibold text-slate-600">
                        {banner.displayOrder}
                      </span>
                      <button
                        type="button"
                        onClick={() => moveBanner(index, -1)}
                        disabled={busy || index === 0}
                        aria-label={`Move ${banner.title} up`}
                        className="rounded border border-slate-200 px-1.5 py-0.5 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      >
                        &uarr;
                      </button>
                      <button
                        type="button"
                        onClick={() => moveBanner(index, 1)}
                        disabled={busy || index === list.banners.length - 1}
                        aria-label={`Move ${banner.title} down`}
                        className="rounded border border-slate-200 px-1.5 py-0.5 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      >
                        &darr;
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <p>
                      {banner.impressions.toLocaleString("en-US")} views &middot;{" "}
                      {banner.clicks.toLocaleString("en-US")} clicks
                    </p>
                    <p className="mt-0.5 font-semibold text-slate-800">CTR {banner.ctr}%</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewBanner(banner)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(banner)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive(banner)}
                        disabled={busy}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {banner.isActive ? "Deactivate" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBanner(banner)}
                        disabled={busy}
                        className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {formOpen && (
        <ModalShell
          title={editingId ? "Edit banner" : "Create promotional banner"}
          onClose={() => setFormOpen(false)}
          maxWidth="max-w-6xl"
        >
          <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <div className="space-y-4">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="b-type" className="label">Slide purpose</label>
                  <select
                    id="b-type"
                    value={form.type}
                    onChange={(event) =>
                      update("type", event.target.value as AdminBanner["type"])
                    }
                    className="input"
                  >
                    {TYPE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-slate-500">
                    {TYPE_OPTIONS.find((option) => option.value === form.type)?.hint}
                  </p>
                </div>
                <div>
                  <label htmlFor="b-theme" className="label">Accent theme</label>
                  <select
                    id="b-theme"
                    value={form.theme}
                    onChange={(event) => update("theme", event.target.value)}
                    className="input"
                  >
                    {THEME_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="b-title" className="label">Headline</label>
                  <input
                    id="b-title"
                    type="text"
                    required
                    maxLength={120}
                    value={form.title}
                    onChange={(event) => update("title", event.target.value)}
                    className="input"
                    placeholder="December Mega Sale"
                  />
                </div>
                <div>
                  <label htmlFor="b-eyebrow" className="label">Label / eyebrow (optional)</label>
                  <input
                    id="b-eyebrow"
                    type="text"
                    maxLength={60}
                    value={form.eyebrow}
                    onChange={(event) => update("eyebrow", event.target.value)}
                    className="input"
                    placeholder="Limited-time offer"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="b-subtitle" className="label">Short promotional description</label>
                <textarea
                  id="b-subtitle"
                  rows={2}
                  maxLength={400}
                  value={form.subtitle}
                  onChange={(event) => update("subtitle", event.target.value)}
                  className="input"
                  placeholder="Save big on smartphones, laptops and fashion essentials."
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="b-offer" className="label">Discount / offer information</label>
                  <input
                    id="b-offer"
                    type="text"
                    maxLength={160}
                    value={form.offerText}
                    onChange={(event) => update("offerText", event.target.value)}
                    className="input"
                    placeholder="Up to 20% off selected products"
                  />
                </div>
                <div>
                  <label htmlFor="b-discount" className="label">Discount percentage (optional)</label>
                  <input
                    id="b-discount"
                    type="number"
                    min={1}
                    max={95}
                    value={form.discountPercent}
                    onChange={(event) => update("discountPercent", event.target.value)}
                    className="input"
                    placeholder="20"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="b-desktop" className="label">Desktop image</label>
                  <input
                    id="b-desktop"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(event) => handleUpload("desktop", event.target.files?.[0])}
                    disabled={uploading !== null}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-800 disabled:opacity-50"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    {uploading === "desktop"
                      ? "Uploading..."
                      : "JPEG, PNG, WebP or GIF up to 5 MB. Recommended 1600 x 900."}
                  </p>
                  <input
                    type="url"
                    value={form.imageDesktopUrl}
                    onChange={(event) => update("imageDesktopUrl", event.target.value)}
                    className="input mt-1.5 text-xs"
                    placeholder="Or paste an image URL"
                    aria-label="Desktop image URL"
                  />
                </div>
                <div>
                  <label htmlFor="b-mobile" className="label">Mobile image (optional)</label>
                  <input
                    id="b-mobile"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(event) => handleUpload("mobile", event.target.files?.[0])}
                    disabled={uploading !== null}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-800 disabled:opacity-50"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    {uploading === "mobile"
                      ? "Uploading..."
                      : "Shown on phones. Falls back to the desktop image. Recommended 900 x 1100."}
                  </p>
                  <input
                    type="url"
                    value={form.imageMobileUrl}
                    onChange={(event) => update("imageMobileUrl", event.target.value)}
                    className="input mt-1.5 text-xs"
                    placeholder="Or paste a mobile image URL"
                    aria-label="Mobile image URL"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="b-alt" className="label">Image alt text (accessibility)</label>
                <input
                  id="b-alt"
                  type="text"
                  maxLength={200}
                  value={form.imageAlt}
                  onChange={(event) => update("imageAlt", event.target.value)}
                  className="input"
                  placeholder="December Mega Sale promotion"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="b-cta-label" className="label">Button label</label>
                  <input
                    id="b-cta-label"
                    type="text"
                    required
                    maxLength={40}
                    value={form.ctaLabel}
                    onChange={(event) => update("ctaLabel", event.target.value)}
                    className="input"
                    placeholder="Shop Deals"
                  />
                </div>
                <div>
                  <label htmlFor="b-cta-target" className="label">Button destination</label>
                  <select
                    id="b-cta-target"
                    value={form.ctaTarget}
                    onChange={(event) => handleTargetChange(event.target.value)}
                    className="input"
                  >
                    {PRESET_TARGETS.map((target) => (
                      <option key={target.value} value={target.value}>
                        {target.label}
                      </option>
                    ))}
                    <option value="category">Category page</option>
                    <option value="custom">Custom URL</option>
                  </select>
                </div>
              </div>

              {form.ctaTarget === "category" && (
                <div>
                  <label htmlFor="b-cta-category" className="label">Category</label>
                  <select
                    id="b-cta-category"
                    value={form.ctaCategory}
                    onChange={(event) => handleCategoryChange(event.target.value)}
                    className="input"
                  >
                    <option value="">Select a category</option>
                    {flatCategories.map((category) => (
                      <option key={category.id} value={category.slug}>
                        {"\u00A0\u00A0".repeat(category.depth)}
                        {category.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {form.ctaTarget === "custom" && (
                <div>
                  <label htmlFor="b-cta-url" className="label">Custom URL</label>
                  <input
                    id="b-cta-url"
                    type="text"
                    required
                    value={form.ctaUrl}
                    onChange={(event) => update("ctaUrl", event.target.value)}
                    className="input"
                    placeholder="/products/tecno-camon-20-pro or https://..."
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Use a site path such as /products/slug or /category/slug, or a full https URL.
                  </p>
                </div>
              )}

              {form.ctaTarget !== "custom" && (
                <p className="text-xs text-slate-500">
                  CTA destination:{" "}
                  <span className="font-semibold text-slate-700">{form.ctaUrl || "Not set"}</span>
                </p>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="b-start" className="label">Start date &amp; time</label>
                  <input
                    id="b-start"
                    type="datetime-local"
                    required
                    value={form.startsAt}
                    onChange={(event) => update("startsAt", event.target.value)}
                    className="input"
                  />
                </div>
                <div>
                  <label htmlFor="b-end" className="label">End date &amp; time</label>
                  <input
                    id="b-end"
                    type="datetime-local"
                    required
                    value={form.endsAt}
                    onChange={(event) => update("endsAt", event.target.value)}
                    className="input"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="b-order" className="label">Display order</label>
                  <input
                    id="b-order"
                    type="number"
                    min={0}
                    max={999}
                    value={form.displayOrder}
                    onChange={(event) => update("displayOrder", event.target.value)}
                    className="input"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Lower numbers appear first in the carousel.
                  </p>
                </div>
                <div className="space-y-2 self-end pb-1">
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(event) => update("isActive", event.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Published (active on the homepage when in date range)
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.countdownEnabled}
                      onChange={(event) => update("countdownEnabled", event.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Show flash-sale countdown timer to the end date
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                <button type="submit" disabled={saving || uploading !== null} className="btn-primary">
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save changes"
                      : form.isActive
                        ? "Publish banner"
                        : "Save as draft"}
                </button>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <p className="self-center text-xs text-slate-500">
                  Preview updates live on the right before you publish.
                </p>
              </div>
            </div>

            <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
              <div>
                <p className="mb-2 text-sm font-semibold text-slate-900">Live preview</p>
                <BannerPreviewCard preview={preview} label="Desktop slide preview" />
              </div>
              {preview.imageMobileUrl && (
                <div>
                  <p className="mb-2 text-sm font-semibold text-slate-900">Mobile image preview</p>
                  <div className="max-w-xs">
                    <BannerPreviewCard
                      preview={preview}
                      label="Mobile slide preview"
                      imageOverride={preview.imageMobileUrl}
                    />
                  </div>
                </div>
              )}
              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">Preview checklist</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  <li>Headline, description and offer are easy to read over the image.</li>
                  <li>Discount matches an offer that is valid before the end date.</li>
                  <li>CTA opens the exact products or category you are advertising.</li>
                  <li>Desktop and mobile images are optimised and under 5 MB.</li>
                </ul>
              </div>
            </div>
          </form>
        </ModalShell>
      )}

      {previewBanner && (
        <ModalShell
          title={`Preview: ${previewBanner.title}`}
          onClose={() => setPreviewBanner(null)}
          maxWidth="max-w-3xl"
        >
          <BannerPreviewCard
            preview={previewFromBanner(previewBanner)}
            label={`${STATUS_STYLES[previewBanner.status].label} banner`}
          />
          {previewBanner.imageMobileUrl && (
            <div className="mt-4 max-w-xs">
              <BannerPreviewCard
                preview={previewFromBanner(previewBanner)}
                label="Mobile image"
                imageOverride={previewBanner.imageMobileUrl}
              />
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>
              Runs {formatDateTime(previewBanner.startsAt)} &rarr;{" "}
              {formatDateTime(previewBanner.endsAt)}
            </span>
            <button
              type="button"
              onClick={() => {
                const banner = previewBanner;
                setPreviewBanner(null);
                openEdit(banner);
              }}
              className="btn-secondary"
            >
              Edit this banner
            </button>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
