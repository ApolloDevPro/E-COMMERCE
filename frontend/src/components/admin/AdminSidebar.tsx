"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export type AdminNavItem = {
  href: string;
  label: string;
  icon:
    | "overview"
    | "orders"
    | "payments"
    | "returns"
    | "refunds"
    | "shipments"
    | "delivery"
    | "support"
    | "inventory"
    | "reports"
    | "content"
    | "settings"
    | "products"
    | "categories"
    | "brands"
    | "coupons"
    | "reviews"
    | "banners"
    | "users"
    | "audit"
    | "sellers";
};

const NAV_GROUPS: Array<{ label: string; hrefs: string[] }> = [
  { label: "Overview", hrefs: ["/admin"] },
  {
    label: "Commerce",
    hrefs: [
      "/admin/orders",
      "/admin/payments",
      "/admin/returns",
      "/admin/refunds",
      "/admin/shipments",
      "/admin/delivery",
      "/admin/support",
    ],
  },
  {
    label: "Catalogue",
    hrefs: [
      "/admin/inventory",
      "/admin/products",
      "/admin/categories",
      "/admin/brands",
      "/admin/coupons",
      "/admin/reviews",
    ],
  },
  { label: "Marketplace", hrefs: ["/admin/sellers"] },
  { label: "Insights", hrefs: ["/admin/reports"] },
  { label: "Content", hrefs: ["/admin/banners", "/admin/content"] },
  {
    label: "Administration",
    hrefs: ["/admin/users", "/admin/roles", "/admin/audit-logs", "/admin/settings"],
  },
];

function NavIcon({ name }: { name: AdminNavItem["icon"] }) {
  switch (name) {
    case "overview":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "products":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="m21 8-9-5-9 5v8l9 5 9-5V8Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m3 8 9 5 9-5M12 13v8" />
        </svg>
      );
    case "categories":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
        </svg>
      );
    case "brands":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M20.59 13.41 11 3H4v7l9.59 9.59a2 2 0 0 0 2.82 0l4.18-4.18a2 2 0 0 0 0-2.82Z" />
          <circle cx="8" cy="8" r="1.2" fill="currentColor" />
        </svg>
      );
    case "coupons":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 9a2 2 0 0 0 0 6v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3a2 2 0 0 0 0-6V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v3Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 9h.01M15 15h.01M15 9l-6 6" />
        </svg>
      );
    case "reviews":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9L12 3Z" />
        </svg>
      );
    case "audit":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5h6M9 3h6a1 1 0 0 1 1 1v2H8V4a1 1 0 0 1 1-1Z" />
          <rect x="4" y="5" width="16" height="16" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 11h8M8 15h5" />
        </svg>
      );
    case "banners":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m3 15 5-5 4 4 3-3 6 6" />
        </svg>
      );
    case "sellers":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 9.5 5.5 4h13L20 9.5M4 9.5a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0M5 12v8h14v-8M9.5 20v-5h5v5" />
        </svg>
      );
    case "users":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <circle cx="9" cy="8" r="3.5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.5 20a6.5 6.5 0 0 1 13 0" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 11a3 3 0 1 0 0-6M21.5 20a5.5 5.5 0 0 0-4.5-5.4" />
        </svg>
      );
    case "orders":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <rect x="5" y="4" width="14" height="17" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 4V3h6v1M8.5 10h7M8.5 14h7M8.5 18h4" />
        </svg>
      );
    case "payments":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
          <path strokeLinecap="round" d="M2.5 10h19M6.5 15h3" />
        </svg>
      );
    case "returns":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 9h11a5 5 0 0 1 0 10h-5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m8 5-4 4 4 4" />
        </svg>
      );
    case "refunds":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M14.5 9.5c-.5-.9-1.4-1.5-2.5-1.5-1.7 0-3 1.3-3 3s1.3 3 3 3c1.1 0 2-.6 2.5-1.5M12 6.5v11" />
        </svg>
      );
    case "shipments":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.5 6h11v10h-11zM13.5 9.5H18l3.5 3.5v3h-8" />
          <circle cx="6.5" cy="17.5" r="1.8" />
          <circle cx="17" cy="17.5" r="1.8" />
        </svg>
      );
    case "delivery":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z" />
          <circle cx="12" cy="10" r="2.5" />
        </svg>
      );
    case "support":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 5.5h16v11H9l-5 4v-15Z" />
          <path strokeLinecap="round" d="M8 9.5h8M8 13h5" />
        </svg>
      );
    case "inventory":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 8.5 12 4l9 4.5V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 8.5h18M8 12.5h8M8 16.5h5" />
        </svg>
      );
    case "reports":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 20V4M4 20h16M8 17v-6M12.5 17V7M17 17v-4" />
        </svg>
      );
    case "content":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 3h8l4 4v14H6V3Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M14 3v4h4M9 12h6M9 16h6" />
        </svg>
      );
    case "settings":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 shrink-0" aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
        </svg>
      );
  }
}

