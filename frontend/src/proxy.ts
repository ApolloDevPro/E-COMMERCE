import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const API_URL = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/maintenance") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/uploads") ||
    /\.[a-zA-Z0-9]+$/.test(pathname)
  ) {
    return NextResponse.next();
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(`${API_URL}/api/settings/public`, {
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return NextResponse.next();
    const json = await res.json().catch(() => null);
    const settings = json?.data ?? json;
    if (settings?.operatingStatus === "MAINTENANCE") {
      const url = request.nextUrl.clone();
      url.pathname = "/maintenance";
      url.search = "";
      return NextResponse.rewrite(url);
    }
  } catch {
    // Never block the storefront if the settings check fails.
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next|api|uploads|favicon.ico|robots.txt|sitemap.xml).*)"],
};
