"use client";

import { apiJson } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Banner, Field, FormError, SubmitButton, errMessage } from "./ui";
import type { PayoutAccount } from "./types";

type ProvidersResponse = {
  account: PayoutAccount | null;
  providers: Array<{ value: string; label: string }>;
};

type ChangeResponse = {
  account: PayoutAccount;
  otpSentTo: string;
  channel: "email" | "phone";
  expiresAt: string;
  devCode?: string;
  devToken?: string;
};

const DEFAULT_PROVIDERS = [
  { value: "MTN_MOBILE_MONEY", label: "MTN Mobile Money" },
  { value: "AIRTEL_MONEY", label: "Airtel Money" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
];

export default function SellerPayoutAccount() {
  const [account, setAccount] = useState<PayoutAccount | null>(null);
  const [providers, setProviders] = useState(DEFAULT_PROVIDERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    provider: "MTN_MOBILE_MONEY",
    accountName: "",
    accountNumber: "",
    branchName: "",
  });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [otp, setOtp] = useState<{ sentTo: string; channel: string; devCode?: string } | null>(
    null,
  );
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiJson<ProvidersResponse>("/api/seller/payout-account");
      setAccount(data.account);
      if (data.providers.length > 0) setProviders(data.providers);
      if (data.account) {
        const source = data.account.pendingChange ?? data.account;
        setForm({
          provider: source.provider,
          accountName: source.accountName,
          accountNumber: source.accountNumber,
          branchName: source.branchName ?? "",
        });
        setEditing(!data.account.verified || Boolean(data.account.pendingChange));
      }
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitForm(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      const result = await apiJson<ChangeResponse>("/api/seller/payout-account", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: form.provider,
          accountName: form.accountName,
          accountNumber: form.accountNumber,
          branchName: form.branchName.trim() || null,
        }),
      });
      setAccount(result.account);
      setOtp({
        sentTo: result.otpSentTo,
        channel: result.channel,
        devCode: result.devCode,
      });
      setCode("");
      setVerifyError(null);
      setNotice(
        `Verification code sent to ${result.otpSentTo}. Enter it below to ${account?.verified ? "confirm the change" : "verify the account"}.`,
      );
    } catch (err) {
      setFormError(errMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    setVerifying(true);
    setVerifyError(null);
    setNotice(null);
    try {
      const updated = await apiJson<PayoutAccount>("/api/seller/payout-account/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      setAccount(updated);
      setOtp(null);
      setCode("");
      setEditing(false);
      setNotice("Payout account verified. You can now request payouts.");
    } catch (err) {
      setVerifyError(errMessage(err));
    } finally {
      setVerifying(false);
    }
  }

  if (loading && !account) {
    return <p className="text-sm text-slate-500">Loading payout account…</p>;
  }
  if (error && !account) {
    return <Banner tone="error">{error}</Banner>;
  }

  const needsVerification = Boolean(account && (!account.verified || account.pendingChange));
  const showForm = !account || editing || needsVerification;

  return (
    <div className="space-y-6">
      {error && <Banner tone="error">{error}</Banner>}
      {notice && <Banner tone="success">{notice}</Banner>}

      {account && (
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Payout account</h2>
            <span
              className={`badge ${
                account.verified
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {account.verified ? "Verified" : "Unverified"}
            </span>
          </div>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">Provider</dt>
              <dd className="font-medium text-slate-900">{account.providerLabel}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Account name</dt>
              <dd className="font-medium text-slate-900">{account.accountName}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Account number</dt>
              <dd className="font-medium text-slate-900">{account.accountNumber}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Branch</dt>
              <dd className="text-slate-800">{account.branchName || "—"}</dd>
            </div>
            {account.verifiedAt && (
              <div>
                <dt className="text-xs text-slate-500">Verified</dt>
                <dd className="text-slate-800">{formatDate(account.verifiedAt)}</dd>
              </div>
            )}
          </dl>
          {account.pendingChange && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <p className="font-semibold">Pending change awaiting verification</p>
              <p className="mt-1 text-xs">
                {account.pendingChange.provider.replaceAll("_", " ").toLowerCase()} ·{" "}
                {account.pendingChange.accountName} · {account.pendingChange.accountNumber}
              </p>
            </div>
          )}
          {account.verified && !account.pendingChange && !editing && (
            <button
              type="button"
              className="btn-secondary mt-4"
              onClick={() => setEditing(true)}
            >
              Change payout account
            </button>
          )}
        </section>
      )}

      {needsVerification && (
        <section className="card p-5">
          <h2 className="text-sm font-bold text-slate-900">Verify your payout account</h2>
          {otp ? (
            <p className="mt-1 text-xs text-slate-500">
              We sent a {otp.channel === "email" ? "email" : "SMS"} code to {otp.sentTo}.
              {otp.devCode ? ` Development code: ${otp.devCode}` : ""}
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500">
              Request a new verification code below to confirm this payout account.
            </p>
          )}
          <form onSubmit={verify} className="mt-3 flex flex-wrap items-end gap-3">
            <Field label="Verification code" className="min-w-44">
              <input
                className="input tracking-[0.3em]"
                inputMode="numeric"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                maxLength={10}
                required
              />
            </Field>
            <SubmitButton busy={verifying}>Verify account</SubmitButton>
          </form>
          <FormError message={verifyError} />
        </section>
      )}

      {showForm && (
        <form onSubmit={submitForm} className="card space-y-4 p-5">
          <h2 className="text-sm font-bold text-slate-900">
            {account ? (account.verified ? "Change payout account" : "Resend verification") : "Set up your payout account"}
          </h2>
          <p className="text-xs text-slate-500">
            Payouts are paid to this account after finance approval. Changing a verified account
            requires a one-time code sent to your registered email or phone.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Provider">
              <select
                className="input"
                value={form.provider}
                onChange={(event) => setForm((prev) => ({ ...prev, provider: event.target.value }))}
              >
                {providers.map((provider) => (
                  <option key={provider.value} value={provider.value}>
                    {provider.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Account name">
              <input
                className="input"
                value={form.accountName}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, accountName: event.target.value }))
                }
                required
                minLength={2}
                maxLength={120}
              />
            </Field>
            <Field label="Account number / phone">
              <input
                className="input"
                value={form.accountNumber}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, accountNumber: event.target.value }))
                }
                required
                minLength={5}
                maxLength={40}
              />
            </Field>
            <Field label="Branch (optional, banks)">
              <input
                className="input"
                value={form.branchName}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, branchName: event.target.value }))
                }
                maxLength={120}
              />
            </Field>
          </div>
          <FormError message={formError} />
          <div className="flex flex-wrap gap-2">
            <SubmitButton busy={busy}>
              {account?.verified ? "Send verification code" : "Save and send code"}
            </SubmitButton>
            {account?.verified && editing && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setEditing(false);
                  setFormError(null);
                  const source = account;
                  setForm({
                    provider: source.provider,
                    accountName: source.accountName,
                    accountNumber: source.accountNumber,
                    branchName: source.branchName ?? "",
                  });
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {!account && (
        <p className="text-xs text-slate-500">
          You must have a verified payout account before requesting your first payout.
        </p>
      )}
    </div>
  );
}
