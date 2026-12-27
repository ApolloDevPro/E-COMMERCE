"use client";

import { apiFetch } from "@/lib/api";
import GoogleAuthButton, { OAUTH_ERROR_MESSAGES } from "@/components/GoogleAuthButton";
import PasswordInput from "@/components/PasswordInput";
import {
  type RegisterFieldErrors,
  type RegisterFormValues,
  getPasswordChecklist,
  validateRegisterFields,
} from "@/lib/auth-validation";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

type Verification = {
  channel: "email" | "phone";
  identifier: string;
  expiresAt: string;
  devCode?: string;
  devToken?: string;
};

export default function RegisterForm() {
  const searchParams = useSearchParams();
  const oauthError = searchParams.get("oauthError");
  const [form, setForm] = useState<RegisterFormValues>({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    acceptTerms: false,
  });
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof RegisterFormValues, boolean>>>({});
  const [error, setError] = useState<string | null>(
    oauthError ? (OAUTH_ERROR_MESSAGES[oauthError] ?? OAUTH_ERROR_MESSAGES.oauth_failed) : null,
  );
  const [details, setDetails] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [verifications, setVerifications] = useState<Verification[] | null>(null);

  const FIELD_ORDER: Array<keyof RegisterFormValues> = [
    "fullName",
    "email",
    "phone",
    "password",
    "confirmPassword",
    "acceptTerms",
  ];

  function update<K extends keyof RegisterFormValues>(key: K, value: RegisterFormValues[K]) {
    const next = { ...form, [key]: value };
    setForm(next);
    if (touched[key] || fieldErrors[key]) {
      const errors = validateRegisterFields(next);
      setFieldErrors((prev) => {
        const updated = { ...prev, [key]: errors[key] };
        // Typing into email or phone satisfies the "at least one" requirement for both.
        if (key === "email" || key === "phone") {
          if (touched.email || prev.email) updated.email = errors.email;
          if (touched.phone || prev.phone) updated.phone = errors.phone;
        }
        // Changing password should also re-check confirmation once touched.
        if (key === "password" && (touched.confirmPassword || prev.confirmPassword)) {
          updated.confirmPassword = errors.confirmPassword;
        }
        // Password strength checks depend on name, email, and phone.
        if (
          (key === "fullName" || key === "email" || key === "phone") &&
          (touched.password || prev.password)
        ) {
          updated.password = errors.password;
        }
        return updated;
      });
    }
  }

  function handleBlur(key: keyof RegisterFormValues) {
    setTouched((prev) => ({ ...prev, [key]: true }));
    const errors = validateRegisterFields(form);
    setFieldErrors((prev) => ({ ...prev, [key]: errors[key] }));
  }

  function applyServerFieldErrors(serverDetails: unknown) {
    if (!Array.isArray(serverDetails)) return;
    const mapped: RegisterFieldErrors = {};
    for (const item of serverDetails) {
      if (!item || typeof item !== "object") continue;
      const { path, message } = item as { path?: string; message?: string };
      if (!message || !path) continue;
      if (FIELD_ORDER.includes(path as keyof RegisterFormValues)) {
        mapped[path as keyof RegisterFormValues] = message;
      }
    }
    if (Object.keys(mapped).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...mapped }));
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setDetails([]);

    const errors = validateRegisterFields(form);
    setTouched({
      fullName: true,
      email: true,
      phone: true,
      password: true,
      confirmPassword: true,
      acceptTerms: true,
    });
    setFieldErrors(errors);
    const firstInvalid = FIELD_ORDER.find((key) => errors[key]);
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          email: form.email.trim() || undefined,
          phone: form.phone.trim() || undefined,
          password: form.password,
          confirmPassword: form.confirmPassword,
          acceptTerms: form.acceptTerms,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        applyServerFieldErrors(json?.error?.details);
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

  const passwordChecklist = getPasswordChecklist(form.password);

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
    <form onSubmit={submit} noValidate className="space-y-4">
      <GoogleAuthButton
        mode="register"
        onUnavailable={(msg) => setError(msg)}
      />
      <div>
        <label htmlFor="fullName" className="label">Full name</label>
        <input
          id="fullName"
          autoComplete="name"
          value={form.fullName}
          onChange={(e) => update("fullName", e.target.value)}
          onBlur={() => handleBlur("fullName")}
          aria-invalid={Boolean(fieldErrors.fullName)}
          aria-describedby={fieldErrors.fullName ? "fullName-error" : undefined}
          className={`input ${fieldErrors.fullName ? "input-error" : ""}`}
        />
        {fieldErrors.fullName && (
          <p id="fullName-error" className="mt-1 text-xs text-red-600">
            {fieldErrors.fullName}
          </p>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="email" className="label">Email address</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) => update("email", e.target.value)}
            onBlur={() => handleBlur("email")}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "email-error" : undefined}
            className={`input ${fieldErrors.email ? "input-error" : ""}`}
            placeholder="apollodevpro@example.com"
          />
          {fieldErrors.email && (
            <p id="email-error" className="mt-1 text-xs text-red-600">
              {fieldErrors.email}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="phone" className="label">Phone number</label>
          <input
            id="phone"
            type="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={(e) => update("phone", e.target.value)}
            onBlur={() => handleBlur("phone")}
            aria-invalid={Boolean(fieldErrors.phone)}
            aria-describedby={fieldErrors.phone ? "phone-error" : undefined}
            className={`input ${fieldErrors.phone ? "input-error" : ""}`}
            placeholder="0777101389"
          />
          {fieldErrors.phone && (
            <p id="phone-error" className="mt-1 text-xs text-red-600">
              {fieldErrors.phone}
            </p>
          )}
        </div>
      </div>
      <p className="-mt-2 text-xs text-slate-500">
        Enter an Email address, a Phone number
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="password" className="label">Password</label>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => update("password", e.target.value)}
            onBlur={() => handleBlur("password")}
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
        <div>
          <label htmlFor="confirmPassword" className="label">Confirm password</label>
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            value={form.confirmPassword}
            onChange={(e) => update("confirmPassword", e.target.value)}
            onBlur={() => handleBlur("confirmPassword")}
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
        <label className="flex items-start gap-2 text-sm text-slate-600">
          <input
            id="acceptTerms"
            type="checkbox"
            checked={form.acceptTerms}
            onChange={(e) => {
              setTouched((prev) => ({ ...prev, acceptTerms: true }));
              update("acceptTerms", e.target.checked);
            }}
            aria-invalid={Boolean(fieldErrors.acceptTerms)}
            aria-describedby={fieldErrors.acceptTerms ? "acceptTerms-error" : undefined}
            className="mt-0.5 h-4 w-4 rounded border-slate-300"
          />
          <span>
            I agree to the Terms &amp; Conditions and Privacy Policy.
          </span>
        </label>
        {fieldErrors.acceptTerms && (
          <p id="acceptTerms-error" className="mt-1 text-xs text-red-600">
            {fieldErrors.acceptTerms}
          </p>
        )}
      </div>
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
