"use client";

import { apiFetch } from "@/lib/api";
import { validateIdentifier, validateTwoFactorCode } from "@/lib/auth-validation";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

type FieldErrors = { identifier?: string; code?: string };

export default function VerifyForm() {
  const searchParams = useSearchParams();
  const [identifier, setIdentifier] = useState(searchParams.get("identifier") ?? "");
  const [code, setCode] = useState(searchParams.get("code") ?? "");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);

  async function verify(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const errors: FieldErrors = {};
    const idError = validateIdentifier(identifier);
    if (idError) errors.identifier = idError;
    const codeError = validateTwoFactorCode(code);
    if (codeError) errors.code = codeError;
    setFieldErrors(errors);
    if (errors.identifier || errors.code) {
      document.getElementById(errors.identifier ? "identifier" : "code")?.focus();
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim(), code: code.trim() }),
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

    const idError = validateIdentifier(identifier);
    if (idError) {
      setFieldErrors((prev) => ({ ...prev, identifier: idError }));
      document.getElementById("identifier")?.focus();
      return;
    }

    try {
      const res = await apiFetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim() }),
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
    <form onSubmit={verify} noValidate className="space-y-4">
      <div>
        <label htmlFor="identifier" className="label">Email address or phone number</label>
        <input
          id="identifier"
          autoComplete="username"
          value={identifier}
          onChange={(e) => {
            const value = e.target.value;
            setIdentifier(value);
            if (fieldErrors.identifier) {
              setFieldErrors((prev) => ({
                ...prev,
                identifier: validateIdentifier(value) ?? undefined,
              }));
            }
          }}
          onBlur={() =>
            setFieldErrors((prev) => ({
              ...prev,
              identifier: validateIdentifier(identifier) ?? undefined,
            }))
          }
          aria-invalid={Boolean(fieldErrors.identifier)}
          aria-describedby={fieldErrors.identifier ? "identifier-error" : undefined}
          className={`input ${fieldErrors.identifier ? "input-error" : ""}`}
          placeholder="you@example.com or 07XXXXXXXX"
        />
        {fieldErrors.identifier && (
          <p id="identifier-error" className="mt-1 text-xs text-red-600">
            {fieldErrors.identifier}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="code" className="label">6-digit verification code</label>
        <input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={(e) => {
            const value = e.target.value;
            setCode(value);
            if (fieldErrors.code) {
              setFieldErrors((prev) => ({
                ...prev,
                code: validateTwoFactorCode(value) ?? undefined,
              }));
            }
          }}
          onBlur={() =>
            setFieldErrors((prev) => ({
              ...prev,
              code: validateTwoFactorCode(code) ?? undefined,
            }))
          }
          aria-invalid={Boolean(fieldErrors.code)}
          aria-describedby={fieldErrors.code ? "code-error" : undefined}
          className={`input ${fieldErrors.code ? "input-error" : ""}`}
          placeholder="123456"
        />
        {fieldErrors.code && (
          <p id="code-error" className="mt-1 text-xs text-red-600">
            {fieldErrors.code}
          </p>
        )}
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
