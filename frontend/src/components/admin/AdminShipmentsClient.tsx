"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import {
  statusBadgeClass,
  statusLabel,
  type Paginated,
  type RiderAdmin,
  type ShipmentAdmin,
} from "@/lib/commerce-types";

const SHIPMENT_STATUSES = [
  "PENDING",
  "ASSIGNED",
  "DISPATCHED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "FAILED",
  "RETURNED",
  "CANCELLED",
];

const NEXT_SHIPMENT_STATUSES = [
  "DISPATCHED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "FAILED",
  "RETURNED",
  "CANCELLED",
];

export default function AdminShipmentsClient({
  initial,
  initialRiders,
}: {
  initial: Paginated<ShipmentAdmin>;
  initialRiders: RiderAdmin[];
}) {
  const [prevInitial, setPrevInitial] = useState(initial);
  const [data, setData] = useState(initial);
  const [riders] = useState(initialRiders);
  const [status, setStatus] = useState("");
  const [riderFilter, setRiderFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(initial.pagination.page);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [selected, setSelected] = useState<ShipmentAdmin | null>(null);
  const [assignRiderId, setAssignRiderId] = useState("");
  const [nextStatus, setNextStatus] = useState("DISPATCHED");
  const [note, setNote] = useState("");
  const [location, setLocation] = useState("");
  const [cashReceived, setCashReceived] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [codHandoverAmount, setCodHandoverAmount] = useState("");
  const [codHandoverNote, setCodHandoverNote] = useState("");

  async function confirmCodHandover(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setActionBusy(true);
    setError(null);
    setMessage(null);
    try {
      const fresh = await apiJson<ShipmentAdmin>(
        `/api/admin/shipments/${selected.id}/cod-handover`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amountHanded: Number(codHandoverAmount || 0),
            note: codHandoverNote || null,
          }),
        },
      );
      setSelected(fresh);
      setCodHandoverAmount("");
      setCodHandoverNote("");
      setMessage(`COD handover recorded for ${fresh.orderNumber}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not record the COD handover.");
    } finally {
      setActionBusy(false);
    }
  }

  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setData(initial);
  }

  async function load(next: { page?: number; status?: string; riderId?: string; search?: string }) {
    const nextPage = next.page ?? page;
    const nextStatus = next.status ?? status;
    const nextRider = next.riderId ?? riderFilter;
    const nextSearch = next.search ?? search;
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(nextPage), pageSize: "20" });
      if (nextStatus) params.set("status", nextStatus);
      if (nextRider) params.set("riderId", nextRider);
      if (nextSearch.trim()) params.set("search", nextSearch.trim());
      const result = await apiJson<Paginated<ShipmentAdmin>>(
        `/api/admin/shipments?${params.toString()}`,
      );
      setData(result);
      setPage(nextPage);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load shipments.");
    } finally {
      setBusy(false);
    }
  }

  async function openShipment(shipment: ShipmentAdmin) {
    setError(null);
    setMessage(null);
    setSelected(shipment);
    setAssignRiderId(shipment.rider?.id ?? "");
    setNextStatus(
      shipment.status === "DELIVERED" || shipment.status === "CANCELLED" ? "DISPATCHED" : "DISPATCHED",
    );
    setNote("");
    setLocation("");
    setCashReceived("");
    try {
      const fresh = await apiJson<ShipmentAdmin>(`/api/admin/shipments/${shipment.id}`);
      setSelected(fresh);
      setAssignRiderId(fresh.rider?.id ?? "");
    } catch {
      // keep list row data
    }
  }

  function submitFilters(event: FormEvent) {
    event.preventDefault();
    void load({ page: 1 });
  }

  async function assignRider(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setActionBusy(true);
    setError(null);
    setMessage(null);
    try {
      const fresh = await apiJson<ShipmentAdmin>(
        `/api/admin/shipments/${selected.id}/assign`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ riderId: assignRiderId || null }),
        },
      );
      setSelected(fresh);
      setMessage(fresh.rider ? `Assigned to ${fresh.rider.fullName}.` : "Rider unassigned.");
      await load({});
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not assign the rider.");
    } finally {
      setActionBusy(false);
    }
  }

  async function updateStatus(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setActionBusy(true);
    setError(null);
    setMessage(null);
    try {
      const fresh = await apiJson<ShipmentAdmin>(`/api/admin/shipments/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          note: note || null,
          location: location || null,
          cashReceived: cashReceived.trim() ? Number(cashReceived) : null,
        }),
      });
      setSelected(fresh);
      setMessage(`Shipment updated to ${fresh.statusLabel}.`);
      setNote("");
      setLocation("");
      setCashReceived("");
      await load({});
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update the shipment.");
    } finally {
      setActionBusy(false);
    }
  }

  const isLocked =
    selected !== null && ["DELIVERED", "RETURNED", "CANCELLED"].includes(selected.status);
  const showCash =
    selected !== null &&
    nextStatus === "DELIVERED" &&
    selected.order.paymentMethod === "CASH_ON_DELIVERY";

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Operations</p>
        <h1 className="mt-0.5 text-2xl font-bold text-slate-900 sm:text-3xl">Shipments</h1>
        <p className="mt-1 text-sm text-slate-500">
          Assign riders and track deliveries from dispatch to doorstep.
        </p>
      </div>

      <form onSubmit={submitFilters} className="card grid gap-3 p-4 sm:grid-cols-4">
        <div>
          <label htmlFor="sh-status" className="mb-1 block text-xs font-semibold text-slate-600">
            Status
          </label>
          <select
            id="sh-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              void load({ page: 1, status: e.target.value });
            }}
            className="input"
          >
            <option value="">All statuses</option>
            {SHIPMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="sh-rider" className="mb-1 block text-xs font-semibold text-slate-600">
            Rider
          </label>
          <select
            id="sh-rider"
            value={riderFilter}
            onChange={(e) => {
              setRiderFilter(e.target.value);
              void load({ page: 1, riderId: e.target.value });
            }}
            className="input"
          >
            <option value="">All riders</option>
            {riders.map((r) => (
              <option key={r.id} value={r.id}>
                {r.fullName}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="sh-search" className="mb-1 block text-xs font-semibold text-slate-600">
            Search
          </label>
          <div className="flex gap-2">
            <input
              id="sh-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tracking number, order number, recipient or phone"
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
        <div className="card overflow-x-auto lg:col-span-3">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Shipment</th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Rider</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    No shipments match these filters.
                  </td>
                </tr>
              )}
              {data.items.map((s) => (
                <tr
                  key={s.id}
                  onClick={() => void openShipment(s)}
                  className={`cursor-pointer hover:bg-slate-50 ${selected?.id === s.id ? "bg-orange-50" : ""}`}
                >
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs font-bold text-slate-900">{s.trackingNumber}</p>
                    <p className="text-xs text-slate-500">{s.order.customerName}</p>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/orders/${s.orderId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-mono text-xs font-bold text-orange-600"
                    >
                      {s.orderNumber}
                    </Link>
                    <p className="text-[11px] text-slate-500">
                      {formatMoney(s.order.grandTotal, s.order.currency)}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {s.rider ? (
                      <>
                        <p>{s.rider.fullName}</p>
                        <p className="text-slate-400">{s.rider.phone}</p>
                      </>
                    ) : (
                      <span className="text-amber-700">Unassigned</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge ${statusBadgeClass(s.status)}`}>{s.statusLabel}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs">
            <span className="text-slate-500">
              Page {data.pagination.page} of {data.pagination.totalPages} · {data.pagination.total} shipments
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy || page <= 1}
                onClick={() => void load({ page: page - 1 })}
                className="btn-secondary px-2.5 py-1"
              >
                Previous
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

        <div className="lg:col-span-2">
          {!selected ? (
            <div className="card p-6 text-sm text-slate-500">
              Select a shipment to assign a rider or update its delivery status.
            </div>
          ) : (
            <div className="card space-y-4 p-4">
              <div>
                <p className="font-mono text-sm font-bold text-slate-900">
                  {selected.trackingNumber}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className={`badge ${statusBadgeClass(selected.status)}`}>
                    {selected.statusLabel}
                  </span>
                  Order{" "}
                  <Link href={`/admin/orders/${selected.orderId}`} className="font-mono font-bold text-orange-600">
                    {selected.orderNumber}
                  </Link>
                </p>
                <p className="mt-2 text-xs text-slate-600">
                  {selected.recipientName ?? selected.order.customerName} · {selected.order.phone}
                </p>
                {selected.order.shippingAddress && (
                  <p className="text-xs text-slate-500">
                    {[
                      selected.order.shippingAddress.line1,
                      selected.order.shippingAddress.city,
                      selected.order.shippingAddress.district,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                )}
                <p className="mt-1 text-xs text-slate-500">
                  {selected.order.paymentMethod.replaceAll("_", " ")} ·{" "}
                  {formatMoney(selected.order.grandTotal, selected.order.currency)} (paid{" "}
                  {formatMoney(selected.order.amountPaid, selected.order.currency)})
                </p>
                {selected.order.deliveryInstructions && (
                  <p className="mt-1 text-xs italic text-slate-500">
                    {selected.order.deliveryInstructions}
                  </p>
                )}
              </div>

              <form onSubmit={assignRider} noValidate className="space-y-2 border-t border-slate-100 pt-3">
                <label htmlFor="sh-assign" className="block text-xs font-semibold text-slate-600">
                  Assigned rider
                </label>
                <div className="flex gap-2">
                  <select
                    id="sh-assign"
                    value={assignRiderId}
                    onChange={(e) => setAssignRiderId(e.target.value)}
                    disabled={actionBusy || ["DISPATCHED", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED", "CANCELLED"].includes(selected.status)}
                    className="input"
                  >
                    <option value="">Unassigned</option>
                    {riders
                      .filter((r) => r.isActive || r.id === assignRiderId)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.fullName} ({r.phone})
                        </option>
                      ))}
                  </select>
                  <button
                    type="submit"
                    disabled={actionBusy}
                    className="btn-secondary shrink-0 text-xs"
                  >
                    Save
                  </button>
                </div>
              </form>

              {!isLocked && (
                <form onSubmit={updateStatus} noValidate className="space-y-2 border-t border-slate-100 pt-3">
                  <label htmlFor="sh-next" className="block text-xs font-semibold text-slate-600">
                    Update status
                  </label>
                  <select
                    id="sh-next"
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                    className="input"
                  >
                    {NEXT_SHIPMENT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {statusLabel(s)}
                      </option>
                    ))}
                  </select>
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Location (optional)"
                    className="input"
                  />
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Note (optional)"
                    className="input"
                  />
                  {showCash && (
                    <div>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={cashReceived}
                        onChange={(e) => setCashReceived(e.target.value)}
                        placeholder={`Cash received (default ${selected.order.grandTotal})`}
                        className="input"
                      />
                      <p className="mt-1 text-[11px] text-slate-500">
                        Cash on delivery amount due:{" "}
                        {formatMoney(
                          Math.max(0, selected.order.grandTotal - selected.order.amountPaid),
                          selected.order.currency,
                        )}
                      </p>
                    </div>
                  )}
                  <button type="submit" disabled={actionBusy} className="btn-primary w-full text-sm">
                    {actionBusy ? "Updating..." : "Apply shipment update"}
                  </button>
                </form>
              )}

              {(selected.codCollected ?? 0) > 0 && (
                <div className="border-t border-slate-100 pt-3 text-xs">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Cash on delivery
                  </h3>
                  <p className="mt-1 text-slate-600">
                    Collected: {formatMoney(selected.codCollected ?? 0, selected.order.currency)}
                    {selected.codHandoverAt ? ` · Handed over ${formatDate(selected.codHandoverAt)}` : " · Handover pending"}
                  </p>
                  {(selected.codShortfall ?? 0) > 0 && (
                    <p className="mt-1 text-red-600">
                      Shortfall: {formatMoney(selected.codShortfall ?? 0, selected.order.currency)}
                      {selected.codShortfallNote ? ` — ${selected.codShortfallNote}` : ""}
                    </p>
                  )}
                  {!selected.codHandoverAt && (
                    <form onSubmit={confirmCodHandover} className="mt-2 space-y-2">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={codHandoverAmount}
                        onChange={(e) => setCodHandoverAmount(e.target.value)}
                        placeholder="Amount handed over"
                        className="input"
                      />
                      <input
                        value={codHandoverNote}
                        onChange={(e) => setCodHandoverNote(e.target.value)}
                        placeholder="Note (e.g. shortfall reason)"
                        className="input"
                      />
                      <button type="submit" disabled={actionBusy} className="btn-primary w-full text-xs">
                        {actionBusy ? "Recording..." : "Confirm COD handover"}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {selected.events.length > 0 && (
                <div className="border-t border-slate-100 pt-3">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Tracking history
                  </h3>
                  <ol className="mt-2 space-y-2 text-xs">
                    {selected.events.map((e) => (
                      <li key={e.id} className="border-l-2 border-orange-200 pl-2.5">
                        <p className="font-semibold text-slate-800">{e.statusLabel}</p>
                        <p className="text-slate-500">
                          {[e.description, e.location].filter(Boolean).join(" · ")}
                        </p>
                        <p className="text-[11px] text-slate-400">{formatDate(e.createdAt)}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
