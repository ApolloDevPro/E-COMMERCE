"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { apiFetch } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import type { CategoryNode, HeroBanner, ProductCardData } from "@/lib/types";

// ---------------------------------------------------------------------------
// Theme palette
// ---------------------------------------------------------------------------

type ThemeTokens = {
  ctaBtn: string;
  badge: string;
  accentText: string;
  dot: string;
  progressBar: string;
  discountBubble: string;
  countdownCell: string;
  glow: string;
};

const THEMES: Record<string, ThemeTokens> = {
  orange: {
    ctaBtn:
      "bg-orange-500 text-white shadow-orange-500/35 hover:bg-orange-400 active:bg-orange-600",
    badge: "bg-orange-500 text-white shadow-orange-500/25",
    accentText: "text-orange-200",
    dot: "bg-orange-400",
    progressBar: "bg-orange-400",
    discountBubble: "bg-orange-500 text-white shadow-orange-500/35",
    countdownCell: "border-orange-400/40 bg-orange-500/15 text-orange-50",
    glow: "bg-orange-500/25",
  },
  slate: {
    ctaBtn:
      "bg-white text-slate-900 shadow-white/20 hover:bg-slate-100 active:bg-slate-200",
    badge: "bg-white text-slate-900 shadow-white/20",
    accentText: "text-slate-100",
    dot: "bg-white",
    progressBar: "bg-white",
    discountBubble: "bg-white text-slate-900 shadow-white/25",
    countdownCell: "border-white/25 bg-white/10 text-white",
    glow: "bg-sky-400/20",
  },
  emerald: {
    ctaBtn:
      "bg-emerald-500 text-white shadow-emerald-500/35 hover:bg-emerald-400 active:bg-emerald-600",
    badge: "bg-emerald-500 text-white shadow-emerald-500/25",
    accentText: "text-emerald-200",
    dot: "bg-emerald-400",
    progressBar: "bg-emerald-400",
    discountBubble: "bg-emerald-500 text-white shadow-emerald-500/35",
    countdownCell: "border-emerald-400/40 bg-emerald-500/15 text-emerald-50",
    glow: "bg-emerald-500/25",
  },
  rose: {
    ctaBtn:
      "bg-rose-500 text-white shadow-rose-500/35 hover:bg-rose-400 active:bg-rose-600",
    badge: "bg-rose-500 text-white shadow-rose-500/25",
    accentText: "text-rose-200",
    dot: "bg-rose-400",
    progressBar: "bg-rose-400",
    discountBubble: "bg-rose-500 text-white shadow-rose-500/35",
    countdownCell: "border-rose-400/40 bg-rose-500/15 text-rose-50",
    glow: "bg-rose-500/25",
  },
  violet: {
    ctaBtn:
      "bg-violet-500 text-white shadow-violet-500/35 hover:bg-violet-400 active:bg-violet-600",
    badge: "bg-violet-500 text-white shadow-violet-500/25",
    accentText: "text-violet-200",
    dot: "bg-violet-400",
    progressBar: "bg-violet-400",
    discountBubble: "bg-violet-500 text-white shadow-violet-500/35",
    countdownCell: "border-violet-400/40 bg-violet-500/15 text-violet-50",
    glow: "bg-violet-500/25",
  },
  amber: {
    ctaBtn:
      "bg-amber-400 text-slate-950 shadow-amber-400/35 hover:bg-amber-300 active:bg-amber-500",
    badge: "bg-amber-400 text-slate-950 shadow-amber-400/25",
    accentText: "text-amber-200",
    dot: "bg-amber-400",
    progressBar: "bg-amber-400",
    discountBubble: "bg-amber-400 text-slate-950 shadow-amber-400/35",
    countdownCell: "border-amber-300/40 bg-amber-400/20 text-amber-50",
    glow: "bg-amber-400/25",
  },
};

