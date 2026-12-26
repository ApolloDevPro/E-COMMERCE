"use client";

import { useCallback, useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import ContactForm from "@/components/ContactForm";
import { statusBadgeClass, statusLabel, type SupportTicketView } from "@/lib/commerce-types";

export default function SupportClient({
  initialTickets,
  profile,
}: {
  initialTickets: SupportTicketView[];
  profile: { fullName: string; email: string };
}) {
  const [tickets, setTickets] = useState(initialTickets);
  const [selectedId, setSelectedId] = useState<string | null>(initialTickets[0]?.id ?? null);
  const [ticket, setTicket] = useState<SupportTicketView | null>(initialTickets[0] ?? null);
  const [showNew, setShowNew] = useState(false);
  const [reply, setReply] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const refreshList = useCallback(async () => {
    try {
      const data = await apiJson<SupportTicketView[]>("/api/support/tickets");
      setTickets(data);
      return data;
    } catch {
      return tickets;
    }
  }, [tickets]);

  const loadTicket = useCallback(async (id: string) => {
    setSelectedId(id);
    setShowNew(false);
    setError(null);
    setMessage(null);
    try {
      const data = await apiJson<SupportTicketView>(`/api/support/tickets/${id}`);
      setTicket(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load the ticket.");
    }
  }, []);

  async function sendReply(event: FormEvent) {
    event.preventDefault();
    if (!ticket) return;
    setError(null);
    setMessage(null);
    const trimmed = reply.trim();
    if (!trimmed) {
      setReplyError("Enter a reply message.");
      document.getElementById("support-reply")?.focus();
      return;
    }
    if (trimmed.length > 4000) {
      setReplyError("Reply must be at most 4,000 characters.");
      document.getElementById("support-reply")?.focus();
      return;
    }
    setReplyError(null);
    setBusy("reply");
    try {
      const updated = await apiJson<SupportTicketView>(
        `/api/support/tickets/${ticket.id}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: trimmed }),
        },
      );
      setTicket(updated);
      setReply("");
      setReplyError(null);
      setMessage("Reply sent.");
      await refreshList();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send your reply.");
    } finally {
      setBusy(null);
    }
  }

  async function closeTicket() {
    if (!ticket) return;
    setBusy("close");
    setError(null);
    setMessage(null);
    try {
      const updated = await apiJson<SupportTicketView>(
        `/api/support/tickets/${ticket.id}/close`,
        { method: "POST" },
      );
      setTicket(updated);
      setMessage("Ticket closed. Reply again any time to reopen it.");
      await refreshList();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not close the ticket.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setShowNew(true)}
          className="btn-primary w-full text-sm"
        >
          New support ticket
        </button>
        <div className="card overflow-hidden">
          <p className="border-b border-slate-100 px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-500">
            Your tickets ({tickets.length})
          </p>
          {tickets.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">No tickets yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {tickets.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(t.id);
                      setTicket(t);
                    }}
                    className={`w-full px-4 py-3 text-left transition hover:bg-slate-50 ${
                      selectedId === t.id && !showNew ? "bg-orange-50" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="line-clamp-1 text-sm font-semibold text-slate-900">
                        {t.subject}
                      </span>
                      <span className={`badge shrink-0 ${statusBadgeClass(t.status)}`}>
                        {statusLabel(t.status)}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">{t.reference}</p>
                    <p className="text-[11px] text-slate-400">{formatDate(t.updatedAt)}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="lg:col-span-2">
        {showNew ? (
          <ContactForm
            mode="signedIn"
            defaultName={profile.fullName}
            defaultEmail={profile.email}
            onCreated={(created) => {
              void refreshList().then((list) => {
                const found = list.find((t) => t.id === created.id);
                setSelectedId(created.id);
                setTicket(found ?? null);
                setShowNew(false);
                if (found) void loadTicket(found.id);
              });
            }}
          />
        ) : ticket ? (
          <div className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{ticket.subject}</h2>
                <p className="mt-0.5 font-mono text-xs text-slate-500">{ticket.reference}</p>
                <p className="text-xs text-slate-500">
                  {statusLabel(ticket.category)} · Opened {formatDate(ticket.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${statusBadgeClass(ticket.status)}`}>
                  {statusLabel(ticket.status)}
                </span>
                {ticket.status !== "CLOSED" && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void closeTicket()}
                    className="btn-secondary px-3 py-1 text-xs"
                  >
                    {busy === "close" ? "Closing..." : "Close ticket"}
                  </button>
                )}
              </div>
            </div>
            {ticket.order && (
              <p className="mt-2 text-xs text-slate-500">
                Related order: <span className="font-mono">{ticket.order.orderNumber}</span>
              </p>
            )}

            {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            {message && (
              <p className="mt-3 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">{message}</p>
            )}

            <ul className="mt-4 space-y-3">
              {ticket.messages.map((m) => {
                const mine = m.authorType === "CUSTOMER";
                return (
                  <li
                    key={m.id}
                    className={`rounded-xl p-3 text-sm ${
                      mine ? "ml-6 bg-orange-50" : "mr-6 bg-slate-100"
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-700">
                      {mine ? "You" : `${m.authorName} · Support`}
                      <span className="ml-2 font-normal text-slate-400">
                        {formatDate(m.createdAt)}
                      </span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-slate-700">{m.body}</p>
                  </li>
                );
              })}
            </ul>

            <form onSubmit={sendReply} noValidate className="mt-4 space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="support-reply" className="block text-sm font-medium text-slate-700">
                  Reply to support
                </label>
                <span className="text-xs text-slate-400">{reply.trim().length}/4000</span>
              </div>
              <textarea
                id="support-reply"
                value={reply}
                onChange={(e) => {
                  const value = e.target.value;
                  setReply(value);
                  if (replyError) {
                    const trimmed = value.trim();
                    setReplyError(
                      !trimmed
                        ? "Enter a reply message."
                        : trimmed.length > 4000
                          ? "Reply must be at most 4,000 characters."
                          : null,
                    );
                  }
                }}
                aria-invalid={Boolean(replyError)}
                aria-describedby={replyError ? "support-reply-error" : undefined}
                rows={3}
                className={`input ${replyError ? "input-error" : ""}`}
              />
              {replyError && (
                <p id="support-reply-error" className="text-xs text-red-600">
                  {replyError}
                </p>
              )}
              <button type="submit" disabled={busy !== null} className="btn-primary text-sm">
                {busy === "reply" ? "Sending..." : "Send reply"}
              </button>
            </form>
          </div>
        ) : (
          <div className="card p-8 text-center text-sm text-slate-500">
            Select a ticket to view the conversation, or create a new support ticket.
          </div>
        )}
      </div>
    </div>
  );
}
