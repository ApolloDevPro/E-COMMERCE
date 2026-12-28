"use client";

import { API_URL, apiFetch } from "@/lib/api";
import PasswordInput from "@/components/PasswordInput";
import {
  isValidEmail,
  normalizePhone,
  validatePasswordStrength,
  validateTwoFactorCode,
} from "@/lib/auth-validation";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";

export type AccountAddress = {
  id: string;
  label: string | null;
  recipientName: string;
  phone: string;
  district: string;
  city: string;
  area: string;
  streetLine: string;
  landmark: string | null;
  deliveryInstructions: string | null;
  isDefault: boolean;
};

export type AccountProfile = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  twoFactorEnabled: boolean;
  roles: string[];
  dateOfBirth: string | null;
  avatarUrl: string | null;
  language: string;
  currency: string;
  marketingConsent: boolean;
  notificationPrefs: Record<string, unknown>;
  privacyPrefs: Record<string, unknown>;
  pendingEmail: string | null;
  pendingPhone: string | null;
  createdAt: string | Date;
  deletionRequestedAt: string | Date | null;
  addresses: AccountAddress[];
};

export type AccountSession = {
  id: string;
  rememberMe: boolean;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string | Date;
  lastSeenAt: string | Date;
  expiresAt: string | Date;
  current: boolean;
};

export type LoginHistoryEntry = {
  id: string;
  method: string;
  success: boolean;
  ipAddress: string | null;
  userAgent: string | null;
  flagged: boolean;
  reason: string | null;
  occurredAt: string | Date;
};

type ApiResult = { ok: boolean; data?: unknown; error?: string };

async function api(url: string, method: string, body?: unknown): Promise<ApiResult> {
  try {
    const res = await apiFetch(url, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return { ok: false, error: json?.error?.message ?? "Something went wrong" };
    }
    return { ok: true, data: json?.data };
  } catch {
    return { ok: false, error: "Network error. Please try again." };
  }
}

function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString();
}

function Notice({ error, message }: { error?: string | null; message?: string | null }) {
  return (
    <>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    </>
  );
}

// ------------------------------------------------------------------ profile

