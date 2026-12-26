"use client";

import { useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { isValidEmail, normalizePhone } from "@/lib/auth-validation";

const CATEGORIES = [
  { value: "QUESTION", label: "General question" },
  { value: "COMPLAINT", label: "Complaint" },
  { value: "FEEDBACK", label: "Feedback" },
  { value: "ORDER_ISSUE", label: "Order issue" },
  { value: "RETURN_REFUND", label: "Return or refund" },
  { value: "OTHER", label: "Other" },
];

type ContactErrors = Partial<
  Record<"name" | "email" | "phone" | "subject" | "orderNumber" | "message", string>
>;

export default function ContactForm({
  mode = "public",
  defaultName = "",
  defaultEmail = "",
  onCreated,
}: {
  mode?: "public" | "signedIn";
  defaultName?: string;
  defaultEmail?: string;
  onCreated?: (ticket: { id: string; reference: string }) => void;
}) {
  const endpoint = mode === "signedIn" ? "/api/support/tickets" : "/api/support/contact";
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("QUESTION");
  const [orderNumber, setOrderNumber] = useState("");
  const [message, setMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ContactErrors>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticketRef, setTicketRef] = useState<string | null>(null);

  function validateAll(
    values = { name, email, phone, subject, orderNumber, message },
  ): ContactErrors {
    const errors: ContactErrors = {};
    const n = values.name.trim();
    const em = values.email.trim();
    const ph = values.phone.trim();
    const sub = values.subject.trim();
    const ord = values.orderNumber.trim();
    const msg = values.message.trim();

    if (n.length < 2) errors.name = "Enter your full name (at least 2 characters).";
    else if (n.length > 120) errors.name = "Name must be at most 120 characters.";

    if (!em) errors.email = "Enter your email address.";
    else if (!isValidEmail(em)) errors.email = "Enter a valid email address.";

    if (ph && (ph.length < 7 || ph.length > 30 || !normalizePhone(ph))) {
      errors.phone = "Enter a valid phone number (e.g. 07XXXXXXXX).";
    }

    if (sub.length < 3) errors.subject = "Enter a subject (at least 3 characters).";
    else if (sub.length > 160) errors.subject = "Subject must be at most 160 characters.";

    if (ord && ord.length > 40) errors.orderNumber = "Order number must be at most 40 characters.";

    if (msg.length < 10) errors.message = "Please describe your message in at least 10 characters.";
    else if (msg.length > 4000) errors.message = "Message must be at most 4,000 characters.";

    return errors;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const errors = validateAll();
    setFieldErrors(errors);
    const firstKey = (
      ["name", "email", "phone", "subject", "orderNumber", "message"] as const
    ).find((key) => errors[key]);
    if (firstKey) {
      document.getElementById(firstKey === "orderNumber" ? "contact-order" : `contact-${firstKey}`)?.focus();
      return;
    }

    setBusy(true);
    try {
      const data = await apiJson<{ ticket: { reference: string; id: string } }>(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          subject: subject.trim(),
          category,
          orderNumber: orderNumber.trim() || null,
          message: message.trim(),
        }),
      });
      setTicketRef(data.ticket.reference);
      setSubject("");
      setMessage("");
      setOrderNumber("");
      setFieldErrors({});
      onCreated?.(data.ticket);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send your message. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (ticketRef) {
    return (
      <div className="card p-6">
        <h2 className="text-lg font-bold text-slate-900">Message received</h2>
        <p className="mt-2 text-sm text-slate-600">
          Thanks for reaching out. Your ticket reference is{" "}
          <strong className="font-mono text-slate-900">{ticketRef}</strong>. Our support team will
          reply by email. Signed-in customers can follow replies under Support.
        </p>
        <button
          type="button"
          onClick={() => setTicketRef(null)}
          className="btn-secondary mt-4 text-sm"
        >
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="card space-y-4 p-5">
      <h2 className="text-lg font-bold text-slate-900">Send us a message</h2>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className="mb-1 block text-sm font-medium text-slate-700">
            Full name
          </label>
          <input
            id="contact-name"
            value={name}
            onChange={(e) => {
              const value = e.target.value;
              setName(value);
              if (fieldErrors.name) {
                setFieldErrors((prev) => ({
                  ...prev,
                  name: validateAll({ name: value, email, phone, subject, orderNumber, message }).name,
                }));
              }
            }}
            onBlur={() => setFieldErrors((prev) => ({ ...prev, name: validateAll().name }))}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? "contact-name-error" : undefined}
            className={`input ${fieldErrors.name ? "input-error" : ""}`}
          />
          {fieldErrors.name && (
            <p id="contact-name-error" className="mt-1 text-xs text-red-600">
              {fieldErrors.name}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="contact-email" className="mb-1 block text-sm font-medium text-slate-700">
            Email address
          </label>
          <input
            id="contact-email"
            type="email"
            value={email}
            onChange={(e) => {
              const value = e.target.value;
              setEmail(value);
              if (fieldErrors.email) {
                setFieldErrors((prev) => ({
                  ...prev,
                  email: validateAll({ name, email: value, phone, subject, orderNumber, message }).email,
                }));
              }
            }}
            onBlur={() => setFieldErrors((prev) => ({ ...prev, email: validateAll().email }))}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "contact-email-error" : undefined}
            className={`input ${fieldErrors.email ? "input-error" : ""}`}
          />
          {fieldErrors.email && (
            <p id="contact-email-error" className="mt-1 text-xs text-red-600">
              {fieldErrors.email}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="contact-phone" className="mb-1 block text-sm font-medium text-slate-700">
            Phone (optional)
          </label>
          <input
            id="contact-phone"
            type="tel"
            value={phone}
            onChange={(e) => {
              const value = e.target.value;
              setPhone(value);
              if (fieldErrors.phone) {
                setFieldErrors((prev) => ({
                  ...prev,
                  phone: validateAll({ name, email, phone: value, subject, orderNumber, message }).phone,
                }));
              }
            }}
            onBlur={() => setFieldErrors((prev) => ({ ...prev, phone: validateAll().phone }))}
            aria-invalid={Boolean(fieldErrors.phone)}
            aria-describedby={fieldErrors.phone ? "contact-phone-error" : undefined}
            placeholder="07XXXXXXXX"
            className={`input ${fieldErrors.phone ? "input-error" : ""}`}
          />
          {fieldErrors.phone && (
            <p id="contact-phone-error" className="mt-1 text-xs text-red-600">
              {fieldErrors.phone}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="contact-category" className="mb-1 block text-sm font-medium text-slate-700">
            Topic
          </label>
          <select
            id="contact-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="input"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="contact-subject" className="mb-1 block text-sm font-medium text-slate-700">
            Subject
          </label>
          <input
            id="contact-subject"
            value={subject}
            onChange={(e) => {
              const value = e.target.value;
              setSubject(value);
              if (fieldErrors.subject) {
                setFieldErrors((prev) => ({
                  ...prev,
                  subject: validateAll({ name, email, phone, subject: value, orderNumber, message }).subject,
                }));
              }
            }}
            onBlur={() => setFieldErrors((prev) => ({ ...prev, subject: validateAll().subject }))}
            aria-invalid={Boolean(fieldErrors.subject)}
            aria-describedby={fieldErrors.subject ? "contact-subject-error" : undefined}
            className={`input ${fieldErrors.subject ? "input-error" : ""}`}
          />
          {fieldErrors.subject && (
            <p id="contact-subject-error" className="mt-1 text-xs text-red-600">
              {fieldErrors.subject}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="contact-order" className="mb-1 block text-sm font-medium text-slate-700">
            Order number (optional)
          </label>
          <input
            id="contact-order"
            value={orderNumber}
            onChange={(e) => {
              const value = e.target.value;
              setOrderNumber(value);
              if (fieldErrors.orderNumber) {
                setFieldErrors((prev) => ({
                  ...prev,
                  orderNumber: validateAll({ name, email, phone, subject, orderNumber: value, message }).orderNumber,
                }));
              }
            }}
            onBlur={() =>
              setFieldErrors((prev) => ({ ...prev, orderNumber: validateAll().orderNumber }))
            }
            aria-invalid={Boolean(fieldErrors.orderNumber)}
            aria-describedby={fieldErrors.orderNumber ? "contact-order-error" : undefined}
            placeholder="SK-251226-A1B2C3"
            className={`input ${fieldErrors.orderNumber ? "input-error" : ""}`}
          />
          {fieldErrors.orderNumber && (
            <p id="contact-order-error" className="mt-1 text-xs text-red-600">
              {fieldErrors.orderNumber}
            </p>
          )}
        </div>
      </div>
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label htmlFor="contact-message" className="block text-sm font-medium text-slate-700">
            Message
          </label>
          <span className="text-xs text-slate-400">{message.trim().length}/4000</span>
        </div>
        <textarea
          id="contact-message"
          value={message}
          onChange={(e) => {
            const value = e.target.value;
            setMessage(value);
            if (fieldErrors.message) {
              setFieldErrors((prev) => ({
                ...prev,
                message: validateAll({ name, email, phone, subject, orderNumber, message: value }).message,
              }));
            }
          }}
          onBlur={() => setFieldErrors((prev) => ({ ...prev, message: validateAll().message }))}
          aria-invalid={Boolean(fieldErrors.message)}
          aria-describedby={fieldErrors.message ? "contact-message-error" : undefined}
          rows={5}
          className={`input ${fieldErrors.message ? "input-error" : ""}`}
        />
        {fieldErrors.message && (
          <p id="contact-message-error" className="mt-1 text-xs text-red-600">
            {fieldErrors.message}
          </p>
        )}
      </div>
      <button type="submit" disabled={busy} className="btn-primary">
        {busy ? "Sending..." : "Send message"}
      </button>
    </form>
  );
}
