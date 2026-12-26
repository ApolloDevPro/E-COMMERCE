"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import {
  statusBadgeClass,
  statusLabel,
  type Paginated,
  type SupportTicketView,
} from "@/lib/commerce-types";

const TICKET_STATUSES = ["OPEN", "IN_PROGRESS", "WAITING_CUSTOMER", "RESOLVED", "CLOSED"];
const TICKET_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const TICKET_CATEGORIES = [
  "QUESTION",
  "COMPLAINT",
  "FEEDBACK",
  "ORDER_ISSUE",
  "RETURN_REFUND",
  "OTHER",
];

export default function AdminSupportClient({
  initial,
}: {
  initial: Paginated<SupportTicketView>;
}) {
  const [prevInitial, setPrevInitial] = useState(initial);
  const [data, setData] = useState(initial);
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(initial.pagination.page);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [ticket, setTicket] = useState<SupportTicketView | null>(null);
  const [reply, setReply] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [replyStatus, setReplyStatus] = useState("");
  const [editStatus, setEditStatus] = useState("OPEN");
  const [editPriority, setEditPriority] = useState("MEDIUM");
  const [editCategory, setEditCategory] = useState("QUESTION");
  const [actionBusy, setActionBusy] = useState(false);

  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setData(initial);
  }

  async function load(next: {
    page?: number;
    status?: string;
    priority?: string;
    category?: string;
    search?: string;
  }) {
    const nextPage = next.page ?? page;
    const nextStatus = next.status ?? status;
    const nextPriority = next.priority ?? priority;
    const nextCategory = next.category ?? category;
    const nextSearch = next.search ?? search;
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(nextPage), pageSize: "25" });
      if (nextStatus) params.set("status", nextStatus);
      if (nextPriority) params.set("priority", nextPriority);
      if (nextCategory) params.set("category", nextCategory);
      if (nextSearch.trim()) params.set("search", nextSearch.trim());
      setData(await apiJson<Paginated<SupportTicketView>>(`/api/admin/support/tickets?${params.toString()}`));
      setPage(nextPage);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load tickets.");
    } finally {
      setBusy(false);
    }
  }

  function submitFilters(event: FormEvent) {
    event.preventDefault();
    void load({ page: 1 });
  }

  async function openTicket(row: SupportTicketView) {
    setSelectedId(row.id);
    setTicket(row);
    setReply("");
    setIsInternal(false);
    setReplyStatus("");
    setEditStatus(row.status);
    setEditPriority(row.priority);
    setEditCategory(row.category);
    setMessage(null);
    try {
      const fresh = await apiJson<SupportTicketView>(`/api/admin/support/tickets/${row.id}`);
      setTicket(fresh);
      setEditStatus(fresh.status);
      setEditPriority(fresh.priority);
      setEditCategory(fresh.category);
    } catch {
      // keep list row
    }
  }

  async function refreshTicket(id: string) {
    const fresh = await apiJson<SupportTicketView>(`/api/admin/support/tickets/${id}`);
    setTicket(fresh);
    setEditStatus(fresh.status);
    setEditPriority(fresh.priority);
    setEditCategory(fresh.category);
  }

  function sendReply(event: FormEvent) {
    event.preventDefault();
    if (!ticket || !reply.trim()) return;
    setActionBusy(true);
    setError(null);
    setMessage(null);
    apiJson(`/api/admin/support/tickets/${ticket.id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: reply.trim(),
        isInternal,
        status: replyStatus || undefined,
      }),
    })
      .then(async () => {
        setReply("");
        setReplyStatus("");
        setMessage(isInternal ? "Internal note added." : "Reply sent to the customer.");
        await refreshTicket(ticket.id);
        await load({});
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not send the message."))
      .finally(() => setActionBusy(false));
  }

  function updateTicketFields(event: FormEvent) {
    event.preventDefault();
    if (!ticket) return;
    setActionBusy(true);
    setError(null);
    setMessage(null);
    apiJson<SupportTicketView>(`/api/admin/support/tickets/${ticket.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: editStatus, priority: editPriority, category: editCategory }),
    })
      .then(async () => {
        setMessage("Ticket updated.");
        await refreshTicket(ticket.id);
        await load({});
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not update the ticket."))
      .finally(() => setActionBusy(false));
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Customer care</p>
        <h1 className="mt-0.5 text-2xl font-bold text-slate-900 sm:text-3xl">Support tickets</h1>
        <p className="mt-1 text-sm text-slate-500">
          Respond to customer questions, complaints and order issues.
        </p>
      </div>

      <form onSubmit={submitFilters} className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label htmlFor="t-status" className="mb-1 block text-xs font-semibold text-slate-600">
            Status
          </label>
          <select
            id="t-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              void load({ page: 1, status: e.target.value });
            }}
            className="input"
          >
            <option value="">All</option>
            {TICKET_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="t-priority" className="mb-1 block text-xs font-semibold text-slate-600">
            Priority
          </label>
          <select
            id="t-priority"
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              void load({ page: 1, priority: e.target.value });
            }}
            className="input"
          >
            <option value="">All</option>
            {TICKET_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {statusLabel(p)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="t-category" className="mb-1 block text-xs font-semibold text-slate-600">
            Category
          </label>
          <select
            id="t-category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              void load({ page: 1, category: e.target.value });
            }}
            className="input"
          >
            <option value="">All</option>
            {TICKET_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {statusLabel(c)}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="t-search" className="mb-1 block text-xs font-semibold text-slate-600">
            Search
          </label>
          <div className="flex gap-2">
            <input
              id="t-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Reference, subject, name or email"
              className="input"
            />
            <button type="submit" disabled={busy} className="btn-primary shrink-0 text-sm">
              {busy ? "Loading..." : "Search"}
            </button>
          </div>
        </div>
      </form>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="card overflow-x-auto lg:col-span-2">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Ticket</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Priority</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-slate-500">
                    No tickets match these filters.
                  </td>
                </tr>
              )}
              {data.items.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => void openTicket(t)}
                  className={`cursor-pointer hover:bg-slate-50 ${selectedId === t.id ? "bg-orange-50" : ""}`}
                >
                  <td className="px-4 py-3">
                    <p className="font-mono text-[11px] text-slate-500">{t.reference}</p>
                    <p className="font-semibold text-slate-900">{t.subject}</p>
                    <p className="text-xs text-slate-500">
                      {t.guestName ?? t.email} · {formatDate(t.updatedAt)}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge ${statusBadgeClass(t.status)}`}>{statusLabel(t.status)}</span>
                  </td>
                  <td className="px-4 py-3 text-xs">{statusLabel(t.priority)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs">
            <span className="text-slate-500">
              Page {data.pagination.page} of {data.pagination.totalPages} · {data.pagination.total} tickets
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy || page <= 1}
                onClick={() => void load({ page: page - 1 })}
                className="btn-secondary px-2.5 py-1"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={busy || page >= data.pagination.totalPages}
                onClick={() => void load({ page: page + 1 })}
                className="btn-secondary px-2.5 py-1"
              >
                Next
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-3">
          {!ticket ? (
            <div className="card p-6 text-sm text-slate-500">
              Select a ticket to view the conversation and reply.
            </div>
          ) : (
            <div className="card space-y-4 p-4 text-sm">
              <div>
                <h2 className="text-base font-bold text-slate-900">{ticket.subject}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  <span className="font-mono">{ticket.reference}</span> · {ticket.guestName ?? ticket.email}{" "}
                  · {ticket.email}
                  {ticket.phone ? ` · ${ticket.phone}` : ""}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className={`badge ${statusBadgeClass(ticket.status)}`}>
                    {statusLabel(ticket.status)}
                  </span>
                  <span className="badge bg-slate-100 text-slate-700">
                    {statusLabel(ticket.category)}
                  </span>
                  <span className="badge bg-slate-100 text-slate-700">
                    {statusLabel(ticket.priority)} priority
                  </span>
                  {ticket.order && (
                    <Link
                      href={`/admin/orders/${ticket.order.id}`}
                      className="font-mono font-bold text-orange-600"
                    >
                      Order {ticket.order.orderNumber}
                    </Link>
                  )}
                </p>
              </div>

              <ul className="space-y-2">
                {ticket.messages.map((m) => (
                  <li
                    key={m.id}
                    className={`rounded-xl p-3 text-xs ${
                      m.isInternal
                        ? "border border-dashed border-amber-300 bg-amber-50"
                        : m.authorType === "STAFF"
                          ? "bg-slate-900 text-slate-100"
                          : "bg-slate-100 text-slate-800"
                    }`}
                  >
                    <p className="font-semibold">
                      {m.authorName}
                      {m.isInternal ? " · internal note" : ` · ${statusLabel(m.authorType)}`}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
                    <p className="mt-1 text-[10px] opacity-60">{formatDate(m.createdAt)}</p>
                  </li>
                ))}
              </ul>

              <form onSubmit={sendReply} noValidate className="space-y-2 border-t border-slate-100 pt-3">
                <label htmlFor="t-reply" className="block text-xs font-semibold text-slate-600">
                  {isInternal ? "Internal note" : "Reply to customer"}
                </label>
                <textarea
                  id="t-reply"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  rows={3}
                  placeholder="Type your message..."
                  className="input"
                  required
                />
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="flex items-center gap-1.5 text-slate-600">
                    <input
                      type="checkbox"
                      checked={isInternal}
                      onChange={(e) => setIsInternal(e.target.checked)}
                    />
                    Internal note (not visible to customer)
                  </label>
                  {!isInternal && (
                    <select
                      value={replyStatus}
                      onChange={(e) => setReplyStatus(e.target.value)}
                      className="input w-auto py-1 text-xs"
                    >
                      <option value="">Keep status</option>
                      {TICKET_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          Set to {statusLabel(s)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <button type="submit" disabled={actionBusy} className="btn-primary text-sm">
                  {actionBusy ? "Sending..." : isInternal ? "Add internal note" : "Send reply"}
                </button>
              </form>

              <form onSubmit={updateTicketFields} noValidate className="space-y-2 border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold text-slate-600">Ticket settings</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="input"
                    aria-label="Ticket status"
                  >
                    {TICKET_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {statusLabel(s)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value)}
                    className="input"
                    aria-label="Ticket priority"
                  >
                    {TICKET_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {statusLabel(p)} priority
                      </option>
                    ))}
                  </select>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="input"
                    aria-label="Ticket category"
                  >
                    {TICKET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {statusLabel(c)}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" disabled={actionBusy} className="btn-secondary text-xs">
                  Save ticket settings
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
