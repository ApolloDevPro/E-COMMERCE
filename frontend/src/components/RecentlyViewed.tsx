"use client";

import { useEffect, useState } from "react";
import ProductCard from "@/components/ProductCard";
import type { ProductCardData } from "@/lib/types";

const STORAGE_KEY = "shopkart:recently-viewed";

export function rememberViewed(product: ProductCardData) {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const list: ProductCardData[] = raw ? JSON.parse(raw) : [];
    const filtered = Array.isArray(list) ? list.filter((item) => item.id !== product.id) : [];
    filtered.unshift(product);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered.slice(0, 12)));
  } catch {
    // ignore storage errors (private mode, quota)
  }
}

export default function RecentlyViewed() {
  const [items, setItems] = useState<ProductCardData[]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        const list = raw ? JSON.parse(raw) : [];
        if (Array.isArray(list)) setItems(list.slice(0, 8));
      } catch {
        setItems([]);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  if (items.length === 0) return null;

  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold text-slate-900 sm:text-xl">Recently viewed</h2>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {items.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
}
