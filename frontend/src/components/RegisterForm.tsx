"use client";

import { apiFetch } from "@/lib/api";

import Link from "next/link";
import { useState, type FormEvent } from "react";

type Verification = {
  channel: "email" | "phone";
  identifier: string;
  expiresAt: string;
  devCode?: string;
  devToken?: string;
};

export default function RegisterForm() {
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    acceptTerms: false,
  });
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [verifications, setVerifications] = useState<Verification[] | null>(null);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setDetails([]);
    try {
      const res = await apiFetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: form.fullName,
          email: form.email || undefined,
          phone: form.phone || undefined,
          password: form.password,
          confirmPassword: form.confirmPassword,
          acceptTerms: form.acceptTerms,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Registration failed");
        if (Array.isArray(json?.error?.details)) {
          setDetails(
            json.error.details
              .map((d: { path?: string; message?: string }) =>
                d.message ? `${d.path ? `${d.path}: ` : ""}${d.message}` : "",
              )
              .filter(Boolean),
          );
        }
        return;
      }
      setVerifications(json.data.verifications ?? []);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (verifications) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          Account created. Verify at least one contact below to activate your account.
        </div>
        {verifications.length === 0 && (
          <p className="text-sm text-slate-600">Please proceed to sign in.</p>
        )}
        {verifications.map((v) => (
          <div key={v.channel} className="rounded-lg border border-slate-200 p-3">
            <p className="text-sm font-medium text-slate-800">
              {v.channel === "email" ? "Email" : "Phone"}: {v.identifier}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              A 6-digit code was sent and expires at {new Date(v.expiresAt).toLocaleTimeString()}.
            </p>
            {v.devCode && (
              <p className="mt-1 text-xs text-slate-500">
                Development code: <strong>{v.devCode}</strong>
              </p>
            )}
            <Link
              href={`/verify?identifier=${encodeURIComponent(v.identifier)}${v.devCode ? `&code=${v.devCode}` : ""}`}
              className="btn-primary mt-3 w-full"
            >
              Verify {v.channel}
            </Link>
          </div>
        ))}
        <p className="text-center text-sm text-slate-500">
          Already verified?{" "}
          <Link href="/login" className="font-semibold text-orange-600 hover:text-orange-700">
            Sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="fullName" className="label">Full name</label>
        <input
          id="fullName"
          autoComplete="name"
          value={form.fullName}
          onChange={(e) => update("fullName", e.target.value)}
          required
          className="input"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="email" className="label">Email address (optional)</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) => update("email", e.target.value)}
            className="input"
            placeholder="you@example.com"
          />
        </div>
        <div>
          <label htmlFor="phone" className="label">Phone number (optional)</label>
          <input
            id="phone"
            type="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={(e) => update("phone", e.target.value)}
            className="input"
            placeholder="07XXXXXXXX"
          />
        </div>
      </div>
      <p className="-mt-2 text-xs text-slate-500">
        Enter an email address, a phone number, or both. At least one is required.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => update("password", e.target.value)}
            required
            className="input"
          />
        </div>
        <div>
          <label htmlFor="confirmPassword" className="label">Confirm password</label>
          <input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={form.confirmPassword}
            onChange={(e) => update("confirmPassword", e.target.value)}
            required
            className="input"
          />
        </div>
      </div>
      <p className="-mt-2 text-xs text-slate-500">
        Use at least 10 characters with upper and lower case letters, a number and a symbol.
      </p>
      <label className="flex items-start gap-2 text-sm text-slate-600">
        <input
          type="checkbox"
          checked={form.acceptTerms}
          onChange={(e) => update("acceptTerms", e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300"
          required
        />
        <span>
          I agree to the ShopKart Terms &amp; Conditions and Privacy Policy (version 2026-12-v1).
        </span>
      </label>
      {error && (
        <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <p>{error}</p>
          {details.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-xs">
              {details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <button type="submit" disabled={busy} className="btn-primary w-full">
        {busy ? "Creating account..." : "Create account"}
      </button>
      <p className="text-center text-sm text-slate-500">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-orange-600 hover:text-orange-700">
          Sign in
        </Link>
      </p>
    </form>
  );
}
