"use client";

import { apiFetch } from "@/lib/api";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function VerifyForm() {
  const searchParams = useSearchParams();
  const [identifier, setIdentifier] = useState(searchParams.get("identifier") ?? "");
  const [code, setCode] = useState(searchParams.get("code") ?? "");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);

  async function verify(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, code }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Verification failed");
        return;
      }
      setVerified(true);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Could not resend the code");
        return;
      }
      setNotice(
        `${json.data.message}${json.data.devCode ? ` Development code: ${json.data.devCode}` : ""}`,
      );
    } catch {
      setError("Network error. Please try again.");
    }
  }

  if (verified) {
    return (
      <div className="space-y-4">
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          Your contact is verified and your account is active. You can sign in now.
        </p>
        <Link href="/login" className="btn-primary block w-full text-center">
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={verify} className="space-y-4">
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
      <div>
        <label htmlFor="code" className="label">6-digit verification code</label>
        <input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
          className="input"
          placeholder="123456"
        />
      </div>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      <button type="submit" disabled={busy} className="btn-primary w-full">
        {busy ? "Verifying..." : "Verify contact"}
      </button>
      <button type="button" onClick={resend} className="btn-secondary w-full">
        Resend verification code
      </button>
    </form>
  );
}
