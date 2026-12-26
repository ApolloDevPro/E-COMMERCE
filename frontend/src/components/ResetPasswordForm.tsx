"use client";

import { apiFetch } from "@/lib/api";
import PasswordInput from "@/components/PasswordInput";
import {
  getPasswordChecklist,
  validateIdentifier,
  validatePasswordStrength,
  validateTwoFactorCode,
} from "@/lib/auth-validation";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

type FieldErrors = Partial<Record<"identifier" | "code" | "password" | "confirmPassword", string>>;

export default function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const [identifier, setIdentifier] = useState(searchParams.get("identifier") ?? "");
  const token = searchParams.get("token") ?? "";
  const [code, setCode] = useState(searchParams.get("code") ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function validateAll(values = { identifier, code, password, confirmPassword }): FieldErrors {
    const errors: FieldErrors = {};
    const idError = validateIdentifier(values.identifier);
    if (idError) errors.identifier = idError;
    if (!token) {
      const codeError = validateTwoFactorCode(values.code);
      if (codeError) errors.code = codeError;
    }
    if (!values.password) {
      errors.password = "Enter a new password.";
    } else {
      const trimmedId = values.identifier.trim();
      const problems = validatePasswordStrength(values.password, {
        email: trimmedId.includes("@") ? trimmedId : undefined,
        phone: trimmedId.includes("@") ? undefined : trimmedId,
      });
      if (problems.length > 0) errors.password = problems[0];
    }
    if (!values.confirmPassword) {
      errors.confirmPassword = "Confirm your new password.";
    } else if (values.password !== values.confirmPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }
    return errors;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const errors = validateAll();
    setFieldErrors(errors);
    const firstInvalid = (["identifier", "code", "password", "confirmPassword"] as const).find(
      (key) => errors[key],
    );
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    setBusy(true);
    try {
      const body: Record<string, string> = {
        identifier: identifier.trim(),
        newPassword: password,
        confirmPassword,
      };
      if (token) body.token = token;
      if (code.trim()) body.code = code.trim();
      const res = await apiFetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Could not reset the password");
        return;
      }
      setDone(true);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-4">
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          Password updated. All existing sessions have been signed out.
        </p>
        <Link href="/login" className="btn-primary block w-full text-center">
          Sign in with your new password
        </Link>
      </div>
    );
  }

  const passwordChecklist = getPasswordChecklist(password);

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
            if (fieldErrors.identifier) {
              setFieldErrors((prev) => ({
                ...prev,
                identifier: validateAll({ identifier: value, code, password, confirmPassword }).identifier,
              }));
            }
          }}
          onBlur={() =>
            setFieldErrors((prev) => ({ ...prev, identifier: validateAll().identifier }))
          }
          aria-invalid={Boolean(fieldErrors.identifier)}
          aria-describedby={fieldErrors.identifier ? "identifier-error" : undefined}
          className={`input ${fieldErrors.identifier ? "input-error" : ""}`}
        />
        {fieldErrors.identifier && (
          <p id="identifier-error" className="mt-1 text-xs text-red-600">
            {fieldErrors.identifier}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="code" className="label">Reset code</label>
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
                code: validateAll({ identifier, code: value, password, confirmPassword }).code,
              }));
            }
          }}
          onBlur={() => setFieldErrors((prev) => ({ ...prev, code: validateAll().code }))}
          aria-invalid={Boolean(fieldErrors.code)}
          aria-describedby={fieldErrors.code ? "code-error" : undefined}
          className={`input ${fieldErrors.code ? "input-error" : ""}`}
          placeholder="6-digit code"
        />
        {fieldErrors.code && (
          <p id="code-error" className="mt-1 text-xs text-red-600">
            {fieldErrors.code}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="password" className="label">New password</label>
        <PasswordInput
          id="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => {
            const value = e.target.value;
            setPassword(value);
            if (fieldErrors.password || fieldErrors.confirmPassword) {
              const nextErrors = validateAll({
                identifier,
                code,
                password: value,
                confirmPassword,
              });
              setFieldErrors((prev) => ({
                ...prev,
                ...(prev.password ? { password: nextErrors.password } : {}),
                ...(prev.confirmPassword ? { confirmPassword: nextErrors.confirmPassword } : {}),
              }));
            }
          }}
          onBlur={() => setFieldErrors((prev) => ({ ...prev, password: validateAll().password }))}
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
      <ul className="-mt-2 grid gap-1 text-xs sm:grid-cols-2">
        {passwordChecklist.map((rule) => (
          <li
            key={rule.key}
            className={`flex items-center gap-1.5 ${
              rule.met ? "text-emerald-700" : "text-slate-500"
            }`}
          >
            <span aria-hidden>{rule.met ? "✓" : "○"}</span>
            {rule.label}
          </li>
        ))}
      </ul>
      <div>
        <label htmlFor="confirmPassword" className="label">Confirm new password</label>
        <PasswordInput
          id="confirmPassword"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => {
            const value = e.target.value;
            setConfirmPassword(value);
            if (fieldErrors.confirmPassword) {
              setFieldErrors((prev) => ({
                ...prev,
                confirmPassword: validateAll({
                  identifier,
                  code,
                  password,
                  confirmPassword: value,
                }).confirmPassword,
              }));
            }
          }}
          onBlur={() =>
            setFieldErrors((prev) => ({
              ...prev,
              confirmPassword: validateAll().confirmPassword,
            }))
          }
          aria-invalid={Boolean(fieldErrors.confirmPassword)}
          aria-describedby={fieldErrors.confirmPassword ? "confirmPassword-error" : undefined}
          className={`input ${fieldErrors.confirmPassword ? "input-error" : ""}`}
        />
        {fieldErrors.confirmPassword && (
          <p id="confirmPassword-error" className="mt-1 text-xs text-red-600">
            {fieldErrors.confirmPassword}
          </p>
        )}
      </div>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary w-full">
        {busy ? "Updating..." : "Reset password"}
      </button>
    </form>
  );
}
