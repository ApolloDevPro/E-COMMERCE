"use client";

import { apiFetch } from "@/lib/api";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function HeaderUser({
  name,
  isStaff,
}: {
  name: string | null;
  isStaff: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  if (!name) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <Link href="/login" className="font-medium text-slate-700 hover:text-orange-600">
          Sign in
        </Link>
        <span className="text-slate-300">|</span>
        <Link href="/register" className="font-medium text-slate-700 hover:text-orange-600">
          Register
        </Link>
      </div>
    );
  }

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
    <div className="flex items-center gap-3 text-sm">
      <Link
        href="/account"
        className="flex items-center gap-1.5 font-medium text-slate-700 hover:text-orange-600"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-orange-100 text-xs font-bold text-orange-700">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <span className="hidden sm:inline">Hi, {name.split(" ")[0]}</span>
      </Link>
      <Link
        href="/orders"
        className="hidden text-slate-600 hover:text-orange-600 md:inline"
      >
        Orders
      </Link>
      <Link
        href="/notifications"
        className="hidden text-slate-600 hover:text-orange-600 md:inline"
      >
        Alerts
      </Link>
      <Link
        href="/support"
        className="hidden text-slate-600 hover:text-orange-600 md:inline"
      >
        Support
      </Link>
      {isStaff && (
        <Link
          href="/admin/banners"
          className="hidden rounded-full bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white md:inline"
        >
          Admin
        </Link>
      )}
      <button
        type="button"
        onClick={signOut}
        disabled={busy}
        className="text-slate-500 hover:text-red-600 disabled:opacity-50"
      >
        {busy ? "Signing out..." : "Sign out"}
      </button>
    </div>
  );
}
