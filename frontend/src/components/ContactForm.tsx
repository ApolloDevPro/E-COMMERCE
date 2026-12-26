"use client";

import { useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";

const CATEGORIES = [
  { value: "QUESTION", label: "General question" },
  { value: "COMPLAINT", label: "Complaint" },
  { value: "FEEDBACK", label: "Feedback" },
  { value: "ORDER_ISSUE", label: "Order issue" },
  { value: "RETURN_REFUND", label: "Return or refund" },
  { value: "OTHER", label: "Other" },
];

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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticketRef, setTicketRef] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await apiJson<{ ticket: { reference: string; id: string } }>(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone: phone || null,
          subject,
          category,
          orderNumber: orderNumber || null,
          message,
        }),
      });
      setTicketRef(data.ticket.reference);
      setSubject("");
      setMessage("");
      setOrderNumber("");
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
    <form onSubmit={submit} className="card space-y-4 p-5">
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
            onChange={(e) => setName(e.target.value)}
            required
            minLength={2}
            className="input"
          />
        </div>
        <div>
          <label htmlFor="contact-email" className="mb-1 block text-sm font-medium text-slate-700">
            Email address
          </label>
          <input
            id="contact-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="input"
          />
        </div>
        <div>
          <label htmlFor="contact-phone" className="mb-1 block text-sm font-medium text-slate-700">
            Phone (optional)
          </label>
          <input
            id="contact-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="input"
          />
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
            onChange={(e) => setSubject(e.target.value)}
            required
            minLength={3}
            className="input"
          />
        </div>
        <div>
          <label htmlFor="contact-order" className="mb-1 block text-sm font-medium text-slate-700">
            Order number (optional)
          </label>
          <input
            id="contact-order"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="SK-251226-A1B2C3"
            className="input"
          />
        </div>
      </div>
      <div>
        <label htmlFor="contact-message" className="mb-1 block text-sm font-medium text-slate-700">
          Message
        </label>
        <textarea
          id="contact-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          required
          minLength={10}
          rows={5}
          className="input"
        />
      </div>
      <button type="submit" disabled={busy} className="btn-primary">
        {busy ? "Sending..." : "Send message"}
      </button>
    </form>
  );
}
