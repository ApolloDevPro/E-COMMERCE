"use client";

import { apiFetch } from "@/lib/api";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { AdminNavItem } from "./AdminSidebar";

export default function AdminHeader({
  items,
  adminName,
  roles,
}: {
  items: AdminNavItem[];
  adminName: string;
  roles: string[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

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

  async function signOut() {
    setBusy(true);
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      router.push("/");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <Link href="/admin" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-md shadow-orange-950/20">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 8h14l-1.2 11.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8L5 8Z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 8V6.5a3 3 0 0 1 6 0V8" />
            </svg>
          </span>
          <span className="hidden sm:block">
            <span className="block text-sm font-bold leading-tight tracking-tight text-slate-900">
              ShopKart
            </span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-orange-600">
              Admin console
            </span>
          </span>
        </Link>
        <span aria-hidden="true" className="hidden h-7 w-px bg-slate-200 sm:block" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900 sm:text-base">
            {activeItem?.label ?? "Admin"}
          </p>
          <p className="hidden truncate text-xs text-slate-500 sm:block">
            Manage your store operations
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <Link
          href="/"
          className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:text-slate-900 sm:inline-flex"
        >
          Storefront <span aria-hidden="true">&nearr;</span>
        </Link>

        <div className="hidden items-center gap-2.5 md:flex">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-amber-600 text-xs font-bold text-white">
            {initials || "A"}
          </span>
          <div className="leading-tight">
            <p className="max-w-[160px] truncate text-sm font-semibold text-slate-900">
              {adminName}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {primaryRole}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={signOut}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-3.5 w-3.5" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3M15 8l4 4-4 4M19 12H9" />
          </svg>
          <span className="hidden sm:inline">{busy ? "Signing out..." : "Sign out"}</span>
        </button>
      </div>
    </header>
  );
}
