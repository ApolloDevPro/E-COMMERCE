"use client";

import { apiFetch, apiJson } from "@/lib/api";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { AdminNavItem } from "./AdminSidebar";

type OverviewLite = {
  commerce?: {
    toProcessCount: number;
    pendingPaymentsCount: number;
    pendingReturnsCount: number;
    pendingRefundsCount: number;
    openTicketsCount: number;
  };
  inventory?: {
    lowStockCount: number;
    outOfStockCount: number;
  };
};

type NotificationItem = {
  label: string;
  count: number;
  href: string;
};

type AdminEventNotification = {
  id: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
};

type SearchScope = "products" | "orders";

const iconButton =
  "relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/15 text-white backdrop-blur transition hover:border-white/35 hover:bg-white/25";

const fieldClass =
  "rounded-lg border border-white/20 bg-white/15 py-2 text-sm text-white outline-none transition placeholder:text-teal-50/60 focus:border-amber-300 focus:bg-white/20";

const optionClass = "bg-white text-slate-900";

export default function AdminHeader({
  items,
  adminName,
  roles,
  permissions,
}: {
  items: AdminNavItem[];
  adminName: string;
  roles: string[];
  permissions: string[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [overview, setOverview] = useState<OverviewLite | null>(null);
  const [events, setEvents] = useState<AdminEventNotification[]>([]);
  const [markingAll, setMarkingAll] = useState(false);

  const has = (...needed: string[]) => needed.some((p) => permissions.includes(p));
  const canProducts = permissions.includes("catalogue:manage");
  const canOrders = has("orders:view", "orders:manage");
  const canPayments = permissions.includes("payments:manage");
  const canReturns = has("orders:manage", "orders:view", "refunds:manage", "support:manage");
  const canRefunds = permissions.includes("refunds:manage");
  const canSupport = permissions.includes("support:manage");
  const canInventory = permissions.includes("inventory:manage");

  const searchScopes: Array<{ value: SearchScope; label: string }> = [
    ...(canProducts ? [{ value: "products" as const, label: "Products" }] : []),
    ...(canOrders ? [{ value: "orders" as const, label: "Orders" }] : []),
  ];
  const [scope, setScope] = useState<SearchScope>(canProducts ? "products" : "orders");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiJson<OverviewLite>("/api/admin/overview")
      .then((data) => {
        if (!cancelled) setOverview(data);
      })
      .catch(() => {});
    apiJson<AdminEventNotification[] | { items?: AdminEventNotification[] }>("/api/notifications?take=6")
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data) ? data : (data.items ?? []);
        setEvents(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  async function markAllEventsRead() {
    setMarkingAll(true);
    try {
      await apiFetch("/api/notifications/read-all", { method: "POST" });
      const now = new Date().toISOString();
      setEvents((prev) => prev.map((ev) => ({ ...ev, readAt: ev.readAt ?? now })));
    } catch {
      // ignore
    } finally {
      setMarkingAll(false);
    }
  }

  const activeItem =
    items.find((item) =>
      item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href),
    ) ?? items[0];

  const primaryRole = (roles[0] ?? "STAFF").replaceAll("_", " ");
  const initials = adminName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  const notifications: NotificationItem[] = [];
  const commerce = overview?.commerce;
  if (commerce) {
    if (canOrders) {
      notifications.push({
        label: "Orders to fulfil",
        count: commerce.toProcessCount,
        href: "/admin/orders",
      });
    }
    if (canPayments) {
      notifications.push({
        label: "Pending payments",
        count: commerce.pendingPaymentsCount,
        href: "/admin/payments",
      });
    }
    if (canReturns) {
      notifications.push({
        label: "Pending returns",
        count: commerce.pendingReturnsCount,
        href: "/admin/returns",
      });
    }
    if (canRefunds) {
      notifications.push({
        label: "Pending refunds",
        count: commerce.pendingRefundsCount,
        href: "/admin/refunds",
      });
    }
    if (canSupport) {
      notifications.push({
        label: "Open support tickets",
        count: commerce.openTicketsCount,
        href: "/admin/support",
      });
    }
  }
  if (overview?.inventory && (canInventory || canProducts)) {
    notifications.push({
      label: "Low / out of stock variants",
      count: overview.inventory.lowStockCount + overview.inventory.outOfStockCount,
      href: canInventory ? "/admin/inventory" : "/admin/products",
    });
  }
  const notifTotal = notifications.reduce((sum, item) => sum + item.count, 0);
  const unreadEvents = events.filter((e) => !e.readAt).length;

  const dateLabel = new Intl.DateTimeFormat("en-UG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date());

  async function signOut() {
    setBusy(true);
    try {
      const res = await apiFetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        window.alert("Could not sign you out. Please try again before leaving the admin console.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      window.alert("Network error while signing out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = scope === "orders" ? "/admin/orders" : "/admin/products";
    const trimmed = query.trim();
    router.push(trimmed ? `${target}?q=${encodeURIComponent(trimmed)}` : target);
    setSearchOpen(false);
  }

  return (
    <header className="relative shrink-0 border-b border-white/15 bg-gradient-to-r from-[#0f766e] via-[#0b7f86] to-[#0e7490] text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -left-16 -top-24 h-56 w-56 rounded-full bg-orange-400/25 blur-3xl" />
        <div className="absolute -right-10 top-1/2 h-48 w-48 -translate-y-1/2 rounded-full bg-cyan-300/25 blur-3xl" />
      </div>

      <div className="relative flex items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/admin" className="flex shrink-0 items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-lg shadow-black/25 ring-1 ring-white/20">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 8h14l-1.2 11.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8L5 8Z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 8V6.5a3 3 0 0 1 6 0V8" />
              </svg>
            </span>
            <span className="hidden sm:block">
              <span className="block text-sm font-bold leading-tight tracking-tight text-white">
                ShopKart
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-orange-300">
                Admin console
              </span>
            </span>
          </Link>
          <span aria-hidden="true" className="hidden h-8 w-px bg-white/15 sm:block" />
          <div className="min-w-0">
            <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-[10px] font-medium text-teal-100/80 md:flex">
              <Link href="/admin" className="transition hover:text-white">
                Admin
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-teal-50">{activeItem?.label ?? "Overview"}</span>
            </nav>
            <p className="truncate text-sm font-semibold text-white sm:text-base">
              {activeItem?.label ?? "Admin"}
            </p>
            <p className="hidden truncate text-xs text-teal-50/75 sm:block">
              Manage your store operations
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {searchScopes.length > 0 && (
            <>
              <form onSubmit={submitSearch} className="hidden items-center gap-1.5 lg:flex">
                {searchScopes.length > 1 && (
                  <select
                    aria-label="Search in"
                    value={scope}
                    onChange={(event) => setScope(event.target.value as SearchScope)}
                    className={`${fieldClass} px-2 text-xs font-medium`}
                  >
                    {searchScopes.map((option) => (
                      <option key={option.value} value={option.value} className={optionClass}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                )}
                <div className="relative">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-teal-50/75"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="6.5" />
                    <path strokeLinecap="round" d="m16 16 4.5 4.5" />
                  </svg>
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={`Search ${scope}...`}
                    aria-label="Search admin records"
                    className={`${fieldClass} w-44 pl-8 pr-3 2xl:w-56`}
                  />
                </div>
              </form>
              <button
                type="button"
                onClick={() => setSearchOpen((open) => !open)}
                aria-label="Search"
                aria-expanded={searchOpen}
                className={`${iconButton} lg:hidden`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4" aria-hidden="true">
                  <circle cx="11" cy="11" r="6.5" />
                  <path strokeLinecap="round" d="m16 16 4.5 4.5" />
                </svg>
              </button>
            </>
          )}

          <span
            suppressHydrationWarning
            className="hidden items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-2 text-xs font-medium text-teal-50 2xl:inline-flex"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-3.5 w-3.5 text-teal-50/80" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
            </svg>
            {dateLabel}
          </span>

          <Link
            href="/support"
            target="_blank"
            title="Help & support"
            aria-label="Help and support"
            className={`${iconButton} hidden sm:inline-flex`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01" />
            </svg>
          </Link>

          <button
            type="button"
            onClick={signOut}
            disabled={busy}
            title="Sign out and open storefront"
            className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-white transition hover:border-white/30 hover:bg-white/20 disabled:opacity-50 xl:inline-flex"
          >
            {busy ? "Signing out..." : "Storefront"} <span aria-hidden="true">&nearr;</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((open) => !open)}
              aria-label={notifTotal > 0 ? `Notifications (${notifTotal} pending)` : "Notifications"}
              aria-expanded={notifOpen}
              className={iconButton}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6ZM10 19a2 2 0 0 0 4 0" />
              </svg>
              {notifTotal > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-[#0b7f86]">
                  {notifTotal > 99 ? "99+" : notifTotal}
                </span>
              )}
            </button>

            {notifOpen && (
              <>
                <button
                  type="button"
                  aria-label="Close notifications"
                  className="fixed inset-0 z-40 cursor-default"
                  tabIndex={-1}
                  onClick={() => setNotifOpen(false)}
                />
                <div className="fixed inset-x-3 top-[4.75rem] z-50 overflow-y-auto rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl shadow-black/20 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 sm:overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <p className="text-sm font-bold text-slate-900">Notifications</p>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {notifTotal} pending
                    </span>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-slate-500">
                      Nothing needs attention right now.
                    </p>
                  ) : (
                    <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                      {notifications.map((item) => (
                        <Link
                          key={item.label}
                          href={item.href}
                          onClick={() => setNotifOpen(false)}
                          className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-50"
                        >
                          <span className="text-sm font-medium text-slate-700">{item.label}</span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${
                              item.count > 0
                                ? "bg-amber-50 text-amber-700 ring-amber-600/20"
                                : "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                            }`}
                          >
                            {item.count}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                  <div className="border-t border-slate-100 px-4 py-2.5">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Recent alerts{unreadEvents > 0 ? ` (${unreadEvents})` : ""}
                      </p>
                      {unreadEvents > 0 && (
                        <button
                          type="button"
                          disabled={markingAll}
                          onClick={markAllEventsRead}
                          className="text-[11px] font-semibold text-orange-600 hover:text-orange-700 disabled:opacity-50"
                        >
                          {markingAll ? "Marking…" : "Mark all read"}
                        </button>
                      )}
                    </div>
                    {events.length === 0 ? (
                      <p className="py-2 text-xs text-slate-400">No recent alerts.</p>
                    ) : (
                      <ul className="max-h-44 space-y-1.5 overflow-y-auto">
                        {events.map((ev) => (
                          <li
                            key={ev.id}
                            className={`rounded-lg px-2.5 py-1.5 text-xs ${
                              ev.readAt ? "bg-slate-50 text-slate-500" : "bg-orange-50/70 text-slate-800"
                            }`}
                          >
                            <p className="font-semibold line-clamp-1">{ev.title}</p>
                            <p className="text-[11px] opacity-80 line-clamp-2">{ev.body}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5">
                    <Link
                      href="/admin"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-semibold text-orange-600 transition hover:text-orange-700"
                    >
                      Open dashboard &rarr;
                    </Link>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="hidden items-center gap-2.5 xl:flex">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-amber-600 text-xs font-bold text-white ring-2 ring-white/15">
              {initials || "A"}
            </span>
            <div className="leading-tight">
              <p className="max-w-[110px] truncate text-sm font-semibold text-white 2xl:max-w-[150px]">
                {adminName}
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-teal-100/80">
                {primaryRole}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={signOut}
            disabled={busy}
            aria-label="Sign out"
            className={`${iconButton} hover:border-red-300/40 hover:bg-red-500/20 hover:text-red-100 disabled:opacity-50 sm:w-auto sm:gap-1.5 sm:px-3`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3M15 8l4 4-4 4M19 12H9" />
            </svg>
            <span className="hidden text-xs font-semibold sm:inline">
              {busy ? "Signing out..." : "Sign out"}
            </span>
          </button>
        </div>
      </div>

      {searchOpen && searchScopes.length > 0 && (
        <div className="relative border-t border-white/10 px-4 py-2.5 sm:px-6 lg:hidden">
          <form onSubmit={submitSearch} className="flex items-center gap-2">
            {searchScopes.length > 1 && (
              <select
                aria-label="Search in"
                value={scope}
                onChange={(event) => setScope(event.target.value as SearchScope)}
                className={`${fieldClass} shrink-0 px-2 text-xs font-medium`}
              >
                {searchScopes.map((option) => (
                  <option key={option.value} value={option.value} className={optionClass}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Search ${scope}...`}
              aria-label="Search admin records"
              className={`${fieldClass} min-w-0 flex-1 px-3`}
            />
            <button
              type="submit"
              className="shrink-0 rounded-lg bg-orange-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-orange-400"
            >
              Search
            </button>
          </form>
        </div>
      )}

      <div className="relative flex items-center justify-between gap-3 border-t border-white/10 px-4 py-1.5 text-[11px] text-teal-50/85 sm:px-6 xl:hidden">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-amber-600 text-[9px] font-bold text-white">
            {initials || "A"}
          </span>
          <span className="truncate">
            <span className="font-semibold text-white">{adminName}</span> &middot; {primaryRole}
          </span>
        </span>
        <button
          type="button"
          onClick={signOut}
          disabled={busy}
          title="Sign out and open storefront"
          className="shrink-0 font-semibold text-amber-200 transition hover:text-amber-100 disabled:opacity-50"
        >
          {busy ? "Signing out..." : "Storefront"} &nearr;
        </button>
      </div>
    </header>
  );
}
