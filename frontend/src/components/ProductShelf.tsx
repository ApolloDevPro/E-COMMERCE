"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import ProductCard from "@/components/ProductCard";
import type { ProductCardData } from "@/lib/types";

export default function ProductShelf({
  title,
  subtitle,
  products,
  href,
}: {
  title: string;
  subtitle?: string;
  products: ProductCardData[];
  href: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const syncArrows = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanPrev(el.scrollLeft > 2);
    setCanNext(maxScroll > 2 && el.scrollLeft < maxScroll - 2);
  }, []);

  useEffect(() => {
    syncArrows();
    const el = trackRef.current;
    if (!el) return;

    const onScroll = () => syncArrows();
    el.addEventListener("scroll", onScroll, { passive: true });

    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncArrows) : null;
    observer?.observe(el);

    return () => {
      el.removeEventListener("scroll", onScroll);
      observer?.disconnect();
    };
  }, [syncArrows, products.length]);

  const scrollByPage = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(el.clientWidth * 0.96, 220);
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  if (products.length === 0) return null;

  return (
    <section className="full-bleed mt-8" aria-label={title}>
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 sm:text-xl">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {(canPrev || canNext) && (
            <div className="hidden items-center gap-1.5 sm:flex lg:hidden">
              <button
                type="button"
                aria-label={`Scroll ${title} left`}
                disabled={!canPrev}
                onClick={() => scrollByPage(-1)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-4 w-4" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m15 18-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                aria-label={`Scroll ${title} right`}
                disabled={!canNext}
                onClick={() => scrollByPage(1)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-4 w-4" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
                </svg>
              </button>
            </div>
          )}
          <Link
            href={href}
            className="whitespace-nowrap text-sm font-semibold text-orange-600 transition hover:text-orange-700"
          >
            View all &rarr;
          </Link>
        </div>
      </div>

      <div className="relative" role="region" aria-roledescription="carousel" aria-label={`${title} products`}>
        {/* Desktop left navigation arrow */}
        <button
          type="button"
          aria-label={`Previous ${title}`}
          disabled={!canPrev}
          onClick={() => scrollByPage(-1)}
          className={`absolute -left-3.5 top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-800 shadow-md backdrop-blur-sm transition lg:flex ${
            canPrev ? "hover:scale-105 hover:border-slate-300 hover:bg-white" : "pointer-events-none opacity-0"
          }`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-4 w-4" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="m15 18-6-6 6-6" />
          </svg>
        </button>

        {/* Horizontal scroll-snap track: 2.15 mobile, 3.15 sm, 4.15 md, 6 desktop */}
        <div
          ref={trackRef}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              e.preventDefault();
              scrollByPage(1);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              scrollByPage(-1);
            }
          }}
          className="product-shelf-track"
        >
          {products.map((product) => (
            <div key={product.id} className="product-shelf-item flex">
              <div className="flex w-full [&>*]:w-full">
                <ProductCard product={product} />
              </div>
            </div>
          ))}
        </div>

        {/* Desktop right navigation arrow */}
        <button
          type="button"
          aria-label={`Next ${title}`}
          disabled={!canNext}
          onClick={() => scrollByPage(1)}
          className={`absolute -right-3.5 top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-800 shadow-md backdrop-blur-sm transition lg:flex ${
            canNext ? "hover:scale-105 hover:border-slate-300 hover:bg-white" : "pointer-events-none opacity-0"
          }`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-4 w-4" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
          </svg>
        </button>
      </div>
    </section>
  );
}
