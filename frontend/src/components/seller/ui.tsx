"use client";

import { apiFetch } from "@/lib/api";
import type { FormEvent, ReactNode } from "react";

export function errMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong. Please try again.";
}

export async function uploadImage(
  file: File,
  folder: "products" | "sellers",
): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  form.append("folder", folder);
  const res = await apiFetch("/api/seller/uploads", { method: "POST", body: form });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(json?.error?.message ?? "Upload failed");
  }
  return json?.data?.url as string;
}

export async function downloadSellerReport(params: {
  from?: string;
  to?: string;
}): Promise<void> {
  const qs = new URLSearchParams({ format: "csv" });
  if (params.from) qs.set("from", params.from);
  if (params.to) qs.set("to", params.to);
  const res = await apiFetch(`/api/seller/reports/sales?${qs.toString()}`);
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new Error(json?.error?.message ?? "Could not export the report");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `seller-sales-${params.from || "start"}-to-${params.to || "today"}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function formatAddress(value: unknown): string {
  if (!value || typeof value !== "object") return "—";
  const address = value as Record<string, unknown>;
  const parts = ["line1", "line2", "city", "district"]
    .map((key) => address[key])
    .filter((part): part is string => typeof part === "string" && part.trim() !== "");
  return parts.length > 0 ? parts.join(", ") : "—";
}

export function Modal({
  open,
  title,
  onClose,
  children,
  wide = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/50 p-4 py-10">
      <div className={`card w-full ${wide ? "max-w-3xl" : "max-w-lg"} p-5`}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-0.5 text-lg leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            ×
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export function Field({
  label,
  children,
  hint,
  className = "",
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Banner({
  tone = "info",
  children,
}: {
  tone?: "info" | "success" | "warning" | "error";
  children: ReactNode;
}) {
  const tones: Record<string, string> = {
    info: "border-sky-200 bg-sky-50 text-sky-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
    warning: "border-amber-200 bg-amber-50 text-amber-800",
    error: "border-red-200 bg-red-50 text-red-700",
  };
  return <div className={`rounded-xl border px-3 py-2 text-sm ${tones[tone]}`}>{children}</div>;
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
      {message}
    </p>
  );
}

export function SubmitButton({
  busy,
  children,
  onClick,
  type = "submit",
  disabled,
  variant = "primary",
  className = "",
}: {
  busy?: boolean;
  children: ReactNode;
  onClick?: () => void;
  type?: "submit" | "button";
  disabled?: boolean;
  variant?: "primary" | "secondary" | "danger";
  className?: string;
}) {
  const base = variant === "primary" ? "btn-primary" : "btn-secondary";
  const danger =
    variant === "danger" ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100" : "";
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={busy || disabled}
      className={`${base} ${danger} ${className} disabled:cursor-not-allowed disabled:opacity-60`}
    >
      {busy ? "Please wait…" : children}
    </button>
  );
}

export async function handleForm(
  event: FormEvent,
  action: () => Promise<void>,
  setBusy: (value: boolean) => void,
  setError: (value: string | null) => void,
) {
  event.preventDefault();
  setBusy(true);
  setError(null);
  try {
    await action();
  } catch (error) {
    setError(errMessage(error));
  } finally {
    setBusy(false);
  }
}
