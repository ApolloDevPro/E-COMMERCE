"use client";

import { apiFetch } from "@/lib/api";
import GoogleAuthButton, { OAUTH_ERROR_MESSAGES } from "@/components/GoogleAuthButton";
import PasswordInput from "@/components/PasswordInput";
import { hasStaffAccess } from "@/lib/auth-access";
import {
  type LoginFieldErrors,
  validateLoginFields,
  validateTwoFactorCode,
} from "@/lib/auth-validation";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

function safeNextPath(value: string | null): string | null {
  if (!value || !value.startsWith("/")) return null;
  if (value.startsWith("//") || value.startsWith("/\\")) return null;
  return value;
}

function postLoginDestination(
  next: string | null,
  user: { status?: string; permissions?: string[] } | undefined,
): string {
  const safeNext = safeNextPath(next);
  if (safeNext) return safeNext;
  return hasStaffAccess(user) ? "/admin" : "/";
}

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const oauthError = searchParams.get("oauthError");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [twoFactor, setTwoFactor] = useState<{ identifier: string; devCode?: string } | null>(null);
  const [code, setCode] = useState("");
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [touched, setTouched] = useState<{ identifier?: boolean; password?: boolean }>({});
  const [codeError, setCodeError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    oauthError ? (OAUTH_ERROR_MESSAGES[oauthError] ?? OAUTH_ERROR_MESSAGES.oauth_failed) : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [notActive, setNotActive] = useState(false);
  const [busy, setBusy] = useState(false);

  function validateField(field: "identifier" | "password", nextIdentifier = identifier, nextPassword = password) {
    const errors = validateLoginFields({ identifier: nextIdentifier, password: nextPassword });
    setFieldErrors((prev) => ({ ...prev, [field]: errors[field] }));
  }

  function applyServerFieldErrors(details: unknown) {
    if (!Array.isArray(details)) return;
    const mapped: LoginFieldErrors = {};
    for (const item of details) {
      if (!item || typeof item !== "object") continue;
      const { path, message } = item as { path?: string; message?: string };
      if (!message) continue;
      if (path === "identifier" || path === "password") {
        mapped[path] = message;
      }
    }
    if (Object.keys(mapped).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...mapped }));
    }
  }

  async function submitLogin(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setNotActive(false);

    const errors = validateLoginFields({ identifier, password });
    setTouched({ identifier: true, password: true });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      const firstInvalid = errors.identifier ? "identifier" : "password";
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim(), password, rememberMe }),
      });
      const json = await res.json();
      if (!res.ok) {
        applyServerFieldErrors(json?.error?.details);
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
        setCodeError(null);
        setNotice(
          `Two-factor authentication is enabled. We sent a code to ${json.data.identifier}.`,
        );
        return;
      }
      router.push(postLoginDestination(next, json.data.user));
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
    setError(null);

    const validationError = validateTwoFactorCode(code);
    setCodeError(validationError);
    if (validationError) {
      document.getElementById("twofa-code")?.focus();
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch("/api/auth/two-factor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: twoFactor.identifier, code: code.trim(), rememberMe }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Could not verify the code");
        return;
      }
      router.push(postLoginDestination(next, json.data.user));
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
      <form onSubmit={submitTwoFactor} noValidate className="space-y-4">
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
            onChange={(e) => {
              const value = e.target.value;
              setCode(value);
              if (codeError) setCodeError(validateTwoFactorCode(value));
            }}
            onBlur={() => setCodeError(validateTwoFactorCode(code))}
            aria-invalid={Boolean(codeError)}
            aria-describedby={codeError ? "twofa-code-error" : undefined}
            className={`input ${codeError ? "input-error" : ""}`}
            placeholder="6-digit code"
          />
          {codeError && (
            <p id="twofa-code-error" className="mt-1 text-xs text-red-600">
              {codeError}
            </p>
          )}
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
            setCodeError(null);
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
    <form onSubmit={submitLogin} noValidate className="space-y-4">
      <GoogleAuthButton
        mode="login"
        next={next}
        onUnavailable={(msg) => setError(msg)}
      />
      <div>
        <label htmlFor="identifier" className="label">Email or phone number</label>
        <input
          id="identifier"
          autoComplete="username"
          value={identifier}
          onChange={(e) => {
            const value = e.target.value;
            setIdentifier(value);
            if (touched.identifier || fieldErrors.identifier) {
              validateField("identifier", value, password);
            }
          }}
          onBlur={() => {
            setTouched((prev) => ({ ...prev, identifier: true }));
            validateField("identifier");
          }}
          aria-invalid={Boolean(fieldErrors.identifier)}
          aria-describedby={fieldErrors.identifier ? "identifier-error" : undefined}
          className={`input ${fieldErrors.identifier ? "input-error" : ""}`}
          placeholder="apollodevpro@example.com or 0777101389"
        />
        {fieldErrors.identifier && (
          <p id="identifier-error" className="mt-1 text-xs text-red-600">
            {fieldErrors.identifier}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="password" className="label">Password</label>
        <PasswordInput
          id="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            const value = e.target.value;
            setPassword(value);
            if (touched.password || fieldErrors.password) {
              validateField("password", identifier, value);
            }
          }}
          onBlur={() => {
            setTouched((prev) => ({ ...prev, password: true }));
            validateField("password");
          }}
          aria-invalid={Boolean(fieldErrors.password)}
          aria-describedby={fieldErrors.password ? "password-error" : undefined}
          className={`input ${fieldErrors.password ? "input-error" : ""}`}
        />
        {fieldErrors.password && (
          <p id="password-error" className="mt-1 text-xs text-red-600">
            {fieldErrors.password}
          </p>
        )}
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
