"use client";

import { useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { normalizePhone } from "@/lib/auth-validation";
import { formatMoney } from "@/lib/format";
import type {
  DeliveryMethodAdmin,
  DeliveryZoneAdmin,
  RiderAdmin,
} from "@/lib/commerce-types";

type Tab = "methods" | "zones" | "riders";

type MethodForm = {
  code: string;
  name: string;
  description: string;
  baseFee: string;
  perKgFee: string;
  freeThreshold: string;
  estimatedMinDays: string;
  estimatedMaxDays: string;
  sortOrder: string;
  isActive: boolean;
};

const EMPTY_METHOD: MethodForm = {
  code: "",
  name: "",
  description: "",
  baseFee: "0",
  perKgFee: "",
  freeThreshold: "",
  estimatedMinDays: "1",
  estimatedMaxDays: "3",
  sortOrder: "0",
  isActive: true,
};

type ZoneForm = {
  name: string;
  districts: string;
  feeOverride: string;
  isActive: boolean;
};

const EMPTY_ZONE: ZoneForm = { name: "", districts: "", feeOverride: "", isActive: true };

type RiderForm = {
  fullName: string;
  phone: string;
  vehicleType: string;
  vehiclePlate: string;
  zone: string;
  userId: string;
  isActive: boolean;
};

const EMPTY_RIDER: RiderForm = {
  fullName: "",
  phone: "",
  vehicleType: "",
  vehiclePlate: "",
  zone: "",
  userId: "",
  isActive: true,
};

export default function AdminDeliveryClient({
  initialMethods,
  initialZones,
  initialRiders,
}: {
  initialMethods: DeliveryMethodAdmin[];
  initialZones: DeliveryZoneAdmin[];
  initialRiders: RiderAdmin[];
}) {
  const [tab, setTab] = useState<Tab>("methods");
  const [methods, setMethods] = useState(initialMethods);
  const [zones, setZones] = useState(initialZones);
  const [riders, setRiders] = useState(initialRiders);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [methodForm, setMethodForm] = useState<MethodForm>(EMPTY_METHOD);
  const [editingMethodId, setEditingMethodId] = useState<string | null>(null);
  const [zoneForm, setZoneForm] = useState<ZoneForm>(EMPTY_ZONE);
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [riderForm, setRiderForm] = useState<RiderForm>(EMPTY_RIDER);
  const [editingRiderId, setEditingRiderId] = useState<string | null>(null);

  async function reloadMethods() {
    setMethods(await apiJson<DeliveryMethodAdmin[]>("/api/admin/delivery/methods"));
  }
  async function reloadZones() {
    setZones(await apiJson<DeliveryZoneAdmin[]>("/api/admin/delivery/zones"));
  }
  async function reloadRiders() {
    setRiders(await apiJson<RiderAdmin[]>("/api/admin/delivery/riders"));
  }

  function run(action: () => Promise<void>, successText: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    action()
      .then(() => setMessage(successText))
      .catch((err) => setError(err instanceof ApiError ? err.message : "Something went wrong."))
      .finally(() => setBusy(false));
  }

  function saveMethod(event: FormEvent) {
    event.preventDefault();
    const code = methodForm.code.trim();
    const name = methodForm.name.trim();
    const baseFee = Number(methodForm.baseFee || 0);
    const minDays = Number(methodForm.estimatedMinDays || 0);
    const maxDays = Number(methodForm.estimatedMaxDays || 0);
    if (code.length < 2) {
      setError("Enter a delivery method code (at least 2 characters).");
      return;
    }
    if (name.length < 2) {
      setError("Enter a delivery method name (at least 2 characters).");
      return;
    }
    if (!Number.isFinite(baseFee) || baseFee < 0) {
      setError("Base fee must be 0 or greater.");
      return;
    }
    if (!Number.isInteger(minDays) || minDays < 0 || !Number.isInteger(maxDays) || maxDays < minDays) {
      setError("Estimated max days must be a whole number greater than or equal to min days.");
      return;
    }
    const payload = {
      code,
      name,
      description: methodForm.description.trim() || null,
      baseFee,
      perKgFee: methodForm.perKgFee.trim() ? Number(methodForm.perKgFee) : null,
      freeThreshold: methodForm.freeThreshold.trim() ? Number(methodForm.freeThreshold) : null,
      estimatedMinDays: minDays,
      estimatedMaxDays: maxDays,
      sortOrder: Number(methodForm.sortOrder || 0),
      isActive: methodForm.isActive,
    };
    const id = editingMethodId;
    run(
      async () => {
        await apiJson(
          id ? `/api/admin/delivery/methods/${id}` : "/api/admin/delivery/methods",
          {
            method: id ? "PATCH" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          },
        );
        setMethodForm(EMPTY_METHOD);
        setEditingMethodId(null);
        await reloadMethods();
      },
      id ? "Delivery method updated." : "Delivery method created.",
    );
  }

  function removeMethod(method: DeliveryMethodAdmin) {
    if (!window.confirm(`Delete delivery method "${method.name}"?`)) return;
    run(async () => {
      await apiJson(`/api/admin/delivery/methods/${method.id}`, { method: "DELETE" });
      if (editingMethodId === method.id) {
        setEditingMethodId(null);
        setMethodForm(EMPTY_METHOD);
      }
      await reloadMethods();
    }, "Delivery method deleted.");
  }

  function saveZone(event: FormEvent) {
    event.preventDefault();
    if (zoneForm.name.trim().length < 2) {
      setError("Enter a delivery zone name (at least 2 characters).");
      return;
    }
    const districts = zoneForm.districts
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean);
    if (districts.length === 0) {
      setError("Add at least one district, separated by commas.");
      return;
    }
    const payload = {
      name: zoneForm.name.trim(),
      districts,
      feeOverride: zoneForm.feeOverride.trim() ? Number(zoneForm.feeOverride) : null,
      isActive: zoneForm.isActive,
    };
    const id = editingZoneId;
    run(
      async () => {
        await apiJson(id ? `/api/admin/delivery/zones/${id}` : "/api/admin/delivery/zones", {
          method: id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setZoneForm(EMPTY_ZONE);
        setEditingZoneId(null);
        await reloadZones();
      },
      id ? "Delivery zone updated." : "Delivery zone created.",
    );
  }

  function removeZone(zone: DeliveryZoneAdmin) {
    if (!window.confirm(`Delete delivery zone "${zone.name}"?`)) return;
    run(async () => {
      await apiJson(`/api/admin/delivery/zones/${zone.id}`, { method: "DELETE" });
      if (editingZoneId === zone.id) {
        setEditingZoneId(null);
        setZoneForm(EMPTY_ZONE);
      }
      await reloadZones();
    }, "Delivery zone deleted.");
  }

  function saveRider(event: FormEvent) {
    event.preventDefault();
    const fullName = riderForm.fullName.trim();
    const phone = riderForm.phone.trim();
    if (fullName.length < 2) {
      setError("Enter the rider's full name (at least 2 characters).");
      return;
    }
    if (!phone || phone.length < 7 || !normalizePhone(phone)) {
      setError("Enter a valid rider phone number (e.g. 07XXXXXXXX).");
      return;
    }
    const payload = {
      fullName,
      phone,
      vehicleType: riderForm.vehicleType.trim() || null,
      vehiclePlate: riderForm.vehiclePlate.trim() || null,
      zone: riderForm.zone.trim() || null,
      userId: riderForm.userId.trim() || null,
      isActive: riderForm.isActive,
    };
    const id = editingRiderId;
    run(
      async () => {
        await apiJson(id ? `/api/admin/delivery/riders/${id}` : "/api/admin/delivery/riders", {
          method: id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setRiderForm(EMPTY_RIDER);
        setEditingRiderId(null);
        await reloadRiders();
      },
      id ? "Rider updated." : "Rider added.",
    );
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "methods", label: `Methods (${methods.length})` },
    { id: "zones", label: `Zones (${zones.length})` },
    { id: "riders", label: `Riders (${riders.length})` },
  ];

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Operations</p>
        <h1 className="mt-0.5 text-2xl font-bold text-slate-900 sm:text-3xl">Delivery setup</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage delivery methods, regional zones and riders.
        </p>
      </div>

      <div className="flex gap-1.5 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setError(null);
              setMessage(null);
            }}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
              tab === t.id
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

      {tab === "methods" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <form onSubmit={saveMethod} noValidate className="card space-y-3 p-4">
            <h2 className="text-sm font-bold text-slate-900">
              {editingMethodId ? "Edit method" : "Add delivery method"}
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="m-code">
                  Code
                </label>
                <input
                  id="m-code"
                  value={methodForm.code}
                  onChange={(e) => setMethodForm({ ...methodForm, code: e.target.value })}
                  placeholder="STANDARD"
                  required
                  className="input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="m-name">
                  Name
                </label>
                <input
                  id="m-name"
                  value={methodForm.name}
                  onChange={(e) => setMethodForm({ ...methodForm, name: e.target.value })}
                  placeholder="Standard delivery"
                  required
                  className="input"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="m-desc">
                Description
              </label>
              <input
                id="m-desc"
                value={methodForm.description}
                onChange={(e) => setMethodForm({ ...methodForm, description: e.target.value })}
                className="input"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="m-base">
                  Base fee
                </label>
                <input
                  id="m-base"
                  type="number"
                  min={0}
                  value={methodForm.baseFee}
                  onChange={(e) => setMethodForm({ ...methodForm, baseFee: e.target.value })}
                  className="input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="m-kg">
                  Per kg
                </label>
                <input
                  id="m-kg"
                  type="number"
                  min={0}
                  value={methodForm.perKgFee}
                  onChange={(e) => setMethodForm({ ...methodForm, perKgFee: e.target.value })}
                  className="input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="m-free">
                  Free from
                </label>
                <input
                  id="m-free"
                  type="number"
                  min={0}
                  value={methodForm.freeThreshold}
                  onChange={(e) => setMethodForm({ ...methodForm, freeThreshold: e.target.value })}
                  className="input"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="m-min">
                  Min days
                </label>
                <input
                  id="m-min"
                  type="number"
                  min={0}
                  value={methodForm.estimatedMinDays}
                  onChange={(e) =>
                    setMethodForm({ ...methodForm, estimatedMinDays: e.target.value })
                  }
                  className="input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="m-max">
                  Max days
                </label>
                <input
                  id="m-max"
                  type="number"
                  min={0}
                  value={methodForm.estimatedMaxDays}
                  onChange={(e) =>
                    setMethodForm({ ...methodForm, estimatedMaxDays: e.target.value })
                  }
                  className="input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="m-sort">
                  Sort
                </label>
                <input
                  id="m-sort"
                  type="number"
                  value={methodForm.sortOrder}
                  onChange={(e) => setMethodForm({ ...methodForm, sortOrder: e.target.value })}
                  className="input"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={methodForm.isActive}
                onChange={(e) => setMethodForm({ ...methodForm, isActive: e.target.checked })}
              />
              Active
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className="btn-primary text-sm">
                {editingMethodId ? "Save changes" : "Add method"}
              </button>
              {editingMethodId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingMethodId(null);
                    setMethodForm(EMPTY_METHOD);
                  }}
                  className="btn-secondary text-sm"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="card overflow-x-auto lg:col-span-2">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Base / per kg</th>
                  <th className="px-4 py-3">Days</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {methods.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No delivery methods yet.
                    </td>
                  </tr>
                )}
                {methods.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{m.name}</p>
                      <p className="text-xs text-slate-500">
                        {m.code} · {m.orderCount ?? 0} orders
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {formatMoney(m.baseFee)}
                      {m.perKgFee !== null ? ` + ${formatMoney(m.perKgFee)}/kg` : ""}
                      {m.freeThreshold !== null && (
                        <p className="text-[11px] text-slate-500">
                          Free from {formatMoney(m.freeThreshold)}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {m.estimatedMinDays}–{m.estimatedMaxDays}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`badge ${m.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}
                      >
                        {m.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMethodId(m.id);
                          setMethodForm({
                            code: m.code,
                            name: m.name,
                            description: m.description ?? "",
                            baseFee: String(m.baseFee),
                            perKgFee: m.perKgFee !== null ? String(m.perKgFee) : "",
                            freeThreshold: m.freeThreshold !== null ? String(m.freeThreshold) : "",
                            estimatedMinDays: String(m.estimatedMinDays),
                            estimatedMaxDays: String(m.estimatedMaxDays),
                            sortOrder: String(m.sortOrder),
                            isActive: m.isActive,
                          });
                        }}
                        className="text-xs font-semibold text-orange-600"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => removeMethod(m)}
                        className="ml-3 text-xs font-semibold text-red-600"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "zones" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <form onSubmit={saveZone} noValidate className="card space-y-3 p-4">
            <h2 className="text-sm font-bold text-slate-900">
              {editingZoneId ? "Edit zone" : "Add delivery zone"}
            </h2>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="z-name">
                Zone name
              </label>
              <input
                id="z-name"
                value={zoneForm.name}
                onChange={(e) => setZoneForm({ ...zoneForm, name: e.target.value })}
                placeholder="Kampala Metro"
                required
                className="input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="z-districts">
                Districts (comma separated)
              </label>
              <input
                id="z-districts"
                value={zoneForm.districts}
                onChange={(e) => setZoneForm({ ...zoneForm, districts: e.target.value })}
                placeholder="Kampala, Wakiso, Mukono"
                required
                className="input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="z-fee">
                Fee override (optional)
              </label>
              <input
                id="z-fee"
                type="number"
                min={0}
                value={zoneForm.feeOverride}
                onChange={(e) => setZoneForm({ ...zoneForm, feeOverride: e.target.value })}
                className="input"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={zoneForm.isActive}
                onChange={(e) => setZoneForm({ ...zoneForm, isActive: e.target.checked })}
              />
              Active
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className="btn-primary text-sm">
                {editingZoneId ? "Save changes" : "Add zone"}
              </button>
              {editingZoneId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingZoneId(null);
                    setZoneForm(EMPTY_ZONE);
                  }}
                  className="btn-secondary text-sm"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="card overflow-x-auto lg:col-span-2">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Zone</th>
                  <th className="px-4 py-3">Districts</th>
                  <th className="px-4 py-3 text-right">Fee override</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {zones.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No delivery zones yet.
                    </td>
                  </tr>
                )}
                {zones.map((z) => (
                  <tr key={z.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{z.name}</p>
                      <p className="text-xs text-slate-500">{z.orderCount} orders</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{z.districts.join(", ")}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {z.feeOverride !== null ? formatMoney(z.feeOverride) : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`badge ${z.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}
                      >
                        {z.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingZoneId(z.id);
                          setZoneForm({
                            name: z.name,
                            districts: z.districts.join(", "),
                            feeOverride: z.feeOverride !== null ? String(z.feeOverride) : "",
                            isActive: z.isActive,
                          });
                        }}
                        className="text-xs font-semibold text-orange-600"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => removeZone(z)}
                        className="ml-3 text-xs font-semibold text-red-600"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "riders" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <form onSubmit={saveRider} noValidate className="card space-y-3 p-4">
            <h2 className="text-sm font-bold text-slate-900">
              {editingRiderId ? "Edit rider" : "Add rider"}
            </h2>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="r-name">
                Full name
              </label>
              <input
                id="r-name"
                value={riderForm.fullName}
                onChange={(e) => setRiderForm({ ...riderForm, fullName: e.target.value })}
                required
                className="input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="r-phone">
                Phone
              </label>
              <input
                id="r-phone"
                value={riderForm.phone}
                onChange={(e) => setRiderForm({ ...riderForm, phone: e.target.value })}
                placeholder="+2567..."
                required
                className="input"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="r-vehicle">
                  Vehicle type
                </label>
                <input
                  id="r-vehicle"
                  value={riderForm.vehicleType}
                  onChange={(e) => setRiderForm({ ...riderForm, vehicleType: e.target.value })}
                  placeholder="Boda"
                  className="input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="r-plate">
                  Plate
                </label>
                <input
                  id="r-plate"
                  value={riderForm.vehiclePlate}
                  onChange={(e) => setRiderForm({ ...riderForm, vehiclePlate: e.target.value })}
                  className="input"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="r-zone">
                  Zone
                </label>
                <input
                  id="r-zone"
                  value={riderForm.zone}
                  onChange={(e) => setRiderForm({ ...riderForm, zone: e.target.value })}
                  placeholder="Kampala Metro"
                  className="input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="r-user">
                  Linked user ID (optional)
                </label>
                <input
                  id="r-user"
                  value={riderForm.userId}
                  onChange={(e) => setRiderForm({ ...riderForm, userId: e.target.value })}
                  className="input"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={riderForm.isActive}
                onChange={(e) => setRiderForm({ ...riderForm, isActive: e.target.checked })}
              />
              Active
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className="btn-primary text-sm">
                {editingRiderId ? "Save changes" : "Add rider"}
              </button>
              {editingRiderId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingRiderId(null);
                    setRiderForm(EMPTY_RIDER);
                  }}
                  className="btn-secondary text-sm"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="card overflow-x-auto lg:col-span-2">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Rider</th>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Zone</th>
                  <th className="px-4 py-3 text-right">Shipments</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {riders.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No riders yet.
                    </td>
                  </tr>
                )}
                {riders.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{r.fullName}</p>
                      <p className="text-xs text-slate-500">{r.phone}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {[r.vehicleType, r.vehiclePlate].filter(Boolean).join(" · ") || "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{r.zone ?? "—"}</td>
                    <td className="px-4 py-3 text-right">{r.shipmentCount}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`badge ${r.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}
                      >
                        {r.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRiderId(r.id);
                          setRiderForm({
                            fullName: r.fullName,
                            phone: r.phone,
                            vehicleType: r.vehicleType ?? "",
                            vehiclePlate: r.vehiclePlate ?? "",
                            zone: r.zone ?? "",
                            userId: r.userId ?? "",
                            isActive: r.isActive,
                          });
                        }}
                        className="text-xs font-semibold text-orange-600"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
