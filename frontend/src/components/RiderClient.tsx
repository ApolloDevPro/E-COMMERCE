"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError, apiJson } from "@/lib/api";
import { formatMoney } from "@/lib/format";

type RiderShipment = {
  id: string;
  orderNumber: string;
  trackingNumber: string;
  status: string;
  statusLabel: string;
  recipientName: string | null;
  destination: unknown;
  attempts: number;
  maxAttempts: number;
  requiresProofCode: boolean;
  codDue: number;
  proofNote: string | null;
  order: {
    customerName: string;
    phone: string;
    currency: string;
    grandTotal: number;
    paymentMethod: string;
    shippingAddress: unknown;
    deliveryInstructions: string | null;
  };
};

type RiderSummary = {
  rider: {
    id: string;
    fullName: string;
    phone: string;
    vehicleType: string | null;
    vehiclePlate: string | null;
    zone: string | null;
  };
  counts?: Record<string, number>;
};

function addressText(address: unknown): string {
  if (!address || typeof address !== "object" || Array.isArray(address)) return "No address on file";
  const a = address as Record<string, unknown>;
  return [a.line1, a.line2, a.city, a.district].filter((v) => typeof v === "string" && v).join(", ");
}

export default function RiderClient() {
  const router = useRouter();
  const [summary, setSummary] = useState<RiderSummary | null>(null);
  const [shipments, setShipments] = useState<RiderShipment[]>([]);
  const [scope, setScope] = useState<"active" | "completed" | "all">("active");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [notLinked, setNotLinked] = useState(false);
  const [selected, setSelected] = useState<RiderShipment | null>(null);
  const [nextStatus, setNextStatus] = useState("OUT_FOR_DELIVERY");
  const [note, setNote] = useState("");
  const [proofCode, setProofCode] = useState("");
  const [cashReceived, setCashReceived] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (nextScope: "active" | "completed" | "all") => {
    setLoading(true);
    setError(null);
    try {
      const [me, list] = await Promise.all([
        apiJson<RiderSummary>("/api/rider/me"),
        apiJson<RiderShipment[]>(`/api/rider/shipments?scope=${nextScope}`),
      ]);
      setSummary(me);
      setShipments(list);
      setNotLinked(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login?next=/rider");
        return;
      }
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        setNotLinked(true);
        return;
      }
      setError(err instanceof ApiError ? err.message : "Could not load your deliveries.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load(scope);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load, scope]);

  function openShipment(shipment: RiderShipment) {
    setSelected(shipment);
    setNextStatus(
      shipment.status === "DISPATCHED" || shipment.status === "FAILED"
        ? "OUT_FOR_DELIVERY"
        : "DELIVERED",
    );
    setNote("");
    setProofCode("");
    setCashReceived(shipment.codDue > 0 ? String(shipment.codDue) : "");
    setPhotoUrl(null);
    setMessage(null);
    setError(null);
  }

  async function uploadProof(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", files[0]);
      const result = await apiJson<{ url: string }>("/api/reviews/upload", {
        method: "POST",
        body: form,
      });
      setPhotoUrl(result.url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not upload the proof photo.");
    } finally {
      setBusy(false);
    }
  }

  async function submitUpdate(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await apiJson(`/api/rider/shipments/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          note: note || null,
          proofCode: proofCode || null,
          proofPhotoUrl: photoUrl || null,
          cashReceived:
            selected.codDue > 0 && cashReceived.trim() !== ""
              ? Number(cashReceived)
              : undefined,
        }),
      });
      setMessage(`Shipment ${selected.orderNumber} updated to ${nextStatus.replaceAll("_", " ")}.`);
      setSelected(null);
      await load(scope);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update the shipment.");
    } finally {
      setBusy(false);
    }
  }

  if (loading && !summary && !notLinked) {
    return <div className="card p-6 text-sm text-slate-500">Loading your deliveries...</div>;
  }

  if (notLinked) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Rider portal</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your account is not linked to an active rider profile. Ask an administrator to add
          your account email or phone number to your rider record.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Rider portal</p>
          <h1 className="text-2xl font-bold text-slate-900">My deliveries</h1>
          {summary && (
            <p className="mt-1 text-sm text-slate-500">
              {summary.rider.fullName} · {summary.rider.phone}
              {summary.rider.vehiclePlate ? ` · ${summary.rider.vehiclePlate}` : ""}
              {summary.rider.zone ? ` · Zone ${summary.rider.zone}` : ""}
            </p>
          )}
        </div>
        <div className="flex gap-1">
          {(["active", "completed", "all"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setScope(value)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize ${
                scope === value
                  ? "border-orange-500 bg-orange-50 text-orange-700"
                  : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

      {shipments.length === 0 ? (
        <div className="card p-6 text-sm text-slate-500">No shipments in this view.</div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <ul className="space-y-3">
            {shipments.map((shipment) => (
              <li key={shipment.id}>
                <button
                  type="button"
                  onClick={() => openShipment(shipment)}
                  className={`w-full rounded-xl border p-4 text-left transition ${
                    selected?.id === shipment.id
                      ? "border-orange-400 bg-orange-50"
                      : "border-slate-200 bg-white hover:border-orange-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {shipment.orderNumber}
                    </span>
                    <span className="badge bg-slate-100 text-slate-700">{shipment.statusLabel}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">
                    {shipment.recipientName || shipment.order.customerName} · {shipment.order.phone}
                  </p>
                  <p className="text-xs text-slate-500">{addressText(shipment.destination ?? shipment.order.shippingAddress)}</p>
                  {shipment.codDue > 0 && (
                    <p className="mt-1 text-xs font-semibold text-amber-700">
                      Collect cash: {formatMoney(shipment.codDue, shipment.order.currency)}
                    </p>
                  )}
                  <p className="mt-1 text-[11px] text-slate-400">
                    Attempt {shipment.attempts} of {shipment.maxAttempts}
                  </p>
                </button>
              </li>
            ))}
          </ul>

          {selected && (
            <form onSubmit={submitUpdate} className="card h-fit space-y-3 p-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Update {selected.orderNumber}</h2>
                <p className="text-xs text-slate-500">{addressText(selected.destination ?? selected.order.shippingAddress)}</p>
                {selected.order.deliveryInstructions && (
                  <p className="mt-1 text-xs text-slate-500">Instructions: {selected.order.deliveryInstructions}</p>
                )}
              </div>
              <div>
                <label htmlFor="rider-status" className="mb-1 block text-xs font-semibold text-slate-600">New status</label>
                <select id="rider-status" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)} className="input">
                  <option value="DISPATCHED">Dispatched</option>
                  <option value="OUT_FOR_DELIVERY">Out for delivery</option>
                  <option value="DELIVERED">Delivered</option>
                  <option value="FAILED">Failed attempt</option>
                </select>
              </div>
              {selected.codDue > 0 && nextStatus === "DELIVERED" && (
                <div>
                  <label htmlFor="rider-cash" className="mb-1 block text-xs font-semibold text-slate-600">
                    Cash received ({formatMoney(selected.codDue, selected.order.currency)} due)
                  </label>
                  <input id="rider-cash" type="number" min={0} step="0.01" value={cashReceived} onChange={(e) => setCashReceived(e.target.value)} className="input" />
                </div>
              )}
              {nextStatus === "DELIVERED" && (
                <>
                  <div>
                    <label htmlFor="rider-code" className="mb-1 block text-xs font-semibold text-slate-600">
                      Delivery proof code from customer {selected.requiresProofCode ? "" : "(if provided)"}
                    </label>
                    <input id="rider-code" value={proofCode} onChange={(e) => setProofCode(e.target.value)} className="input" placeholder="6-digit code" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Proof photo</label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        void uploadProof(e.target.files);
                        e.target.value = "";
                      }}
                      className="block w-full text-xs"
                    />
                    {photoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={photoUrl} alt="Delivery proof" className="mt-2 h-24 w-24 rounded-lg object-cover" />
                    )}
                  </div>
                </>
              )}
              <div>
                <label htmlFor="rider-note" className="mb-1 block text-xs font-semibold text-slate-600">
                  Note {nextStatus === "FAILED" ? "(reason for failure)" : "(optional)"}
                </label>
                <textarea id="rider-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="input" />
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={busy} className="btn-primary flex-1 text-sm disabled:opacity-60">
                  {busy ? "Saving..." : "Save update"}
                </button>
                <button type="button" onClick={() => setSelected(null)} className="btn-secondary text-sm">
                  Close
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
