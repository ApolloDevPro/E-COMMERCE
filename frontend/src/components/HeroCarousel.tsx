"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
};

const THEMES: Record<string, ThemeTokens> = {
  orange: {
    ctaBtn:
      "bg-orange-500 text-white shadow-orange-500/40 hover:bg-orange-400 active:bg-orange-600",
    badge: "bg-orange-500/90 text-white",
    accentText: "text-orange-300",
    dot: "bg-orange-500",
    progressBar: "bg-orange-500",
    discountBubble: "bg-orange-500 text-white",
    countdownCell: "bg-orange-500/80 text-white",
  },
  slate: {
    ctaBtn:
      "bg-white text-slate-900 shadow-white/20 hover:bg-slate-100 active:bg-slate-200",
    badge: "bg-slate-700/90 text-white",
    accentText: "text-slate-200",
    dot: "bg-white",
    progressBar: "bg-white",
    discountBubble: "bg-white text-slate-900",
    countdownCell: "bg-slate-700/80 text-white",
  },
  emerald: {
    ctaBtn:
      "bg-emerald-500 text-white shadow-emerald-500/40 hover:bg-emerald-400 active:bg-emerald-600",
    badge: "bg-emerald-500/90 text-white",
    accentText: "text-emerald-300",
    dot: "bg-emerald-500",
    progressBar: "bg-emerald-400",
    discountBubble: "bg-emerald-500 text-white",
    countdownCell: "bg-emerald-500/80 text-white",
  },
  rose: {
    ctaBtn:
      "bg-rose-500 text-white shadow-rose-500/40 hover:bg-rose-400 active:bg-rose-600",
    badge: "bg-rose-500/90 text-white",
    accentText: "text-rose-300",
    dot: "bg-rose-500",
    progressBar: "bg-rose-400",
    discountBubble: "bg-rose-500 text-white",
    countdownCell: "bg-rose-500/80 text-white",
  },
  violet: {
    ctaBtn:
      "bg-violet-500 text-white shadow-violet-500/40 hover:bg-violet-400 active:bg-violet-600",
    badge: "bg-violet-500/90 text-white",
    accentText: "text-violet-300",
    dot: "bg-violet-500",
    progressBar: "bg-violet-400",
    discountBubble: "bg-violet-500 text-white",
    countdownCell: "bg-violet-500/80 text-white",
  },
  amber: {
    ctaBtn:
      "bg-amber-400 text-slate-900 shadow-amber-400/40 hover:bg-amber-300 active:bg-amber-500",
    badge: "bg-amber-400 text-slate-900",
    accentText: "text-amber-300",
    dot: "bg-amber-400",
    progressBar: "bg-amber-400",
    discountBubble: "bg-amber-400 text-slate-900",
    countdownCell: "bg-amber-400/90 text-slate-900",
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
    ["d", days],
    ["h", hours],
    ["m", minutes],
    ["s", seconds],
  ];
  return (
    <div className="mt-2.5">
      <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-white/60">
        Flash sale ends in
      </p>
      <div className="flex items-center gap-1" aria-live="off" aria-atomic="true">
        {units.map(([label, value], i) => (
          <div key={label} className="flex items-center gap-1">
            <div
              className={`flex min-w-[40px] flex-col items-center rounded-lg px-2 py-1 backdrop-blur-sm ${tokens.countdownCell}`}
            >
              <span className="text-sm font-black tabular-nums leading-none">
                {String(value).padStart(2, "0")}
              </span>
              <span className="mt-0.5 text-[8px] font-bold uppercase tracking-widest opacity-80">
                {label}
              </span>
            </div>
            {i < 3 && (
              <span className="pb-1 text-sm font-black leading-none text-white/60">:</span>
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
      className="w-full overflow-hidden rounded-2xl border border-white/10 bg-black/40 backdrop-blur-md"
      aria-label="New this week"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5">
        <p className="text-[11px] font-bold uppercase tracking-widest text-white/70">
          New this week
        </p>
        <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-emerald-950">
          Just in
        </span>
      </div>
      <div className="grid grid-cols-2 gap-px bg-white/5">
        {display.map((product) => (
          <Link
            key={product.id}
            href={`/products/${product.slug}`}
            className="group flex items-center gap-2 bg-black/20 p-2 transition hover:bg-white/10"
          >
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-slate-200">
              {product.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={product.image.url}
                  alt={product.image.alt ?? product.name}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
                />
              ) : (
                <div className="h-full w-full bg-slate-700" />
              )}
            </div>
            <div className="min-w-0">
              <p className="line-clamp-1 text-[11px] font-semibold leading-snug text-white/90 group-hover:text-white">
                {product.name}
              </p>
              <p className="text-[11px] font-black text-orange-400">
                {formatMoney(product.currentPrice, product.currency)}
              </p>
            </div>
          </Link>
        ))}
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
      className="w-full overflow-hidden rounded-2xl border border-white/10 bg-black/40 backdrop-blur-md"
      aria-label="Featured categories"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5">
        <p className="text-[11px] font-bold uppercase tracking-widest text-white/70">
          Seasonal collections
        </p>
      </div>
      <div className="grid grid-cols-2 gap-px bg-white/5">
        {display.map((cat) => (
          <Link
            key={cat.id}
            href={`/category/${cat.slug}`}
            className="group relative overflow-hidden bg-black/20"
          >
            <div className="aspect-[16/7]">
              {cat.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={cat.imageUrl}
                  alt={cat.name}
                  loading="lazy"
                  className="h-full w-full object-cover opacity-70 transition duration-300 group-hover:scale-105 group-hover:opacity-90"
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-slate-700 to-slate-900" />
              )}
            </div>
            <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/80 via-black/20 to-transparent p-2.5">
              <p className="text-xs font-bold text-white leading-tight">{cat.name}</p>
              <p className="text-[10px] text-white/60">
                {cat.productCount} item{cat.productCount === 1 ? "" : "s"}
              </p>
            </div>
          </Link>
        ))}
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
      className="hidden w-full overflow-hidden rounded-2xl border border-white/10 bg-black/40 backdrop-blur-md sm:block"
      aria-label="Offer highlight"
    >
      <div className="flex flex-col items-center gap-2.5 p-4 text-center">
        {discountPercent ? (
          <div
            className={`flex h-20 w-20 flex-col items-center justify-center rounded-full text-center shadow-lg ${tokens.discountBubble}`}
          >
            <span className="text-2xl font-black leading-none">{discountPercent}%</span>
            <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wide opacity-90">
              OFF
            </span>
          </div>
        ) : null}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-white/60">
            Current promotion
          </p>
          {offerText && (
            <p className="mt-1 line-clamp-2 text-sm font-extrabold leading-snug text-white">
              {offerText}
            </p>
          )}
          <p className="mt-1 text-[11px] text-white/50">
            Valid {fmt(endsAt, true)}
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
      className="relative min-h-[220px] w-full shrink-0 overflow-hidden sm:min-h-[245px] lg:min-h-[270px]"
      aria-roledescription="slide"
      aria-label={`Slide ${index + 1} of ${total}: ${banner.title}`}
      aria-hidden={!isCurrent}
    >
      {/* Background image */}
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
          className="absolute inset-0 h-full w-full object-cover"
        />
      </picture>

      {/* Gradient overlay — stronger on left for text legibility */}
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/15" />
      {/* Bottom fade for navigation controls */}
      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/50 to-transparent" />

      {/* Content grid */}
      <div className="relative grid h-full gap-4 px-12 pb-10 pt-5 sm:px-14 sm:pb-10 sm:pt-6 lg:grid-cols-[1fr_340px] lg:items-center lg:gap-8 lg:px-16 lg:pb-8 lg:pt-6">
        {/* Left: text */}
        <div className="max-w-xl text-white">
          {/* Eyebrow + discount badge row */}
          <div className="flex flex-wrap items-center gap-2">
            {banner.eyebrow && (
              <span className={`badge text-[11px] font-bold ${t.badge}`}>
                {banner.eyebrow}
              </span>
            )}
            {banner.discountPercent != null && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ring-1 ring-white/20 ${t.discountBubble}`}
              >
                {banner.discountPercent}% OFF
              </span>
            )}
          </div>

          {/* Headline */}
          <h1 className="mt-2 line-clamp-2 text-xl font-black leading-tight tracking-tight sm:text-2xl lg:text-3xl">
            {banner.title}
          </h1>

          {/* Subtitle */}
          {banner.subtitle && (
            <p className="mt-1.5 line-clamp-2 max-w-md text-xs leading-relaxed text-white/80 sm:text-sm">
              {banner.subtitle}
            </p>
          )}

          {/* Offer text */}
          {banner.offerText && (
            <p className={`mt-1.5 text-xs font-bold sm:text-sm ${t.accentText}`}>
              {banner.offerText}
            </p>
          )}

          {/* Valid dates */}
          <p className="mt-1 text-[10px] font-medium text-white/50">
            {fmt(banner.startsAt)} &ndash; {fmt(banner.endsAt, true)}
          </p>

          {/* Countdown */}
          {showCountdown && (
            <CountdownTimer endsAt={banner.endsAt} nowMs={nowMs} tokens={t} />
          )}

          {/* CTA */}
          <div className="mt-3">
            <a
              href={banner.ctaUrl}
              onClick={() => onCtaClick(banner.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-black shadow-lg transition-all duration-200 sm:text-sm ${t.ctaBtn}`}
            >
              {banner.ctaLabel}
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z"
                  clipRule="evenodd"
                />
              </svg>
            </a>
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
    <div className="absolute bottom-0 left-0 right-0 z-20 h-0.5 bg-white/15">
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
      className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-lg ring-1 ring-white/50 backdrop-blur-sm transition-all duration-150 hover:scale-110 hover:bg-white active:scale-95"
    >
      {direction === "prev" ? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className="h-5 w-5"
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
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
        </svg>
      )}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Fallback hero — shown when no active banners exist
// ---------------------------------------------------------------------------

function FallbackHero() {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 shadow-sm">
      {/* Decorative blobs */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-orange-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 -bottom-24 h-72 w-72 rounded-full bg-amber-500/15 blur-3xl" />

      <div className="relative px-6 py-7 sm:px-10 sm:py-8 lg:px-12 lg:py-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <span className="badge bg-orange-500/20 text-orange-300 ring-1 ring-orange-500/30">
              Shopping made simple in Uganda
            </span>
            <h1 className="mt-2.5 text-2xl font-black leading-tight text-white sm:text-3xl">
              Everyday essentials &amp; the latest tech, delivered to your door.
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-300">
              Smartphones, laptops, fashion, home &amp; kitchen. Pay with MTN Mobile
              Money, Airtel Money, card, or cash on delivery.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2.5">
            <Link
              href="/shop"
              className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-black text-white shadow-lg shadow-orange-500/30 transition hover:bg-orange-400"
            >
              Shop now
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                <path
                  fillRule="evenodd"
                  d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z"
                  clipRule="evenodd"
                />
              </svg>
            </Link>
            <Link
              href="/deals"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-white/10"
            >
              See today&apos;s deals
            </Link>
          </div>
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

  if (count === 0) return <FallbackHero />;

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
        className="group relative overflow-hidden rounded-2xl bg-slate-900 shadow-lg"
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

        {/* Prev / Next arrows */}
        {count > 1 && (
          <>
            <div className="absolute left-3 top-1/2 z-10 -translate-y-1/2 sm:left-5">
              <ArrowButton
                direction="prev"
                label="Previous slide"
                onClick={() => goTo(index - 1)}
              />
            </div>
            <div className="absolute right-3 top-1/2 z-10 -translate-y-1/2 sm:right-5">
              <ArrowButton
                direction="next"
                label="Next slide"
                onClick={() => goTo(index + 1)}
              />
            </div>
          </>
        )}

        {/* Dot indicators + slide counter */}
        {count > 1 && (
          <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2">
            {visible.map((banner, i) => (
              <button
                key={banner.id}
                type="button"
                aria-label={`Go to slide ${i + 1}: ${banner.title}`}
                aria-current={i === index ? "true" : undefined}
                onClick={() => goTo(i)}
                className={
                  i === index
                    ? `h-2 rounded-full transition-all duration-300 ${currentTokens.dot} w-6`
                    : "h-2 w-2 rounded-full bg-white/40 transition-all duration-200 hover:bg-white/70"
                }
              />
            ))}
          </div>
        )}

        {/* Slide counter — top right */}
        {count > 1 && (
          <div className="absolute right-4 top-3 z-10 rounded-full bg-black/40 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-white/80 backdrop-blur-sm sm:right-5">
            {index + 1} / {count}
          </div>
        )}

        {/* Screen-reader live region */}
        <p className="sr-only" aria-live="polite">
          Slide {index + 1} of {count}: {current?.title ?? ""}
        </p>
      </section>
    </>
  );
}