function ProfileSection({
  profile,
  onUpdated,
}: {
  profile: AccountProfile;
  onUpdated: (next: AccountProfile) => void;
}) {
  const [fullName, setFullName] = useState(profile.fullName);
  const [dateOfBirth, setDateOfBirth] = useState(profile.dateOfBirth ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setError("Enter your full name (at least 2 characters).");
      return;
    }
    if (trimmedName.length > 120) {
      setError("Full name must be at most 120 characters.");
      return;
    }
    if (dateOfBirth) {
      const dob = new Date(dateOfBirth);
      if (Number.isNaN(dob.getTime()) || dob > new Date()) {
        setError("Enter a valid date of birth that is not in the future.");
        return;
      }
    }
    const trimmedAvatar = avatarUrl.trim();
    if (trimmedAvatar && !/^https?:\/\/\S+$/i.test(trimmedAvatar)) {
      setError("Avatar URL must start with http:// or https://.");
      return;
    }
    setBusy(true);
    const result = await api("/api/me", "PATCH", {
      fullName: trimmedName,
      dateOfBirth,
      avatarUrl: trimmedAvatar,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? null);
      return;
    }
    onUpdated(result.data as AccountProfile);
    setMessage("Profile updated.");
  }

  return (
    <section className="card p-5">
      <h2 className="text-lg font-bold text-slate-900">Personal information</h2>
      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="acc-fullName" className="label">Full name</label>
            <input
              id="acc-fullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              className="input"
            />
          </div>
          <div>
            <label htmlFor="acc-dob" className="label">Date of birth</label>
            <input
              id="acc-dob"
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="input"
            />
          </div>
        </div>
        <div>
          <label htmlFor="acc-avatar" className="label">Avatar image URL</label>
          <input
            id="acc-avatar"
            type="url"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            className="input"
            placeholder="https://..."
          />
        </div>
        <Notice error={error} message={message} />
        <button type="submit" disabled={busy} className="btn-primary">
          {busy ? "Saving..." : "Save changes"}
        </button>
      </form>

      <dl className="mt-6 grid gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-slate-500">Email</dt>
          <dd className="font-medium text-slate-800">
            {profile.email ?? "Not set"}{" "}
            {profile.email && (
              <span className={`badge ml-1 ${profile.emailVerified ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                {profile.emailVerified ? "Verified" : "Unverified"}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Phone</dt>
          <dd className="font-medium text-slate-800">
            {profile.phone ?? "Not set"}{" "}
            {profile.phone && (
              <span className={`badge ml-1 ${profile.phoneVerified ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                {profile.phoneVerified ? "Verified" : "Unverified"}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Account status</dt>
          <dd className="font-medium text-slate-800">{profile.status.replaceAll("_", " ")}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Member since</dt>
          <dd className="font-medium text-slate-800">{formatDateTime(profile.createdAt)}</dd>
        </div>
      </dl>
    </section>
  );
}

// ------------------------------------------------------------------ addresses

type AddressForm = {
  label: string;
  recipientName: string;
  phone: string;
  district: string;
  city: string;
  area: string;
  streetLine: string;
  landmark: string;
  deliveryInstructions: string;
  isDefault: boolean;
};

const emptyAddress: AddressForm = {
  label: "",
  recipientName: "",
  phone: "",
  district: "",
  city: "",
  area: "",
  streetLine: "",
  landmark: "",
  deliveryInstructions: "",
  isDefault: false,
};

function toForm(a: AccountAddress): AddressForm {
  return {
    label: a.label ?? "",
    recipientName: a.recipientName,
    phone: a.phone,
    district: a.district,
    city: a.city,
    area: a.area,
    streetLine: a.streetLine,
    landmark: a.landmark ?? "",
    deliveryInstructions: a.deliveryInstructions ?? "",
    isDefault: a.isDefault,
  };
}

function AddressFields({
  form,
  onChange,
  idPrefix,
}: {
  form: AddressForm;
  onChange: (next: AddressForm) => void;
  idPrefix: string;
}) {
  const set = (key: keyof AddressForm, value: string | boolean) =>
    onChange({ ...form, [key]: value });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor={`${idPrefix}-label`} className="label">Label (optional)</label>
        <input id={`${idPrefix}-label`} value={form.label} onChange={(e) => set("label", e.target.value)} className="input" placeholder="Home, Office..." />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-recipient`} className="label">Recipient name</label>
        <input id={`${idPrefix}-recipient`} value={form.recipientName} onChange={(e) => set("recipientName", e.target.value)} required className="input" />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-phone`} className="label">Phone number</label>
        <input id={`${idPrefix}-phone`} value={form.phone} onChange={(e) => set("phone", e.target.value)} required className="input" placeholder="07XXXXXXXX" />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-district`} className="label">District</label>
        <input id={`${idPrefix}-district`} value={form.district} onChange={(e) => set("district", e.target.value)} required className="input" placeholder="e.g. Kampala" />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-city`} className="label">City / town</label>
        <input id={`${idPrefix}-city`} value={form.city} onChange={(e) => set("city", e.target.value)} required className="input" />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-area`} className="label">Area / neighbourhood</label>
        <input id={`${idPrefix}-area`} value={form.area} onChange={(e) => set("area", e.target.value)} required className="input" />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-street`} className="label">Street / house details</label>
        <input id={`${idPrefix}-street`} value={form.streetLine} onChange={(e) => set("streetLine", e.target.value)} required className="input" />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-landmark`} className="label">Landmark (optional)</label>
        <input id={`${idPrefix}-landmark`} value={form.landmark} onChange={(e) => set("landmark", e.target.value)} className="input" />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-instructions`} className="label">Delivery instructions (optional)</label>
        <input id={`${idPrefix}-instructions`} value={form.deliveryInstructions} onChange={(e) => set("deliveryInstructions", e.target.value)} className="input" />
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-600 sm:col-span-2">
        <input type="checkbox" checked={form.isDefault} onChange={(e) => set("isDefault", e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
        Use as my default delivery address
      </label>
    </div>
  );
}

