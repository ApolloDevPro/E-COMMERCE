"use client";

import { apiFetch } from "@/lib/api";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

function safeNextPath(value: string | null): string {
  if (!value || !value.startsWith("/")) return "/";
  if (value.startsWith("//") || value.startsWith("/\\")) return "/";
  return value;
}

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [twoFactor, setTwoFactor] = useState<{ identifier: string; devCode?: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [notActive, setNotActive] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submitLogin(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    setNotActive(false);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password, rememberMe }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Could not sign in");
        if (json?.error?.code === "ACCOUNT_NOT_ACTIVE") {
          setNotActive(true);
          if (json?.error?.details?.identifier) {
            setIdentifier(json.error.details.identifier);
          }
        }
        return;
      }
      if (json.data.twoFactorRequired) {
        setTwoFactor({ identifier: json.data.identifier, devCode: json.data.devCode });
        setNotice(
          `Two-factor authentication is enabled. We sent a code to ${json.data.identifier}.`,
        );
        return;
      }
      router.push(safeNextPath(next));
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submitTwoFactor(event: FormEvent) {
    event.preventDefault();
    if (!twoFactor) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch("/api/auth/two-factor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: twoFactor.identifier, code, rememberMe }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Could not verify the code");
        return;
      }
      router.push(safeNextPath(next));
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    setError(null);
    setNotice(null);
    const res = await apiFetch("/api/auth/resend-verification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Could not resend verification");
      return;
    }
    setNotice(
      `${json.data.message}${json.data.devCode ? ` Development code: ${json.data.devCode}` : ""}`,
    );
  }

  if (twoFactor) {
    return (
      <form onSubmit={submitTwoFactor} className="space-y-4">
        <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
          A 6-digit code was sent to <strong>{twoFactor.identifier}</strong>.
          {twoFactor.devCode && (
            <span className="mt-1 block text-xs text-slate-500">
              Development code: <strong>{twoFactor.devCode}</strong>
            </span>
          )}
        </div>
        <div>
          <label htmlFor="twofa-code" className="label">Verification code</label>
          <input
            id="twofa-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
            className="input"
            placeholder="6-digit code"
          />
        </div>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full">
          {busy ? "Verifying..." : "Verify and sign in"}
        </button>
        <button
          type="button"
          onClick={() => {
            setTwoFactor(null);
            setCode("");
            setError(null);
            setNotice(null);
          }}
          className="w-full text-center text-sm text-slate-500 hover:text-slate-700"
        >
          Back
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={submitLogin} className="space-y-4">
      <div>
        <label htmlFor="identifier" className="label">Email or phone number</label>
        <input
          id="identifier"
          autoComplete="username"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          required
          className="input"
          placeholder="you@example.com or 07XXXXXXXX"
        />
      </div>
      <div>
        <label htmlFor="password" className="label">Password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="input"
        />
      </div>
      <div className="flex items-center justify-between text-sm">
        <label className="flex items-center gap-2 text-slate-600">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Remember me
        </label>
        <Link href="/forgot-password" className="font-medium text-orange-600 hover:text-orange-700">
          Forgot password?
        </Link>
      </div>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {notActive && (
        <button type="button" onClick={resendVerification} className="btn-secondary w-full">
          Resend verification code
        </button>
      )}
      <button type="submit" disabled={busy} className="btn-primary w-full">
        {busy ? "Signing in..." : "Sign in"}
      </button>
      <p className="text-center text-sm text-slate-500">
        New to ShopKart?{" "}
        <Link href="/register" className="font-semibold text-orange-600 hover:text-orange-700">
          Create an account
        </Link>
      </p>
    </form>
  );
}