function theme(name: string): ThemeTokens {
  return THEMES[name] ?? THEMES.orange;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const KLA_TZ = "Africa/Kampala";

function fmt(iso: string, full = false): string {
  return new Intl.DateTimeFormat("en-UG", {
    day: "numeric",
    month: "short",
    ...(full ? { year: "numeric" } : {}),
    timeZone: KLA_TZ,
  }).format(new Date(iso));
}

function countdown(remainingMs: number) {
  const s = Math.max(0, Math.floor(remainingMs / 1000));
  return {
    days: Math.floor(s / 86400),
    hours: Math.floor((s % 86400) / 3600),
    minutes: Math.floor((s % 3600) / 60),
    seconds: s % 60,
  };
}

// ---------------------------------------------------------------------------
// Countdown timer
// ---------------------------------------------------------------------------

function CountdownTimer({
  endsAt,
  nowMs,
  tokens,
}: {
  endsAt: string;
  nowMs: number;
  tokens: ThemeTokens;
}) {
  const rem = new Date(endsAt).getTime() - nowMs;
  if (rem <= 0) return null;
  const { days, hours, minutes, seconds } = countdown(rem);
  const units: [string, number][] = [
    ["days", days],
    ["hrs", hours],
    ["min", minutes],
    ["sec", seconds],
  ];
  return (
    <div className="mt-4">
      <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="h-3.5 w-3.5"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" d="M12 7v5l3 2" />
        </svg>
        Offer ends in
      </p>
      <div className="flex items-start gap-1.5" aria-live="off" aria-atomic="true">
        {units.map(([label, value], i) => (
          <div key={label} className="flex items-start gap-1.5">
            <div
              className={`flex min-w-[54px] flex-col items-center rounded-xl border px-2.5 py-1.5 backdrop-blur-md ${tokens.countdownCell}`}
            >
              <span className="text-xl font-black tabular-nums leading-none sm:text-2xl">
                {String(value).padStart(2, "0")}
              </span>
              <span className="mt-1 text-[9px] font-bold uppercase tracking-[0.16em] opacity-70">
                {label}
              </span>
            </div>
            {i < units.length - 1 && (
              <span className="pt-1 text-lg font-black leading-none text-white/35">:</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Right-panel: New arrivals
// ---------------------------------------------------------------------------

function NewArrivalsPanel({ products }: { products: ProductCardData[] }) {
  if (products.length === 0) return null;
  const display = products.slice(0, 4);
  return (
    <div
      className="w-full overflow-hidden rounded-3xl border border-white/15 bg-slate-950/50 shadow-2xl shadow-black/40 backdrop-blur-xl"
      aria-label="New this week"
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"
              />
            </svg>
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/50">
              Fresh drops
            </p>
            <p className="text-sm font-bold leading-tight text-white">New this week</p>
          </div>
        </div>
        <span className="rounded-full bg-emerald-400 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-emerald-950">
          Just in
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 p-3">
        {display.map((product) => (
          <Link
            key={product.id}
            href={`/products/${product.slug}`}
            className="group flex items-center gap-2.5 rounded-2xl border border-white/5 bg-white/[0.04] p-2 transition hover:border-white/20 hover:bg-white/10"
          >
            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-slate-800 ring-1 ring-white/10">
              {product.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={product.image.url}
                  alt={product.image.alt ?? product.name}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-slate-700 to-slate-900" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-[11px] font-semibold leading-snug text-white/85 group-hover:text-white">
                {product.name}
              </p>
              <p className="mt-0.5 text-[11px] font-black text-orange-300">
                {formatMoney(product.currentPrice, product.currency)}
              </p>
            </div>
          </Link>
        ))}
      </div>
      <div className="border-t border-white/10 px-4 py-2.5">
        <Link
          href="/new-arrivals"
          className="group/link flex items-center justify-between text-xs font-semibold text-white/70 transition hover:text-white"
        >
          See all new arrivals
          <svg
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-3.5 w-3.5 transition-transform group-hover/link:translate-x-0.5"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z"
              clipRule="evenodd"
            />
          </svg>
        </Link>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Right-panel: Featured categories
// ---------------------------------------------------------------------------

function CategoriesPanel({ categories }: { categories: CategoryNode[] }) {
  if (categories.length === 0) return null;
  const display = categories.slice(0, 4);
  return (
    <div
      className="w-full overflow-hidden rounded-3xl border border-white/15 bg-slate-950/50 shadow-2xl shadow-black/40 backdrop-blur-xl"
      aria-label="Featured categories"
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/50">
              Curated for you
            </p>
            <p className="text-sm font-bold leading-tight text-white">Seasonal collections</p>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 p-3">
        {display.map((cat) => (
          <Link
            key={cat.id}
            href={`/category/${cat.slug}`}
            className="group relative block overflow-hidden rounded-2xl ring-1 ring-white/10 transition hover:ring-white/30"
          >
            <div className="aspect-[16/10]">
              {cat.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={cat.imageUrl}
                  alt={cat.name}
                  loading="lazy"
                  className="h-full w-full object-cover opacity-75 transition duration-500 group-hover:scale-110 group-hover:opacity-95"
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-emerald-700/60 via-slate-800 to-slate-900" />
              )}
            </div>
            <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent p-2.5">
              <p className="line-clamp-1 text-xs font-bold leading-tight text-white">
                {cat.name}
              </p>
              <p className="text-[10px] text-white/60">
                {cat.productCount} item{cat.productCount === 1 ? "" : "s"}
              </p>
            </div>
          </Link>
        ))}
      </div>
      <div className="border-t border-white/10 px-4 py-2.5">
        <Link
          href="/shop"
          className="group/link flex items-center justify-between text-xs font-semibold text-white/70 transition hover:text-white"
        >
          Browse all products
          <svg
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-3.5 w-3.5 transition-transform group-hover/link:translate-x-0.5"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z"
              clipRule="evenodd"
            />
          </svg>
        </Link>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Right-panel: Offer summary
// ---------------------------------------------------------------------------

function OfferPanel({
  discountPercent,
  offerText,
  endsAt,
  tokens,
}: {
  discountPercent: number | null;
  offerText: string | null;
  endsAt: string;
  tokens: ThemeTokens;
}) {
  if (!discountPercent && !offerText) return null;
  return (
    <div
      className="relative w-full overflow-hidden rounded-3xl border border-white/15 bg-slate-950/50 p-6 text-center shadow-2xl shadow-black/40 backdrop-blur-xl"
      aria-label="Offer highlight"
    >
      <div
        className={`pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full blur-3xl ${tokens.glow}`}
      />
      <div className="relative flex flex-col items-center gap-4">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-white/65">
          <span className={`h-1.5 w-1.5 rounded-full ${tokens.dot}`} />
          Current promotion
        </p>

        {discountPercent ? (
          <div
            className={`relative flex h-24 w-24 flex-col items-center justify-center rounded-full shadow-2xl ring-4 ring-white/10 ${tokens.discountBubble}`}
          >
            <span className="text-3xl font-black leading-none tracking-tight">
              {discountPercent}%
            </span>
            <span className="mt-1 text-[10px] font-bold uppercase tracking-[0.22em] opacity-85">
              Off
            </span>
          </div>
        ) : null}

        <div>
          {offerText && (
            <p className="text-balance text-base font-extrabold leading-snug text-white sm:text-lg">
              {offerText}
            </p>
          )}
          <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-white/55">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-3.5 w-3.5"
              aria-hidden="true"
            >
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path strokeLinecap="round" d="M3 10h18M8 3v4M16 3v4" />
            </svg>
            Valid until {fmt(endsAt, true)}
          </p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Individual slide
// ---------------------------------------------------------------------------

function Slide({
  banner,
  index,
  total,
  isCurrent,
  newArrivals,
  categories,
  nowMs,
  onCtaClick,
}: {
  banner: HeroBanner;
  index: number;
  total: number;
  isCurrent: boolean;
  newArrivals: ProductCardData[];
  categories: CategoryNode[];
  nowMs: number;
  onCtaClick: (id: string) => void;
}) {
  const t = theme(banner.theme);
  const showCountdown =
    banner.countdownEnabled &&
    new Date(banner.endsAt).getTime() - nowMs > 0;

  return (
    <article
      className="relative flex min-h-[440px] w-full shrink-0 overflow-hidden sm:min-h-[450px] lg:min-h-[490px]"
      aria-roledescription="slide"
      aria-label={`Slide ${index + 1} of ${total}: ${banner.title}`}
      aria-hidden={!isCurrent}
      inert={!isCurrent}
    >
      {/* Background image with a slow Ken Burns zoom on the active slide */}
      <picture>
        {banner.imageMobileUrl && (
          <source media="(min-width: 640px)" srcSet={banner.imageDesktopUrl} />
        )}
        <img
          src={banner.imageMobileUrl ?? banner.imageDesktopUrl}
          alt={banner.imageAlt ?? banner.title}
          loading={index === 0 ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={index === 0 ? "high" : "auto"}
          className={`absolute inset-0 h-full w-full object-cover transition-transform duration-[7000ms] ease-out motion-reduce:transition-none motion-reduce:scale-100 ${
            isCurrent ? "scale-105" : "scale-100"
          }`}
        />
      </picture>

      {/* Base gradient overlay — stronger on the left for text legibility */}
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/70 to-slate-950/15" />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-slate-950/20 sm:hidden" />
      {/* Subtle dotted texture */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.16] [background-image:radial-gradient(rgba(255,255,255,0.55)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_right,black,transparent_70%)]"
        aria-hidden="true"
      />
      {/* Ambient theme glow */}
      <div
        className={`pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full blur-3xl ${t.glow}`}
        aria-hidden="true"
      />
      {/* Bottom fade for navigation controls */}
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/80 to-transparent" />

      {/* Content */}
      <div className="relative z-[1] mx-auto grid w-full max-w-7xl content-center gap-8 px-4 pb-16 pt-8 sm:pb-16 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_350px] lg:items-center lg:gap-10 lg:pb-14 lg:pt-12 xl:grid-cols-[minmax(0,1fr)_370px]">
        {/* Left: copy */}
        <div className="max-w-2xl self-center text-white">
          <div className="flex flex-wrap items-center gap-2">
            {banner.eyebrow && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] shadow-lg ${t.badge}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current opacity-75" />
                {banner.eyebrow}
              </span>
            )}
            {banner.discountPercent != null && (
              <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-black tracking-wide text-white backdrop-blur-md">
                {banner.discountPercent}% OFF
              </span>
            )}
          </div>

          <h1 className="mt-4 line-clamp-3 text-balance text-3xl font-black leading-[1.08] tracking-tight text-white drop-shadow-sm sm:text-4xl lg:text-[2.6rem] xl:text-[3rem]">
            {banner.title}
          </h1>

          {banner.subtitle && (
            <p className="mt-3 line-clamp-2 max-w-xl text-sm leading-relaxed text-slate-200/90 sm:text-base">
              {banner.subtitle}
            </p>
          )}

          {banner.offerText && (
            <p
              className={`mt-4 inline-flex max-w-full items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3.5 py-1.5 text-xs font-bold backdrop-blur-md sm:text-sm ${t.accentText}`}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7c-2.5 0-4-1.1-4-2.5S9.5 2 12 7zm0 0c2.5 0 4-1.1 4-2.5S14.5 2 12 7z"
                />
              </svg>
              <span className="line-clamp-1">{banner.offerText}</span>
            </p>
          )}

          {showCountdown && (
            <CountdownTimer endsAt={banner.endsAt} nowMs={nowMs} tokens={t} />
          )}

          <p className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-white/55">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-3.5 w-3.5"
              aria-hidden="true"
            >
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path strokeLinecap="round" d="M3 10h18M8 3v4M16 3v4" />
            </svg>
            {fmt(banner.startsAt)} &ndash; {fmt(banner.endsAt, true)}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a
              href={banner.ctaUrl}
              onClick={() => onCtaClick(banner.id)}
              className={`group/cta inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-black tracking-wide shadow-xl transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 active:translate-y-0 sm:px-7 sm:text-base ${t.ctaBtn}`}
            >
              {banner.ctaLabel}
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-4 w-4 transition-transform duration-200 group-hover/cta:translate-x-1"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z"
                  clipRule="evenodd"
                />
              </svg>
            </a>
            <Link
              href="/deals"
              className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/[0.06] px-5 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:border-white/40 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
            >
              Today&apos;s deals
            </Link>
          </div>
        </div>

        {/* Right: contextual panel */}
        <div className="hidden lg:block">
          {banner.type === "NEW_ARRIVALS" && (
            <NewArrivalsPanel products={newArrivals} />
          )}
          {banner.type === "FEATURED_CATEGORIES" && (
            <CategoriesPanel categories={categories} />
          )}
          {banner.type === "OFFER" && (
            <OfferPanel
              discountPercent={banner.discountPercent}
              offerText={banner.offerText}
              endsAt={banner.endsAt}
              tokens={t}
            />
          )}
        </div>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Progress bar
// ---------------------------------------------------------------------------

function ProgressBar({
  paused,
  durationMs,
  tokens,
}: {
  paused: boolean;
  durationMs: number;
  tokens: ThemeTokens;
}) {
  return (
    <div className="absolute bottom-0 left-0 right-0 z-20 h-1 bg-white/10">
      <div
        className={`h-full origin-left ${tokens.progressBar} ${
          paused ? "[animation-play-state:paused]" : ""
        }`}
        style={{
          animation: `hero-progress ${durationMs}ms linear forwards`,
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Arrow button
// ---------------------------------------------------------------------------

function ArrowButton({
  direction,
  onClick,
  label,
}: {
  direction: "prev" | "next";
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
    >
      {direction === "prev" ? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m15 18-6-6 6-6" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
        </svg>
      )}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Trust strip
// ---------------------------------------------------------------------------

type TrustItem = {
  title: string;
  subtitle: string;
  icon: ReactNode;
};

const TRUST_ITEMS: TrustItem[] = [
  {
    title: "Free delivery over UGX 200k",
    subtitle: "On standard delivery orders",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" />
        <circle cx="7" cy="18" r="1.8" />
        <circle cx="17" cy="18" r="1.8" />
      </svg>
    ),
  },
  {
    title: "Flexible payments",
    subtitle: "Mobile Money, card & cash",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
        <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
        <path strokeLinecap="round" d="M10 18.5h4" />
      </svg>
    ),
  },
  {
    title: "7-day easy returns",
    subtitle: "Shop with confidence",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 1 0 2.6-6.4M3 4v5h5" />
      </svg>
    ),
  },
  {
    title: "100% genuine products",
    subtitle: "From authorised suppliers",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m9 12 2 2 4-4" />
      </svg>
    ),
  },
];

function TrustStrip() {
  return (
    <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
      {TRUST_ITEMS.map((item) => (
        <div
          key={item.title}
          className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 shadow-sm"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 ring-1 ring-orange-100">
            {item.icon}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-900 sm:text-[13px]">
              {item.title}
            </p>
            <p className="truncate text-[11px] text-slate-500">{item.subtitle}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fallback hero — shown when no active banners exist
// ---------------------------------------------------------------------------

function FallbackHero({
  newArrivals,
  categories,
}: {
  newArrivals: ProductCardData[];
  categories: CategoryNode[];
}) {
  return (
    <section className="full-bleed relative overflow-hidden rounded-2xl bg-slate-950 shadow-[0_18px_40px_-24px_rgba(15,23,42,0.5)] sm:rounded-3xl">
      <div
        className="absolute inset-0 bg-[radial-gradient(120%_120%_at_100%_0%,rgba(234,88,12,0.35)_0%,rgba(15,23,42,0)_45%),radial-gradient(90%_90%_at_0%_100%,rgba(251,191,36,0.22)_0%,rgba(15,23,42,0)_50%),linear-gradient(135deg,#020617_0%,#0f172a_45%,#1e293b_100%)]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.14] [background-image:radial-gradient(rgba(255,255,255,0.55)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_right,black,transparent_70%)]"
        aria-hidden="true"
      />
      <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-orange-500/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 right-10 h-80 w-80 rounded-full bg-amber-500/20 blur-3xl" />

      <div className="relative z-[1] mx-auto grid w-full max-w-7xl content-center gap-10 px-4 py-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_350px] lg:items-center lg:gap-10 lg:py-16 xl:grid-cols-[minmax(0,1fr)_370px]">
        <div className="max-w-2xl text-white">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] shadow-lg shadow-orange-500/25">
            <span className="h-1.5 w-1.5 rounded-full bg-current opacity-75" />
            Shopping made simple in Uganda
          </span>
          <h1 className="mt-4 text-balance text-3xl font-black leading-[1.08] tracking-tight text-white drop-shadow-sm sm:text-4xl lg:text-[2.6rem] xl:text-[3rem]">
            Everyday essentials &amp; the latest tech, delivered to your door.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-200/90 sm:text-base">
            Smartphones, laptops, fashion, home &amp; kitchen. Pay with MTN Mobile
            Money, Airtel Money, card, or cash on delivery.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/shop"
              className="group/cta inline-flex items-center gap-2 rounded-2xl bg-orange-500 px-6 py-3 text-sm font-black tracking-wide text-white shadow-xl shadow-orange-500/30 transition-all duration-200 hover:-translate-y-0.5 hover:bg-orange-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 active:translate-y-0 sm:px-7 sm:text-base"
            >
              Shop now
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-4 w-4 transition-transform duration-200 group-hover/cta:translate-x-1"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z"
                  clipRule="evenodd"
                />
              </svg>
            </Link>
            <Link
              href="/deals"
              className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/[0.06] px-5 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:border-white/40 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
            >
              See today&apos;s deals
            </Link>
          </div>
        </div>

        <div className="hidden lg:block">
          {newArrivals.length > 0 ? (
            <NewArrivalsPanel products={newArrivals} />
          ) : (
            <CategoriesPanel categories={categories} />
          )}
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Main carousel
// ---------------------------------------------------------------------------

export default function HeroCarousel({
  banners,
  newArrivals,
  categories,
  serverTime,
  autoplayMs = 6000,
}: {
  banners: HeroBanner[];
  newArrivals: ProductCardData[];
  categories: CategoryNode[];
  serverTime: string;
  autoplayMs?: number;
}) {
  // Clock sync with server time so countdowns and visibility logic agree.
  const skew = useRef(0);
  const [nowMs, setNowMs] = useState(() => new Date(serverTime).getTime());

  useEffect(() => {
    skew.current = new Date(serverTime).getTime() - Date.now();
    const id = window.setInterval(
      () => setNowMs(Date.now() + skew.current),
      1000,
    );
    return () => window.clearInterval(id);
  }, [serverTime]);

  // Only show banners whose end date hasn't passed.
  const visible = useMemo(
    () => banners.filter((b) => new Date(b.endsAt).getTime() > nowMs),
    [banners, nowMs],
  );

  const count = visible.length;
  const [active, setActive] = useState(0);
  const index = count > 0 ? Math.min(active, count - 1) : 0;
  const current = count > 0 ? visible[index] : null;

  // Pause autoplay when the user hovers, focuses inside, or is touching.
  const [paused, setPaused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);

  const goTo = useCallback(
    (target: number) => {
      if (count === 0) return;
      setActive(((target % count) + count) % count);
    },
    [count],
  );

  // Autoplay
  useEffect(() => {
    if (count <= 1 || paused) return;
    const id = window.setTimeout(
      () => setActive((i) => (Math.min(i, count - 1) + 1) % count),
      autoplayMs,
    );
    return () => window.clearTimeout(id);
  }, [count, active, paused, autoplayMs]);

  // Impression tracking — debounced by one day per banner per device.
  useEffect(() => {
    if (!current) return;
    const day = new Date().toISOString().slice(0, 10);
    const key = `shk_imp_${current.id}_${day}`;
    try {
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(key, "1");
    } catch {
      // Private mode — still track.
    }
    apiFetch(`/api/hero/${current.id}/impression`, {
      method: "POST",
      keepalive: true,
    }).catch(() => undefined);
  }, [current]);

  function trackClick(id: string) {
    apiFetch(`/api/hero/${id}/click`, { method: "POST", keepalive: true }).catch(
      () => undefined,
    );
  }

  if (count === 0) {
    return (
      <>
        <FallbackHero newArrivals={newArrivals} categories={categories} />
        <TrustStrip />
      </>
    );
  }

  const currentTokens = theme(current?.theme ?? "orange");

  return (
    <>
      {/* Inject keyframe for the progress bar via a style tag */}
      <style>{`
        @keyframes hero-progress {
          from { transform: scaleX(0); }
          to   { transform: scaleX(1); }
        }
      `}</style>

      <section
        ref={containerRef}
        className="full-bleed group relative overflow-hidden rounded-2xl bg-slate-950 shadow-[0_18px_40px_-24px_rgba(15,23,42,0.5)] sm:rounded-3xl"
        aria-roledescription="carousel"
        aria-label="ShopKart promotions"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={(e) => {
          if (!containerRef.current?.contains(e.relatedTarget as Node | null)) {
            setPaused(false);
          }
        }}
        onTouchStart={(e) => {
          setPaused(true);
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          setPaused(false);
          const start = touchStartX.current;
          touchStartX.current = null;
          if (start === null) return;
          const delta = (e.changedTouches[0]?.clientX ?? start) - start;
          if (Math.abs(delta) > 50) goTo(index + (delta < 0 ? 1 : -1));
        }}
        onTouchCancel={() => {
          setPaused(false);
          touchStartX.current = null;
        }}
      >
        {/* Slides strip */}
        <div
          className="flex transition-transform duration-700 ease-[cubic-bezier(0.4,0,0.2,1)]"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {visible.map((banner, i) => (
            <Slide
              key={banner.id}
              banner={banner}
              index={i}
              total={count}
              isCurrent={i === index}
              newArrivals={newArrivals}
              categories={categories}
              nowMs={nowMs}
              onCtaClick={trackClick}
            />
          ))}
        </div>

        {/* Progress bar */}
        {count > 1 && (
          <ProgressBar
            key={`${index}-${active}`}
            paused={paused}
            durationMs={autoplayMs}
            tokens={currentTokens}
          />
        )}

        {/* Bottom control bar: prev / dots / next */}
        {count > 1 && (
          <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-white/10 bg-slate-950/45 p-1.5 shadow-lg backdrop-blur-md">
            <ArrowButton
              direction="prev"
              label="Previous slide"
              onClick={() => goTo(index - 1)}
            />
            <div className="flex items-center gap-0.5 px-1">
              {visible.map((banner, i) => (
                <button
                  key={banner.id}
                  type="button"
                  aria-label={`Go to slide ${i + 1}: ${banner.title}`}
                  aria-current={i === index ? "true" : undefined}
                  onClick={() => goTo(i)}
                  className="group/dot flex h-8 items-center justify-center px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  <span
                    className={
                      i === index
                        ? `h-1.5 w-6 rounded-full transition-all duration-300 ${currentTokens.dot}`
                        : "h-1.5 w-1.5 rounded-full bg-white/40 transition-all duration-200 group-hover/dot:bg-white/80"
                    }
                  />
                </button>
              ))}
            </div>
            <ArrowButton
              direction="next"
              label="Next slide"
              onClick={() => goTo(index + 1)}
            />
          </div>
        )}

        {/* Slide counter — top right */}
        {count > 1 && (
          <div className="absolute right-4 top-4 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/40 px-2.5 py-1 text-[11px] font-bold tabular-nums text-white/85 backdrop-blur-md sm:right-6 sm:top-5">
            <span className={`h-1.5 w-1.5 rounded-full ${currentTokens.dot}`} />
            {String(index + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
          </div>
        )}

        {/* Screen-reader live region */}
        <p className="sr-only" aria-live="polite">
          Slide {index + 1} of {count}: {current?.title ?? ""}
        </p>
      </section>
      <TrustStrip />
    </>
  );
}
