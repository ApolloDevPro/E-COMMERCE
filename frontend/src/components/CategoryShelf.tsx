"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CategoryNode } from "@/lib/types";

function flattenCategories(nodes: CategoryNode[]): Array<CategoryNode & { displayCount: number }> {
  const out: Array<CategoryNode & { displayCount: number }> = [];
  for (const node of nodes) {
    const childSum = node.children.reduce((sum, ch) => sum + ch.productCount, 0);
    out.push({
      ...node,
      displayCount: node.productCount + childSum,
    });
    for (const child of node.children) {
      out.push({
        ...child,
        displayCount: child.productCount,
      });
    }
  }
  return out;
}

export default function CategoryShelf({
  categories,
}: {
  categories: CategoryNode[];
}) {
  const items = flattenCategories(categories);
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
  }, [syncArrows, items.length]);

  const scrollByPage = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(el.clientWidth * 0.96, 220);
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  if (items.length === 0) return null;

  return (
    <section className="full-bleed mt-8" aria-label="Shop by category">
      <div className="mb-3 flex items-end justify-between gap-4">
        <h2 className="text-lg font-bold text-slate-900 sm:text-xl">Shop by category</h2>
        <div className="flex shrink-0 items-center gap-3">
          {(canPrev || canNext) && (
            <div className="hidden items-center gap-1.5 sm:flex lg:hidden">
              <button
                type="button"
                aria-label="Scroll categories left"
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
                aria-label="Scroll categories right"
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
            href="/shop"
            className="whitespace-nowrap text-sm font-semibold text-orange-600 transition hover:text-orange-700"
          >
            All products &rarr;
          </Link>
        </div>
      </div>

      <div className="relative" role="region" aria-roledescription="carousel" aria-label="Categories">
        {/* Desktop left arrow */}
        <button
          type="button"
          aria-label="Previous categories"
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
          {items.map((category) => (
            <div key={category.id} className="product-shelf-item flex">
              <Link
                href={`/category/${category.slug}`}
                className="card group flex w-full flex-col overflow-hidden transition-shadow hover:shadow-md"
              >
                <div className="aspect-[4/3] bg-slate-100">
                  {category.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={category.imageUrl}
                      alt={category.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  )}
                </div>
                <div className="p-3">
                  <p className="line-clamp-1 text-sm font-semibold text-slate-900 group-hover:text-orange-600">
                    {category.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {category.displayCount} product{category.displayCount === 1 ? "" : "s"}
                  </p>
                </div>
              </Link>
            </div>
          ))}
        </div>

        {/* Desktop right arrow */}
        <button
          type="button"
          aria-label="Next categories"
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
