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
  const rowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const syncArrows = useCallback(() => {
    const rows = rowRefs.current.filter((el): el is HTMLDivElement => el !== null);
    if (rows.length === 0) return;
    setCanPrev(rows.some((el) => el.scrollLeft > 2));
    setCanNext(rows.some((el) => el.scrollWidth - el.clientWidth - el.scrollLeft > 2));
  }, []);

  useEffect(() => {
    syncArrows();
    const rows = rowRefs.current.filter((el): el is HTMLDivElement => el !== null);
    if (rows.length === 0) return;

    const onScroll = () => syncArrows();
    rows.forEach((el) => el.addEventListener("scroll", onScroll, { passive: true }));

    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncArrows) : null;
    rows.forEach((el) => observer?.observe(el));

    return () => {
      rows.forEach((el) => el.removeEventListener("scroll", onScroll));
      observer?.disconnect();
    };
  }, [syncArrows, products.length]);

  const scrollByPage = (direction: -1 | 1) => {
    rowRefs.current.forEach((el) => {
      if (!el) return;
      const step = Math.max(el.clientWidth * 0.96, 220);
      el.scrollBy({ left: direction * step, behavior: "smooth" });
    });
  };

  if (products.length === 0) return null;

  const rows = [
    products.filter((_, index) => index % 2 === 0),
    products.filter((_, index) => index % 2 === 1),
  ].filter((row) => row.length > 0);

  return (
    <section className="full-bleed product-shelf-section mt-8" aria-label={title}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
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

        {/* Two horizontally scrolling rows: 2 cols mobile, 3 sm, 4 md, 5 lg, 6 xl+ */}
        <div className="product-shelf-rows">
          {rows.map((row, rowIndex) => (
            <div
              key={rowIndex}
              ref={(el) => {
                rowRefs.current[rowIndex] = el;
              }}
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
              {row.map((product) => (
                <div key={product.id} className="product-shelf-item flex">
                  <div className="flex w-full [&>*]:w-full">
                    <ProductCard product={product} />
                  </div>
                </div>
              ))}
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
