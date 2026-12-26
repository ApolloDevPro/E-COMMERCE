"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { isValidEmail, validateTwoFactorCode } from "@/lib/auth-validation";

type RequestResponse = {
  sent: boolean;
  channel: string;
  email: string;
  devCode?: string;
  code?: string;
  expiresAt?: string;
};

type TrackErrors = { orderNumber?: string; email?: string; code?: string };

export default function TrackOrderClient({
  defaultOrderNumber = "",
  defaultEmail = "",
}: {
  defaultOrderNumber?: string;
  defaultEmail?: string;
}) {
  const router = useRouter();
  const [orderNumber, setOrderNumber] = useState(defaultOrderNumber);
  const [email, setEmail] = useState(defaultEmail);
  const [code, setCode] = useState("");
  const [fieldErrors, setFieldErrors] = useState<TrackErrors>({});
  const [step, setStep] = useState<"details" | "code">("details");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function validateOrderNumber(value: string): string | undefined {
    const trimmed = value.trim();
    if (!trimmed) return "Enter your order number.";
    if (trimmed.length < 4) return "Enter a valid order number (e.g. SK-251226-A1B2C3).";
    return undefined;
  }

  function validateEmailField(value: string): string | undefined {
    const trimmed = value.trim();
    if (!trimmed) return "Enter your email address.";
    if (!isValidEmail(trimmed)) return "Enter a valid email address.";
    return undefined;
  }

  async function requestCode(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const errors: TrackErrors = {
      orderNumber: validateOrderNumber(orderNumber),
      email: validateEmailField(email),
    };
    setFieldErrors(errors);
    if (errors.orderNumber || errors.email) {
      document.getElementById(errors.orderNumber ? "track-number" : "track-email")?.focus();
      return;
    }

    setBusy(true);
    try {
      const data = await apiJson<RequestResponse>("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber: orderNumber.trim(), email: email.trim() }),
      });
      setDevCode(data.devCode ?? data.code ?? null);
      setFieldErrors({});
      setStep("code");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send a verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const codeError = validateTwoFactorCode(code) ?? undefined;
    setFieldErrors({ code: codeError });
    if (codeError) {
      document.getElementById("track-code")?.focus();
      return;
    }

    setBusy(true);
    try {
      const data = await apiJson<{ orderNumber: string; guestToken: string }>(
        "/api/orders/track/verify",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderNumber: orderNumber.trim(),
            email: email.trim(),
            code: code.trim(),
          }),
        },
      );
      router.push(
        `/orders/${encodeURIComponent(data.orderNumber)}?token=${encodeURIComponent(data.guestToken)}`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Verification failed. Check the code and try again.");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      {step === "details" ? (
        <form onSubmit={requestCode} noValidate className="card space-y-4 p-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Track your order</h2>
            <p className="mt-1 text-sm text-slate-600">
              Enter your order number and the email address used at checkout. We will email you a
              one-time verification code.
            </p>
          </div>
          {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <div>
            <label htmlFor="track-number" className="mb-1 block text-sm font-medium text-slate-700">
              Order number
            </label>
            <input
              id="track-number"
              value={orderNumber}
              onChange={(e) => {
                const value = e.target.value;
                setOrderNumber(value);
                if (fieldErrors.orderNumber) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    orderNumber: validateOrderNumber(value),
                  }));
                }
              }}
              onBlur={() =>
                setFieldErrors((prev) => ({
                  ...prev,
                  orderNumber: validateOrderNumber(orderNumber),
                }))
              }
              aria-invalid={Boolean(fieldErrors.orderNumber)}
              aria-describedby={fieldErrors.orderNumber ? "track-number-error" : undefined}
              placeholder="SK-251226-A1B2C3"
              className={`input font-mono ${fieldErrors.orderNumber ? "input-error" : ""}`}
            />
            {fieldErrors.orderNumber && (
              <p id="track-number-error" className="mt-1 text-xs text-red-600">
                {fieldErrors.orderNumber}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="track-email" className="mb-1 block text-sm font-medium text-slate-700">
              Email address
            </label>
            <input
              id="track-email"
              type="email"
              value={email}
              onChange={(e) => {
                const value = e.target.value;
                setEmail(value);
                if (fieldErrors.email) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    email: validateEmailField(value),
                  }));
                }
              }}
              onBlur={() =>
                setFieldErrors((prev) => ({
                  ...prev,
                  email: validateEmailField(email),
                }))
              }
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "track-email-error" : undefined}
              className={`input ${fieldErrors.email ? "input-error" : ""}`}
            />
            {fieldErrors.email && (
              <p id="track-email-error" className="mt-1 text-xs text-red-600">
                {fieldErrors.email}
              </p>
            )}
          </div>
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? "Sending code..." : "Send verification code"}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyCode} noValidate className="card space-y-4 p-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Enter your code</h2>
            <p className="mt-1 text-sm text-slate-600">
              We sent a verification code to <strong>{email}</strong> for order{" "}
              <strong className="font-mono">{orderNumber.toUpperCase()}</strong>.
            </p>
          </div>
          {devCode && (
            <p className="rounded-lg bg-orange-50 p-3 text-sm text-orange-800">
              Development code: <strong className="font-mono">{devCode}</strong>
            </p>
          )}
          {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <div>
            <label htmlFor="track-code" className="mb-1 block text-sm font-medium text-slate-700">
              Verification code
            </label>
            <input
              id="track-code"
              value={code}
              onChange={(e) => {
                const value = e.target.value;
                setCode(value);
                if (fieldErrors.code) {
                  setFieldErrors({ code: validateTwoFactorCode(value) ?? undefined });
                }
              }}
              onBlur={() => setFieldErrors({ code: validateTwoFactorCode(code) ?? undefined })}
              aria-invalid={Boolean(fieldErrors.code)}
              aria-describedby={fieldErrors.code ? "track-code-error" : undefined}
              inputMode="numeric"
              className={`input font-mono tracking-widest ${fieldErrors.code ? "input-error" : ""}`}
            />
            {fieldErrors.code && (
              <p id="track-code-error" className="mt-1 text-xs text-red-600">
                {fieldErrors.code}
              </p>
            )}
          </div>
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? "Verifying..." : "View my order"}
          </button>
          <button
            type="button"
            onClick={() => {
              setStep("details");
              setCode("");
              setFieldErrors({});
              setError(null);
            }}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            Use a different order or email
          </button>
        </form>
      )}
    </div>
  );
}
