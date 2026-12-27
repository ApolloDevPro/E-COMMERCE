"use client";

import { useEffect, useState } from "react";
import ProductCard from "@/components/ProductCard";
import type { ProductCardData } from "@/lib/types";

function remaining(target: string): { ended: boolean; text: string } {
  const diff = new Date(target).getTime() - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return { ended: true, text: "Sale ended" };
  const seconds = Math.floor(diff / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    ended: false,
    text: `${days > 0 ? `${days}d ` : ""}${pad(hours)}:${pad(minutes)}:${pad(secs)}`,
  };
}

export default function FlashSaleSection({
  title,
  endsAt,
  products,
}: {
  title: string;
  endsAt: string;
  products: ProductCardData[];
}) {
  const [countdown, setCountdown] = useState(() => remaining(endsAt));

  useEffect(() => {
    const timer = setInterval(() => setCountdown(remaining(endsAt)), 1000);
    return () => clearInterval(timer);
  }, [endsAt]);

  if (products.length === 0 || countdown.ended) return null;

  return (
    <section className="mt-8 rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-50 to-red-50 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-orange-700 sm:text-xl">⚡ {title || "Flash sale"}</h2>
          <p className="text-xs text-orange-600/80">Limited-time prices while stock lasts</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ends in</span>
          <span className="font-mono text-sm font-bold text-red-600" suppressHydrationWarning>
            {countdown.text}
          </span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {products.slice(0, 8).map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
}