function AddressSection({
  initial,
  onCountChange,
}: {
  initial: AccountAddress[];
  onCountChange?: (count: number) => void;
}) {
  const router = useRouter();
  const [addresses, setAddresses] = useState(initial);
  const [mode, setMode] = useState<"list" | "new" | "edit">("list");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AddressForm>(emptyAddress);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function reload(nextMessage?: string) {
    const res = await apiFetch("/api/me/addresses");
    const json = await res.json();
    if (res.ok) {
      setAddresses(json.data as AccountAddress[]);
      onCountChange?.(json.data.length);
    }
    if (nextMessage) setMessage(nextMessage);
    router.refresh();
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (form.recipientName.trim().length < 2) {
      setError("Enter the recipient's full name (at least 2 characters).");
      return;
    }
    const ph = form.phone.trim();
    if (!ph || ph.length < 7 || ph.length > 24 || !normalizePhone(ph)) {
      setError("Enter a valid phone number (e.g. 07XXXXXXXX).");
      return;
    }
    if (form.district.trim().length < 2) {
      setError("Enter the district.");
      return;
    }
    if (form.city.trim().length < 2) {
      setError("Enter the town or city.");
      return;
    }
    if (form.area.trim().length < 2) {
      setError("Enter the area or neighbourhood.");
      return;
    }
    if (form.streetLine.trim().length < 3) {
      setError("Enter the street address.");
      return;
    }
    setBusy(true);
    const payload = {
      ...form,
      recipientName: form.recipientName.trim(),
      phone: ph,
      district: form.district.trim(),
      city: form.city.trim(),
      area: form.area.trim(),
      streetLine: form.streetLine.trim(),
      label: form.label.trim() || null,
      landmark: form.landmark.trim() || null,
      deliveryInstructions: form.deliveryInstructions.trim() || null,
    };
    const result =
      mode === "edit" && editingId
        ? await api(`/api/me/addresses/${editingId}`, "PATCH", payload)
        : await api("/api/me/addresses", "POST", payload);
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? null);
      return;
    }
    setMode("list");
    setEditingId(null);
    setForm(emptyAddress);
    await reload(mode === "edit" ? "Address updated." : "Address added.");
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this address?")) return;
    setError(null);
    setMessage(null);
    const result = await api(`/api/me/addresses/${id}`, "DELETE");
    if (!result.ok) {
      setError(result.error ?? null);
      return;
    }
    await reload("Address deleted.");
  }

  async function makeDefault(id: string) {
    setError(null);
    setMessage(null);
    const result = await api(`/api/me/addresses/${id}`, "POST");
    if (!result.ok) {
      setError(result.error ?? null);
      return;
    }
    await reload("Default address updated.");
  }

  if (mode !== "list") {
    return (
      <section className="card p-5">
        <h2 className="text-lg font-bold text-slate-900">
          {mode === "edit" ? "Edit address" : "Add a new address"}
        </h2>
        <form onSubmit={save} noValidate className="mt-4 space-y-4">
          <AddressFields form={form} onChange={setForm} idPrefix="addr" />
          <Notice error={error} message={message} />
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="btn-primary">
              {busy ? "Saving..." : "Save address"}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("list");
                setEditingId(null);
                setForm(emptyAddress);
                setError(null);
              }}
              className="btn-secondary"
            >
              Cancel
            </button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-slate-900">Delivery addresses</h2>
        <button
          type="button"
          onClick={() => {
            setForm(emptyAddress);
            setEditingId(null);
            setMode("new");
            setError(null);
            setMessage(null);
          }}
          className="btn-primary"
        >
          Add new address
        </button>
      </div>
      <Notice error={error} message={message} />
      {addresses.length === 0 ? (
        <div className="card p-8 text-center text-sm text-slate-500">
          You have not saved any delivery addresses yet.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {addresses.map((address) => (
            <article key={address.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold text-slate-900">
                  {address.label || "Address"}
                  {address.isDefault && (
                    <span className="badge ml-2 bg-orange-100 text-orange-700">Default</span>
                  )}
                </h3>
              </div>
              <p className="mt-1 text-sm text-slate-700">{address.recipientName} · {address.phone}</p>
              <p className="mt-1 text-sm text-slate-600">
                {address.streetLine}, {address.area}, {address.city}, {address.district}
              </p>
              {address.landmark && <p className="text-xs text-slate-500">Landmark: {address.landmark}</p>}
              {address.deliveryInstructions && (
                <p className="text-xs text-slate-500">Instructions: {address.deliveryInstructions}</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setForm(toForm(address));
                    setEditingId(address.id);
                    setMode("edit");
                    setError(null);
                    setMessage(null);
                  }}
                  className="btn-secondary px-3 py-1 text-xs"
                >
                  Edit
                </button>
                {!address.isDefault && (
                  <button
                    type="button"
                    onClick={() => makeDefault(address.id)}
                    className="btn-secondary px-3 py-1 text-xs"
                  >
                    Set as default
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => remove(address.id)}
                  className="px-2 py-1 text-xs font-medium text-red-600 hover:text-red-700"
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ security

function SecuritySection({
  profile,
  sessions: initialSessions,
  history: initialHistory,
  onProfileUpdated,
}: {
  profile: AccountProfile;
  sessions: AccountSession[];
  history: LoginHistoryEntry[];
  onProfileUpdated: (next: AccountProfile) => void;
}) {
  const router = useRouter();
  const [sessions, setSessions] = useState(initialSessions);
  const [history] = useState(initialHistory);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);

  const [twoFactorPassword, setTwoFactorPassword] = useState("");
  const [twoFactorBusy, setTwoFactorBusy] = useState(false);
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);
  const [twoFactorMessage, setTwoFactorMessage] = useState<string | null>(null);

  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [contactPassword, setContactPassword] = useState("");
  const [contactBusy, setContactBusy] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactResult, setContactResult] = useState<
    Array<{ channel: string; identifier: string; devCode?: string }>
  >([]);
  const [contactMessage, setContactMessage] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyBusy, setVerifyBusy] = useState(false);

  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);

  async function submitPassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordMessage(null);
    if (!currentPassword) {
      setPasswordError("Enter your current password.");
      return;
    }
    const problems = validatePasswordStrength(newPassword, {
      email: profile.email,
      phone: profile.phone,
      fullName: profile.fullName,
    });
    if (problems.length > 0) {
      setPasswordError(problems[0]);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }
    setPasswordBusy(true);
    const result = await api("/api/me/password", "POST", {
      currentPassword,
      newPassword,
      confirmPassword,
    });
    setPasswordBusy(false);
    if (!result.ok) {
      setPasswordError(result.error ?? null);
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordMessage((result.data as { message?: string })?.message ?? "Password updated.");
    const res = await apiFetch("/api/me/sessions");
    if (res.ok) {
      const json = await res.json();
      setSessions(json.data as AccountSession[]);
    }
  }

  async function toggleTwoFactor(event: FormEvent) {
    event.preventDefault();
    setTwoFactorError(null);
    setTwoFactorMessage(null);
    if (!twoFactorPassword) {
      setTwoFactorError("Enter your password to confirm this change.");
      return;
    }
    setTwoFactorBusy(true);
    const result = await api("/api/me/two-factor", "POST", {
      enabled: !profile.twoFactorEnabled,
      password: twoFactorPassword,
    });
    setTwoFactorBusy(false);
    if (!result.ok) {
      setTwoFactorError(result.error ?? null);
      return;
    }
    setTwoFactorPassword("");
    const data = result.data as { user: AccountProfile };
    onProfileUpdated({ ...profile, ...data.user });
    setTwoFactorMessage(
      profile.twoFactorEnabled
        ? "Two-factor authentication disabled."
        : "Two-factor authentication enabled. You will receive a code at each sign-in.",
    );
  }

  async function submitContact(event: FormEvent) {
    event.preventDefault();
    setContactError(null);
    setContactMessage(null);
    setContactResult([]);
    const em = newEmail.trim();
    const ph = newPhone.trim();
    if (!em && !ph) {
      setContactError("Enter a new email address or phone number.");
      return;
    }
    if (em && !isValidEmail(em)) {
      setContactError("Enter a valid email address.");
      return;
    }
    if (ph && (ph.length < 7 || ph.length > 24 || !normalizePhone(ph))) {
      setContactError("Enter a valid phone number (e.g. 07XXXXXXXX).");
      return;
    }
    if (!contactPassword) {
      setContactError("Enter your current password to confirm this change.");
      return;
    }
    setContactBusy(true);
    const result = await api("/api/me/contact", "POST", {
      password: contactPassword,
      newEmail: em,
      newPhone: ph,
    });
    setContactBusy(false);
    if (!result.ok) {
      setContactError(result.error ?? null);
      return;
    }
    const data = result.data as { verifications: Array<{ channel: string; identifier: string; devCode?: string }> };
    setContactResult(data.verifications ?? []);
    setContactMessage("Enter the verification code sent to your new contact to finish the change.");
  }

  async function verifyContactChange(event: FormEvent) {
    event.preventDefault();
    setContactError(null);
    const codeErr = validateTwoFactorCode(verifyCode);
    if (codeErr) {
      setContactError(codeErr);
      return;
    }
    setVerifyBusy(true);
    const entry = contactResult[0];
    if (!entry) {
      setVerifyBusy(false);
      return;
    }
    const result = await api("/api/auth/verify", "POST", {
      identifier: entry.identifier,
      code: verifyCode.trim(),
    });
    setVerifyBusy(false);
    if (!result.ok) {
      setContactError(result.error ?? null);
      return;
    }
    setContactResult([]);
    setNewEmail("");
    setNewPhone("");
    setContactPassword("");
    setVerifyCode("");
    setContactMessage("Contact updated. Sign in again if required.");
    router.refresh();
  }

  async function revokeSession(id: string, current: boolean) {
    setSessionError(null);
    setSessionMessage(null);
    if (current && !window.confirm("Sign out of this device now?")) return;
    const result = await api(`/api/me/sessions/${id}`, "DELETE");
    if (!result.ok) {
      setSessionError(result.error ?? null);
      return;
    }
    if (current) {
      router.push("/login");
      router.refresh();
      return;
    }
    setSessionMessage("Session signed out.");
    const res = await apiFetch("/api/me/sessions");
    if (res.ok) {
      const json = await res.json();
      setSessions(json.data as AccountSession[]);
    }
  }

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <h2 className="text-lg font-bold text-slate-900">Change password</h2>
        <form onSubmit={submitPassword} noValidate className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="cur-pass" className="label">Current password</label>
            <PasswordInput id="cur-pass" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required className="input" />
          </div>
          <div>
            <label htmlFor="new-pass" className="label">New password</label>
            <PasswordInput id="new-pass" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required className="input" />
          </div>
          <div>
            <label htmlFor="conf-pass" className="label">Confirm new password</label>
            <PasswordInput id="conf-pass" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required className="input" />
          </div>
          <div className="sm:col-span-3">
            <Notice error={passwordError} message={passwordMessage} />
            <button type="submit" disabled={passwordBusy} className="btn-primary mt-3">
              {passwordBusy ? "Updating..." : "Update password"}
            </button>
          </div>
        </form>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-bold text-slate-900">Two-factor authentication</h2>
        <p className="mt-1 text-sm text-slate-600">
          Status:{" "}
          <span className={`font-semibold ${profile.twoFactorEnabled ? "text-emerald-700" : "text-slate-700"}`}>
            {profile.twoFactorEnabled ? "Enabled" : "Disabled"}
          </span>
          . When enabled, signing in requires a one-time code sent to your verified email or phone.
        </p>
        <form onSubmit={toggleTwoFactor} noValidate className="mt-3 flex flex-wrap items-end gap-3">
          <div className="w-full max-w-xs">
            <label htmlFor="2fa-pass" className="label">Confirm with your password</label>
            <PasswordInput id="2fa-pass" autoComplete="current-password" value={twoFactorPassword} onChange={(e) => setTwoFactorPassword(e.target.value)} required className="input" />
          </div>
          <button type="submit" disabled={twoFactorBusy} className={profile.twoFactorEnabled ? "btn-secondary" : "btn-primary"}>
            {twoFactorBusy ? "Please wait..." : profile.twoFactorEnabled ? "Disable two-factor" : "Enable two-factor"}
          </button>
        </form>
        <div className="mt-3">
          <Notice error={twoFactorError} message={twoFactorMessage} />
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-bold text-slate-900">Change email or phone</h2>
        <p className="mt-1 text-sm text-slate-600">
          We will send a verification code to the new contact before it replaces your current one.
          {profile.pendingEmail && <span className="block text-amber-700">Pending email: {profile.pendingEmail}</span>}
          {profile.pendingPhone && <span className="block text-amber-700">Pending phone: {profile.pendingPhone}</span>}
        </p>
        {contactResult.length === 0 ? (
          <form onSubmit={submitContact} noValidate className="mt-3 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="new-email" className="label">New email (optional)</label>
                <input id="new-email" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className="input" placeholder="new@example.com" />
              </div>
              <div>
                <label htmlFor="new-phone" className="label">New phone (optional)</label>
                <input id="new-phone" type="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} className="input" placeholder="07XXXXXXXX" />
              </div>
            </div>
            <div className="max-w-xs">
              <label htmlFor="contact-pass" className="label">Current password</label>
              <PasswordInput id="contact-pass" autoComplete="current-password" value={contactPassword} onChange={(e) => setContactPassword(e.target.value)} required className="input" />
            </div>
            <Notice error={contactError} message={contactMessage} />
            <button type="submit" disabled={contactBusy} className="btn-primary">
              {contactBusy ? "Sending..." : "Send verification code"}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyContactChange} noValidate className="mt-3 space-y-3">
            <Notice error={contactError} message={contactMessage} />
            {contactResult.map((entry) => (
              <div key={entry.identifier} className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                Code sent to {entry.channel}: <strong>{entry.identifier}</strong>
                {entry.devCode && (
                  <span className="block text-xs text-slate-500">Development code: <strong>{entry.devCode}</strong></span>
                )}
              </div>
            ))}
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="change-code" className="label">Verification code</label>
                <input id="change-code" value={verifyCode} onChange={(e) => setVerifyCode(e.target.value)} required className="input" />
              </div>
              <button type="submit" disabled={verifyBusy} className="btn-primary">
                {verifyBusy ? "Verifying..." : "Verify change"}
              </button>
              <button type="button" onClick={() => { setContactResult([]); setContactMessage(null); setContactError(null); }} className="btn-secondary">
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-bold text-slate-900">Active sessions</h2>
        <Notice error={sessionError} message={sessionMessage} />
        <ul className="mt-3 divide-y divide-slate-100">
          {sessions.map((session) => (
            <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-slate-800">
                  {session.current && <span className="badge mr-2 bg-emerald-100 text-emerald-700">This device</span>}
                  {session.userAgent ? session.userAgent.slice(0, 80) : "Unknown device"}
                </p>
                <p className="text-xs text-slate-500">
                  IP {session.ipAddress ?? "unknown"} · Last seen {formatDateTime(session.lastSeenAt)} · Expires {formatDateTime(session.expiresAt)}
                </p>
              </div>
              <button type="button" onClick={() => revokeSession(session.id, session.current)} className="btn-secondary px-3 py-1 text-xs">
                {session.current ? "Sign out" : "Revoke"}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-bold text-slate-900">Recent login activity</h2>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No login activity recorded.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">When</th>
                  <th className="py-2 pr-3 font-medium">Method</th>
                  <th className="py-2 pr-3 font-medium">Result</th>
                  <th className="py-2 pr-3 font-medium">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((entry) => (
                  <tr key={entry.id} className="text-slate-700">
                    <td className="py-2 pr-3">{formatDateTime(entry.occurredAt)}</td>
                    <td className="py-2 pr-3">{entry.method}</td>
                    <td className="py-2 pr-3">
                      <span className={entry.success ? "text-emerald-700" : "text-red-700"}>
                        {entry.success ? "Success" : entry.reason ?? "Failed"}
                      </span>
                      {entry.flagged && <span className="badge ml-1 bg-amber-100 text-amber-800">flagged</span>}
                    </td>
                    <td className="py-2 pr-3">{entry.ipAddress ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ preferences

type NotificationPrefs = {
  email?: { orderUpdates?: boolean; promotions?: boolean; wishlistAlerts?: boolean; security?: boolean };
  sms?: { orderUpdates?: boolean; promotions?: boolean; wishlistAlerts?: boolean };
};
type PrivacyPrefs = {
  personalisedAds?: boolean;
  personalisedRecommendations?: boolean;
  profileVisible?: boolean;
};

function Check({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm text-slate-700">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="h-4 w-4 rounded border-slate-300"
      />
      {label}
    </label>
  );
}

function PreferencesSection({
  profile,
  onUpdated,
}: {
  profile: AccountProfile;
  onUpdated: (next: AccountProfile) => void;
}) {
  const notif = profile.notificationPrefs as NotificationPrefs;
  const privacy = profile.privacyPrefs as PrivacyPrefs;
  const [language, setLanguage] = useState(profile.language);
  const [currency, setCurrency] = useState(profile.currency);
  const [marketingConsent, setMarketingConsent] = useState(profile.marketingConsent);
  const [prefs, setPrefs] = useState({
    emailOrderUpdates: notif.email?.orderUpdates ?? true,
    emailPromotions: notif.email?.promotions ?? false,
    emailWishlistAlerts: notif.email?.wishlistAlerts ?? true,
    emailSecurity: notif.email?.security ?? true,
    smsOrderUpdates: notif.sms?.orderUpdates ?? true,
    smsPromotions: notif.sms?.promotions ?? false,
    smsWishlistAlerts: notif.sms?.wishlistAlerts ?? false,
    personalisedAds: privacy.personalisedAds ?? false,
    personalisedRecommendations: privacy.personalisedRecommendations ?? true,
    profileVisible: privacy.profileVisible ?? false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function toggle(key: keyof typeof prefs) {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    const result = await api("/api/me/preferences", "PATCH", {
      language,
      currency,
      marketingConsent,
      notificationPrefs: {
        email: {
          orderUpdates: prefs.emailOrderUpdates,
          promotions: prefs.emailPromotions,
          wishlistAlerts: prefs.emailWishlistAlerts,
          security: prefs.emailSecurity,
        },
        sms: {
          orderUpdates: prefs.smsOrderUpdates,
          promotions: prefs.smsPromotions,
          wishlistAlerts: prefs.smsWishlistAlerts,
        },
      },
      privacyPrefs: {
        personalisedAds: prefs.personalisedAds,
        personalisedRecommendations: prefs.personalisedRecommendations,
        profileVisible: prefs.profileVisible,
      },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? null);
      return;
    }
    onUpdated(result.data as AccountProfile);
    setMessage("Preferences saved.");
  }

  return (
    <section className="card p-5" id="notifications">
      <h2 className="text-lg font-bold text-slate-900">Preferences &amp; notifications</h2>
      <form onSubmit={save} className="mt-4 space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pref-lang" className="label">Language</label>
            <select id="pref-lang" value={language} onChange={(e) => setLanguage(e.target.value)} className="input">
              <option value="en">English</option>
              <option value="lg">Luganda</option>
              <option value="sw">Kiswahili</option>
              <option value="fr">Français</option>
            </select>
          </div>
          <div>
            <label htmlFor="pref-curr" className="label">Currency</label>
            <select id="pref-curr" value={currency} onChange={(e) => setCurrency(e.target.value)} className="input">
              <option value="UGX">UGX — Ugandan Shilling</option>
              <option value="USD">USD — US Dollar</option>
              <option value="KES">KES — Kenyan Shilling</option>
            </select>
          </div>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-slate-800">Email notifications</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <Check id="em-orders" label="Order updates" checked={prefs.emailOrderUpdates} onChange={() => toggle("emailOrderUpdates")} />
            <Check id="em-promos" label="Promotions & offers" checked={prefs.emailPromotions} onChange={() => toggle("emailPromotions")} />
            <Check id="em-wish" label="Wishlist price alerts" checked={prefs.emailWishlistAlerts} onChange={() => toggle("emailWishlistAlerts")} />
            <Check id="em-sec" label="Security alerts" checked={prefs.emailSecurity} onChange={() => toggle("emailSecurity")} />
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-slate-800">SMS notifications</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <Check id="sms-orders" label="Order updates" checked={prefs.smsOrderUpdates} onChange={() => toggle("smsOrderUpdates")} />
            <Check id="sms-promos" label="Promotions & offers" checked={prefs.smsPromotions} onChange={() => toggle("smsPromotions")} />
            <Check id="sms-wish" label="Wishlist price alerts" checked={prefs.smsWishlistAlerts} onChange={() => toggle("smsWishlistAlerts")} />
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-slate-800">Marketing consent</legend>
          <Check id="marketing" label="I agree to receive marketing communications from ShopKart" checked={marketingConsent} onChange={() => setMarketingConsent((v) => !v)} />
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-slate-800">Privacy</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <Check id="priv-ads" label="Personalised advertising" checked={prefs.personalisedAds} onChange={() => toggle("personalisedAds")} />
            <Check id="priv-recs" label="Personalised recommendations" checked={prefs.personalisedRecommendations} onChange={() => toggle("personalisedRecommendations")} />
            <Check id="priv-visible" label="Make my wishlists discoverable" checked={prefs.profileVisible} onChange={() => toggle("profileVisible")} />
          </div>
        </fieldset>

        <Notice error={error} message={message} />
        <button type="submit" disabled={busy} className="btn-primary">
          {busy ? "Saving..." : "Save preferences"}
        </button>
      </form>
    </section>
  );
}

// ------------------------------------------------------------------ data & privacy

function DataSection({ profile }: { profile: AccountProfile }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function requestDeletion() {
    if (!window.confirm("Request deletion of your ShopKart account? You will be signed out immediately.")) return;
    setBusy(true);
    setError(null);
    const result = await api("/api/me/deletion-request", "POST");
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? null);
      return;
    }
    window.alert((result.data as { message?: string })?.message ?? "Deletion request received.");
    router.push("/");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <h2 className="text-lg font-bold text-slate-900">Download your data</h2>
        <p className="mt-1 text-sm text-slate-600">
          Download a JSON copy of your profile, addresses, wishlists, consents and recent login
          history.
        </p>
        <a href={`${API_URL}/api/me/export`} className="btn-primary mt-3 inline-flex">
          Export my data
        </a>
      </section>

      <section className="card border-red-200 p-5">
        <h2 className="text-lg font-bold text-red-700">Delete account</h2>
        <p className="mt-1 text-sm text-slate-600">
          Request deletion of your account and personal data. Records that ShopKart is legally
          required to retain (such as financial records) will be kept securely for the required
          period.
        </p>
        {profile.deletionRequestedAt && (
          <p className="mt-2 text-sm text-amber-700">
            Deletion requested on {formatDateTime(profile.deletionRequestedAt)}.
          </p>
        )}
        <Notice error={error} />
        <button type="button" onClick={requestDeletion} disabled={busy} className="btn-danger mt-3">
          {busy ? "Submitting..." : "Request account deletion"}
        </button>
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ shell

const tabs = [
  { id: "profile", label: "Profile" },
  { id: "addresses", label: "Addresses" },
  { id: "security", label: "Security & login" },
  { id: "preferences", label: "Preferences" },
  { id: "data", label: "Data & privacy" },
] as const;

type TabId = (typeof tabs)[number]["id"];

export default function AccountClient({
  profile: initialProfile,
  sessions,
  history,
}: {
  profile: AccountProfile;
  sessions: AccountSession[];
  history: LoginHistoryEntry[];
}) {
  const [profile, setProfile] = useState(initialProfile);
  const [selectedTab, setSelectedTab] = useState<TabId | null>(null);
  const hash = useSyncExternalStore(
    (onChange) => {
      window.addEventListener("hashchange", onChange);
      return () => window.removeEventListener("hashchange", onChange);
    },
    () => window.location.hash,
    () => "",
  );
  const tab: TabId = selectedTab ?? (hash === "#notifications" ? "preferences" : "profile");
  const setTab = setSelectedTab;

  let content: ReactNode;
  if (tab === "profile") {
    content = <ProfileSection profile={profile} onUpdated={setProfile} />;
  } else if (tab === "addresses") {
    content = <AddressSection initial={profile.addresses} />;
  } else if (tab === "security") {
    content = (
      <SecuritySection
        profile={profile}
        sessions={sessions}
        history={history}
        onProfileUpdated={setProfile}
      />
    );
  } else if (tab === "preferences") {
    content = <PreferencesSection profile={profile} onUpdated={setProfile} />;
  } else {
    content = <DataSection profile={profile} />;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-4">
      <aside>
        <nav className="card flex gap-1 overflow-x-auto p-2 lg:flex-col">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm ${
                tab === item.id
                  ? "bg-orange-50 font-semibold text-orange-700"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="card mt-4 hidden p-4 text-sm lg:block">
          <p className="font-semibold text-slate-900">{profile.fullName}</p>
          <p className="mt-1 text-xs text-slate-500">{profile.email ?? profile.phone}</p>
          <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs">
            <a href="/seller" className="block font-semibold text-orange-600 hover:text-orange-700">
              Seller portal
            </a>
            {profile.roles.includes("RIDER") && (
              <a href="/rider" className="block font-semibold text-slate-600 hover:text-orange-600">
                Rider portal
              </a>
            )}
          </div>
        </div>
      </aside>
      <div className="space-y-6 lg:col-span-3">{content}</div>
    </div>
  );
}
