"use client";

import { apiFetch } from "@/lib/api";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function ForgotPasswordForm() {
  const [identifier, setIdentifier] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    message: string;
    devCode?: string;
    devToken?: string;
  } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Could not process the request");
        return;
      }
      setResult(json.data);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    const query = new URLSearchParams({ identifier });
    if (result.devToken) query.set("token", result.devToken);
    if (result.devCode) query.set("code", result.devCode);
    return (
      <div className="space-y-4">
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{result.message}</p>
        {result.devCode && (
          <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            Development mode â€” reset code: <strong>{result.devCode}</strong>
          </p>
        )}
        <Link href={`/reset-password?${query.toString()}`} className="btn-primary block w-full text-center">
          Continue to reset password
        </Link>
        <p className="text-center text-sm text-slate-500">
          <Link href="/login" className="font-semibold text-orange-600 hover:text-orange-700">
            Back to sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="identifier" className="label">Email address or phone number</label>
        <input
          id="identifier"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          required
          className="input"
        />
      </div>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary w-full">
        {busy ? "Sending..." : "Send reset code"}
      </button>
      <p className="text-center text-sm text-slate-500">
        <Link href="/login" className="font-semibold text-orange-600 hover:text-orange-700">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
