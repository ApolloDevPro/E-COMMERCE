"use client";

import { apiFetch } from "@/lib/api";
import { validateIdentifier } from "@/lib/auth-validation";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function ForgotPasswordForm() {
  const [identifier, setIdentifier] = useState("");
  const [identifierError, setIdentifierError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    message: string;
    devCode?: string;
    devToken?: string;
  } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const validationError = validateIdentifier(identifier);
    setIdentifierError(validationError);
    if (validationError) {
      document.getElementById("identifier")?.focus();
      return;
    }

    setBusy(true);
    try {
      const trimmed = identifier.trim();
      const res = await apiFetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: trimmed }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Could not process the request");
        return;
      }
      setIdentifier(trimmed);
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
            Development mode — reset code: <strong>{result.devCode}</strong>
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
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <label htmlFor="identifier" className="label">Email address or phone number</label>
        <input
          id="identifier"
          autoComplete="username"
          value={identifier}
          onChange={(e) => {
            const value = e.target.value;
            setIdentifier(value);
            if (identifierError) setIdentifierError(validateIdentifier(value));
          }}
          onBlur={() => setIdentifierError(validateIdentifier(identifier))}
          aria-invalid={Boolean(identifierError)}
          aria-describedby={identifierError ? "identifier-error" : undefined}
          className={`input ${identifierError ? "input-error" : ""}`}
          placeholder="you@example.com or 07XXXXXXXX"
        />
        {identifierError && (
          <p id="identifier-error" className="mt-1 text-xs text-red-600">
            {identifierError}
          </p>
        )}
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