export default function AdminSidebar({ items }: { items: AdminNavItem[] }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const mobileNavRef = useRef<HTMLElement>(null);

  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  useEffect(() => {
    const nav = mobileNavRef.current;
    const active = nav?.querySelector<HTMLElement>('[data-active="true"]');
    if (!nav || !active) return;
    const target =
      active.offsetLeft - nav.offsetLeft - nav.clientWidth / 2 + active.clientWidth / 2;
    nav.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
  }, [pathname]);

  const grouped = NAV_GROUPS.map((group) => ({
    label: group.label,
    items: group.hrefs
      .map((href) => items.find((item) => item.href === href))
      .filter((item): item is AdminNavItem => Boolean(item)),
  })).filter((group) => group.items.length > 0);

  const groupedHrefs = new Set(grouped.flatMap((group) => group.items.map((item) => item.href)));
  const ungrouped = items.filter((item) => !groupedHrefs.has(item.href));
  if (ungrouped.length > 0) {
    grouped.push({ label: "More", items: ungrouped });
  }

  return (
    <aside className={`shrink-0 lg:h-full ${collapsed ? "lg:w-16" : "lg:w-64"}`}>
      {/* Mobile horizontal tab bar */}
      <nav
        ref={mobileNavRef}
        aria-label="Admin navigation"
        className="admin-tabs flex shrink-0 gap-1.5 overflow-x-auto border-t border-white/15 bg-gradient-to-r from-[#0d9488] via-[#0f766e] to-[#115e59] px-3 py-2.5 sm:px-4 lg:hidden"
      >
        {items.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              data-active={active ? "true" : undefined}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-white text-teal-900 shadow-sm"
                  : "border border-white/20 bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              <NavIcon name={item.icon} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Desktop sidebar */}
      <div
        className={`relative hidden h-full min-h-0 flex-col overflow-y-auto bg-gradient-to-b from-[#0d9488] via-[#0f766e] to-[#115e59] py-4 text-teal-50 lg:flex ${
          collapsed ? "px-2" : "px-3"
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-orange-400/25 via-orange-400/10 to-transparent"
        />
        <div className={`relative flex pb-3 ${collapsed ? "justify-center" : "justify-end"}`}>
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4" aria-hidden="true">
              {collapsed ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="m9 6 6 6-6 6" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="m15 6-6 6 6 6" />
              )}
            </svg>
          </button>
        </div>
        <nav aria-label="Admin sidebar" className="relative flex-1 space-y-5">
          {grouped.map((group) => (
            <div key={group.label}>
              {collapsed ? (
                <div aria-hidden="true" className="mx-auto mb-2 h-px w-6 bg-white/10 first:hidden" />
              ) : (
                <p className="px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-teal-100/80">
                  {group.label}
                </p>
              )}
              <div className={`${collapsed ? "" : "mt-2"} space-y-0.5`}>
                {group.items.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={collapsed ? item.label : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={`relative flex items-center gap-3 rounded-lg py-2 text-sm font-medium transition ${
                        collapsed ? "justify-center px-0" : "px-3"
                      } ${
                        active
                          ? "bg-white/25 text-white shadow-sm shadow-black/20"
                          : "text-teal-50/90 hover:bg-white/15 hover:text-white"
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-orange-400"
                        />
                      )}
                      <span className={active ? "text-amber-300" : "text-teal-100/80"}>
                        <NavIcon name={item.icon} />
                      </span>
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>
    </aside>
  );
}
