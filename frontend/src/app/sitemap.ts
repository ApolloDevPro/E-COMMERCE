import type { MetadataRoute } from "next";
import { API_URL } from "@/lib/api";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3001").replace(/\/$/, "");

type ProductPage = {
  items: Array<{ slug: string; updatedAt?: string | null; createdAt?: string }>;
  pagination: { totalPages: number };
};

type Category = { id: string; slug: string; children?: Category[] };

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, { next: { revalidate: 3600 } });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    return (json?.data ?? json) as T;
  } catch {
    return null;
  }
}

function flattenCategories(nodes: Category[]): Category[] {
  const out: Category[] = [];
  for (const node of nodes) {
    out.push(node);
    if (node.children) out.push(...flattenCategories(node.children));
  }
  return out;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/shop`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/deals`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/best-sellers`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/new-arrivals`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/faqs`, changeFrequency: "weekly", priority: 0.5 },
    { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_URL}/contact`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_URL}/pages/privacy-policy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/pages/terms-of-service`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/pages/returns-policy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/pages/about-us`, changeFrequency: "yearly", priority: 0.3 },
  ];

  const categories = await getJson<{ tree: Category[] }>("/api/categories");
  if (categories?.tree) {
    for (const category of flattenCategories(categories.tree)) {
      entries.push({
        url: `${SITE_URL}/category/${category.slug}`,
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }
  }

  const brands = await getJson<Array<{ slug: string }>>("/api/brands");
  for (const brand of brands ?? []) {
    entries.push({ url: `${SITE_URL}/brand/${brand.slug}`, changeFrequency: "weekly", priority: 0.5 });
  }

  const firstPage = await getJson<ProductPage>("/api/products?page=1&pageSize=100");
  if (firstPage) {
    const totalPages = Math.min(firstPage.pagination.totalPages, 50);
    const pages: ProductPage[] = [firstPage];
    for (let page = 2; page <= totalPages; page += 1) {
      const next = await getJson<ProductPage>(`/api/products?page=${page}&pageSize=100`);
      if (next) pages.push(next);
    }
    for (const product of pages.flatMap((p) => p.items)) {
      entries.push({
        url: `${SITE_URL}/products/${product.slug}`,
        lastModified: product.updatedAt ?? product.createdAt ?? undefined,
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }
  }
  return entries;
}
