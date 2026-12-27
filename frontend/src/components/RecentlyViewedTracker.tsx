"use client";

import { useEffect } from "react";
import { rememberViewed } from "@/components/RecentlyViewed";
import type { ProductCardData } from "@/lib/types";

export default function RecentlyViewedTracker({ product }: { product: ProductCardData }) {
  useEffect(() => {
    rememberViewed(product);
  }, [product]);
  return null;
}
