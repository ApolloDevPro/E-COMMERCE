"use client";

import { useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { isValidEmail, normalizePhone } from "@/lib/auth-validation";
import { formatDate, formatMoney } from "@/lib/format";
import { statusBadgeClass, statusLabel } from "@/lib/commerce-types";

export type InventoryItem = {
  id: string;
  variantId: string;
  sku: string;
  title: string;
  stockQuantity: number;
  lowStockThreshold: number;
  status: "OUT_OF_STOCK" | "LOW_STOCK" | "IN_STOCK";
  isActive: boolean;
  costPrice: number | null;
  product: {
    id: string;
    name: string;
    slug: string;
    sku: string;
    status: string;
    category: { id: string; name: string } | null;
  };
};

export type InventoryResponse = {
  items: InventoryItem[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  summary: { valuation: number; lowStockCount: number; outOfStockCount: number };
};

export type StockMovementRow = {
  id: string;
  variantId: string;
  variantSku: string;
  variantTitle: string;
  productName: string;
  type: string;
  quantityDelta: number;
  quantityBefore: number;
  quantityAfter: number;
  reason: string;
  reference: string | null;
  location: string | null;
  createdAt: string;
};

export type SupplierRow = {
  id: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  isActive: boolean;
  purchaseOrderCount: number;
};

export type PurchaseOrderRow = {
  id: string;
  reference: string;
  status: string;
  notes: string | null;
  expectedAt: string | null;
  approvedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  supplier: { id: string; name: string };
  items: Array<{
    id: string;
    variantId: string;
    variantSku: string;
    variantTitle: string;
    productName: string;
    currentStock: number;
    quantity: number;
    receivedQuantity: number;
    unitCost: number;
    lineTotal: number;
  }>;
};

type Tab = "stock" | "movements" | "suppliers" | "purchase-orders";

const ADJUST_TYPES = ["ADJUSTMENT", "RECEIPT", "DAMAGE", "RETURN", "TRANSFER_IN", "TRANSFER_OUT"];

export default function AdminInventoryClient({
  initialInventory,
  initialMovements,
  initialSuppliers,
  initialPurchaseOrders,
}: {
  initialInventory: InventoryResponse;
  initialMovements: StockMovementRow[];
  initialSuppliers: SupplierRow[];
  initialPurchaseOrders: PurchaseOrderRow[];
}) {
  const [tab, setTab] = useState<Tab>("stock");
  const [inventory, setInventory] = useState(initialInventory);
  const [movements, setMovements] = useState(initialMovements);
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [purchaseOrders, setPurchaseOrders] = useState(initialPurchaseOrders);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [page, setPage] = useState(initialInventory.pagination.page);

  const [adjustTarget, setAdjustTarget] = useState<InventoryItem | null>(null);
  const [adjustDelta, setAdjustDelta] = useState("");
  const [adjustType, setAdjustType] = useState("ADJUSTMENT");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjustReference, setAdjustReference] = useState("");

  const [supplierName, setSupplierName] = useState("");
  const [supplierContact, setSupplierContact] = useState("");
  const [supplierEmail, setSupplierEmail] = useState("");
  const [supplierPhone, setSupplierPhone] = useState("");
  const [supplierAddress, setSupplierAddress] = useState("");

  const [poSupplierId, setPoSupplierId] = useState(initialSuppliers[0]?.id ?? "");
  const [poNotes, setPoNotes] = useState("");
  const [poExpected, setPoExpected] = useState("");
  const [poItems, setPoItems] = useState<Array<{ variantId: string; quantity: string; unitCost: string }>>([
    { variantId: "", quantity: "1", unitCost: "" },
  ]);

  function notify(text: string) {
    setError(null);
    setMessage(text);
  }

  async function reloadStock(next?: { page?: number; search?: string; lowOnly?: boolean }) {
    setBusy(true);
    setError(null);
    try {
      const nextPage = next?.page ?? page;
      const nextSearch = next?.search ?? search;
      const nextLow = next?.lowOnly ?? lowOnly;
      const params = new URLSearchParams({ page: String(nextPage), pageSize: "50" });
      if (nextSearch.trim()) params.set("search", nextSearch.trim());
      if (nextLow) params.set("lowOnly", "true");
      setInventory(await apiJson<InventoryResponse>(`/api/admin/inventory?${params.toString()}`));
      setPage(nextPage);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load inventory.");
    } finally {
      setBusy(false);
    }
  }

  async function reloadMovements() {
    setMovements(
      await apiJson<StockMovementRow[]>("/api/admin/inventory/movements?take=100"),
    );
  }

  function submitStockFilters(event: FormEvent) {
    event.preventDefault();
    void reloadStock({ page: 1 });
  }

  function submitAdjust(event: FormEvent) {
    event.preventDefault();
    if (!adjustTarget) return;
    setError(null);
    setMessage(null);
    const delta = Number(adjustDelta);
    if (!Number.isInteger(delta) || delta === 0) {
      setError("Enter a non-zero whole number adjustment (positive to add, negative to deduct).");
      return;
    }
    if (adjustReason.trim().length < 2) {
      setError("Provide a reason for the stock adjustment.");
      return;
    }
    setBusy(true);
    const target = adjustTarget;
    apiJson(`/api/admin/inventory/${target.variantId}/adjust`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        delta: Number(adjustDelta),
        type: adjustType,
        reason: adjustReason.trim(),
        reference: adjustReference.trim() || undefined,
      }),
    })
      .then(async () => {
        notify(`Stock adjusted for ${target.sku}.`);
        setAdjustTarget(null);
        setAdjustDelta("");
        setAdjustReason("");
        setAdjustReference("");
        await Promise.all([
          reloadStock({}),
          reloadMovements().catch(() => undefined),
        ]);
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : "Could not adjust stock.");
      })
      .finally(() => setBusy(false));
  }

  function submitSupplier(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (supplierName.trim().length < 2) {
      setError("Supplier name must be at least 2 characters.");
      return;
    }
    if (supplierEmail.trim() && !isValidEmail(supplierEmail.trim())) {
      setError("Enter a valid supplier email address.");
      return;
    }
    if (supplierPhone.trim() && (supplierPhone.trim().length < 7 || !normalizePhone(supplierPhone.trim()))) {
      setError("Enter a valid supplier phone number.");
      return;
    }
    setBusy(true);
    apiJson<SupplierRow>("/api/admin/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: supplierName.trim(),
        contactName: supplierContact.trim() || null,
        email: supplierEmail.trim() || null,
        phone: supplierPhone.trim() || null,
        address: supplierAddress.trim() || null,
        isActive: true,
      }),
    })
      .then(async (created) => {
        notify("Supplier added.");
        setSupplierName("");
        setSupplierContact("");
        setSupplierEmail("");
        setSupplierPhone("");
        setSupplierAddress("");
        setSuppliers(await apiJson<SupplierRow[]>("/api/admin/suppliers"));
        if (!poSupplierId) setPoSupplierId(created.id);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not add the supplier."))
      .finally(() => setBusy(false));
  }

  function submitPurchaseOrder(event: FormEvent) {
    event.preventDefault();
    const items = poItems
      .filter((i) => i.variantId && Number(i.quantity) > 0)
      .map((i) => ({
        variantId: i.variantId,
        quantity: Number(i.quantity),
        unitCost: Number(i.unitCost || 0),
      }));
    if (!poSupplierId || items.length === 0) {
      setError("Choose a supplier and at least one variant with a quantity.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    apiJson<PurchaseOrderRow>("/api/admin/purchase-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplierId: poSupplierId,
        notes: poNotes.trim() || null,
        expectedAt: poExpected || null,
        items,
      }),
    })
      .then(async () => {
        notify("Purchase order created.");
        setPoItems([{ variantId: "", quantity: "1", unitCost: "" }]);
        setPoNotes("");
        setPoExpected("");
        setPurchaseOrders(
          await apiJson<PurchaseOrderRow[]>("/api/admin/purchase-orders"),
        );
      })
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "Could not create the purchase order."),
      )
      .finally(() => setBusy(false));
  }

  function approvePurchaseOrder(po: PurchaseOrderRow) {
    if (!window.confirm(`Approve purchase order ${po.reference}?`)) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    apiJson(`/api/admin/purchase-orders/${po.id}/approve`, { method: "POST" })
      .then(async () => {
        notify(`Purchase order ${po.reference} approved.`);
        setPurchaseOrders(await apiJson<PurchaseOrderRow[]>("/api/admin/purchase-orders"));
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not approve the purchase order."))
      .finally(() => setBusy(false));
  }

  function receivePurchaseOrder(po: PurchaseOrderRow) {
    if (!window.confirm(`Receive all outstanding items for ${po.reference}?`)) return;
    const items = po.items
      .map((item) => ({ itemId: item.id, receivedQuantity: item.quantity - item.receivedQuantity }))
      .filter((item) => item.receivedQuantity > 0);
    if (items.length === 0) {
      setError("Nothing left to receive on this purchase order.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    apiJson(`/api/admin/purchase-orders/${po.id}/receive`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    })
      .then(async () => {
        notify(`Received stock for ${po.reference}.`);
        setPurchaseOrders(await apiJson<PurchaseOrderRow[]>("/api/admin/purchase-orders"));
        await Promise.all([
          reloadStock({}),
          reloadMovements().catch(() => undefined),
        ]);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not receive the purchase order."))
      .finally(() => setBusy(false));
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "stock", label: "Stock levels" },
    { id: "movements", label: "Movements" },
    { id: "suppliers", label: `Suppliers (${suppliers.length})` },
    { id: "purchase-orders", label: `Purchase orders (${purchaseOrders.length})` },
  ];

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Operations</p>
        <h1 className="mt-0.5 text-2xl font-bold text-slate-900 sm:text-3xl">Inventory</h1>
        <p className="mt-1 text-sm text-slate-500">
          Track stock levels, record adjustments and restock from suppliers.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Stock valuation</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{formatMoney(inventory.summary.valuation)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Low stock</p>
          <p className="mt-1 text-xl font-bold text-amber-700">{inventory.summary.lowStockCount}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Out of stock</p>
          <p className="mt-1 text-xl font-bold text-red-700">{inventory.summary.outOfStockCount}</p>
        </div>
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

      {tab === "stock" && (
        <>
          <form onSubmit={submitStockFilters} className="card flex flex-wrap items-end gap-3 p-4">
            <div className="min-w-56 flex-1">
              <label htmlFor="inv-search" className="mb-1 block text-xs font-semibold text-slate-600">
                Search
              </label>
              <input
                id="inv-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="SKU, variant or product name"
                className="input"
              />
            </div>
            <label className="flex items-center gap-2 pb-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={lowOnly}
                onChange={(e) => {
                  setLowOnly(e.target.checked);
                  void reloadStock({ page: 1, lowOnly: e.target.checked });
                }}
              />
              Low stock only
            </label>
            <button type="submit" disabled={busy} className="btn-primary text-sm">
              {busy ? "Loading..." : "Search"}
            </button>
          </form>

          {adjustTarget && (
            <form onSubmit={submitAdjust} noValidate className="card space-y-3 border-orange-200 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Adjust stock: {adjustTarget.product.name} — {adjustTarget.title}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {adjustTarget.sku} · current stock {adjustTarget.stockQuantity}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="text-xs font-semibold text-slate-500"
                >
                  Close
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label htmlFor="adj-delta" className="mb-1 block text-xs font-semibold text-slate-600">
                    Change (+/−)
                  </label>
                  <input
                    id="adj-delta"
                    type="number"
                    value={adjustDelta}
                    onChange={(e) => setAdjustDelta(e.target.value)}
                    placeholder="e.g. -2 or 10"
                    required
                    className="input"
                  />
                </div>
                <div>
                  <label htmlFor="adj-type" className="mb-1 block text-xs font-semibold text-slate-600">
                    Type
                  </label>
                  <select
                    id="adj-type"
                    value={adjustType}
                    onChange={(e) => setAdjustType(e.target.value)}
                    className="input"
                  >
                    {ADJUST_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {statusLabel(t)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="adj-reason" className="mb-1 block text-xs font-semibold text-slate-600">
                    Reason
                  </label>
                  <input
                    id="adj-reason"
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    placeholder="Stock count correction"
                    required
                    className="input"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="adj-ref" className="mb-1 block text-xs font-semibold text-slate-600">
                    Reference (optional)
                  </label>
                  <input
                    id="adj-ref"
                    value={adjustReference}
                    onChange={(e) => setAdjustReference(e.target.value)}
                    className="input"
                  />
                </div>
              </div>
              <button type="submit" disabled={busy} className="btn-primary text-sm">
                {busy ? "Saving..." : "Apply adjustment"}
              </button>
            </form>
          )}

          <div className="card overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Product / variant</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Threshold</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {inventory.items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No variants found.
                    </td>
                  </tr>
                )}
                {inventory.items.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{v.product.name}</p>
                      <p className="text-xs text-slate-500">
                        {v.title}
                        {v.product.category ? ` · ${v.product.category.name}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{v.sku}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">{v.stockQuantity}</td>
                    <td className="px-4 py-3 text-right text-xs text-slate-500">{v.lowStockThreshold}</td>
                    <td className="px-4 py-3">
                      <span className={`badge ${statusBadgeClass(v.status)}`}>
                        {statusLabel(v.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustTarget(v);
                          setAdjustDelta("");
                          setAdjustType("ADJUSTMENT");
                          setAdjustReason("");
                          setAdjustReference("");
                        }}
                        className="text-xs font-semibold text-orange-600"
                      >
                        Adjust
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs">
              <span className="text-slate-500">
                Page {inventory.pagination.page} of {inventory.pagination.totalPages} ·{" "}
                {inventory.pagination.total} variants
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy || page <= 1}
                  onClick={() => void reloadStock({ page: page - 1 })}
                  className="btn-secondary px-2.5 py-1"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={busy || page >= inventory.pagination.totalPages}
                  onClick={() => void reloadStock({ page: page + 1 })}
                  className="btn-secondary px-2.5 py-1"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {tab === "movements" && (
        <div className="card overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Variant</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Change</th>
                <th className="px-4 py-3 text-right">Before → After</th>
                <th className="px-4 py-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No stock movements recorded yet.
                  </td>
                </tr>
              )}
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                    {formatDate(m.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-xs font-medium text-slate-900">{m.productName}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {m.variantSku} · {m.variantTitle}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs">{statusLabel(m.type)}</td>
                  <td
                    className={`px-4 py-3 text-right font-bold ${
                      m.quantityDelta > 0 ? "text-emerald-700" : "text-red-700"
                    }`}
                  >
                    {m.quantityDelta > 0 ? "+" : ""}
                    {m.quantityDelta}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-slate-500">
                    {m.quantityBefore} → {m.quantityAfter}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {m.reason}
                    {m.reference && <span className="ml-1 font-mono text-slate-400">({m.reference})</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "suppliers" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <form onSubmit={submitSupplier} noValidate className="card space-y-3 p-4">
            <h2 className="text-sm font-bold text-slate-900">Add supplier</h2>
            <input
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              placeholder="Supplier name"
              required
              className="input"
              aria-label="Supplier name"
            />
            <input
              value={supplierContact}
              onChange={(e) => setSupplierContact(e.target.value)}
              placeholder="Contact person"
              className="input"
              aria-label="Contact person"
            />
            <input
              type="email"
              value={supplierEmail}
              onChange={(e) => setSupplierEmail(e.target.value)}
              placeholder="Email"
              className="input"
              aria-label="Supplier email"
            />
            <input
              value={supplierPhone}
              onChange={(e) => setSupplierPhone(e.target.value)}
              placeholder="Phone"
              className="input"
              aria-label="Supplier phone"
            />
            <input
              value={supplierAddress}
              onChange={(e) => setSupplierAddress(e.target.value)}
              placeholder="Address"
              className="input"
              aria-label="Supplier address"
            />
            <button type="submit" disabled={busy} className="btn-primary text-sm">
              Add supplier
            </button>
          </form>
          <div className="card overflow-x-auto lg:col-span-2">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3 text-right">Purchase orders</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-slate-500">
                      No suppliers yet.
                    </td>
                  </tr>
                )}
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{s.name}</p>
                      <p className="text-xs text-slate-500">{s.address ?? "—"}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p>{s.contactName ?? "—"}</p>
                      <p>{s.email ?? ""}</p>
                      <p>{s.phone ?? ""}</p>
                    </td>
                    <td className="px-4 py-3 text-right">{s.purchaseOrderCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "purchase-orders" && (
        <div className="space-y-4">
          <form onSubmit={submitPurchaseOrder} noValidate className="card space-y-3 p-4">
            <h2 className="text-sm font-bold text-slate-900">New purchase order</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="po-supplier" className="mb-1 block text-xs font-semibold text-slate-600">
                  Supplier
                </label>
                <select
                  id="po-supplier"
                  value={poSupplierId}
                  onChange={(e) => setPoSupplierId(e.target.value)}
                  required
                  className="input"
                >
                  <option value="">Select supplier</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="po-expected" className="mb-1 block text-xs font-semibold text-slate-600">
                  Expected date (optional)
                </label>
                <input
                  id="po-expected"
                  type="date"
                  value={poExpected}
                  onChange={(e) => setPoExpected(e.target.value)}
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="po-notes" className="mb-1 block text-xs font-semibold text-slate-600">
                  Notes (optional)
                </label>
                <input
                  id="po-notes"
                  value={poNotes}
                  onChange={(e) => setPoNotes(e.target.value)}
                  className="input"
                />
              </div>
            </div>
            <div className="space-y-2">
              {poItems.map((item, index) => (
                <div key={index} className="grid gap-2 sm:grid-cols-12">
                  <select
                    value={item.variantId}
                    onChange={(e) => {
                      const next = [...poItems];
                      next[index] = { ...item, variantId: e.target.value };
                      setPoItems(next);
                    }}
                    className="input sm:col-span-6"
                    aria-label={`Variant for line ${index + 1}`}
                  >
                    <option value="">Select variant</option>
                    {inventory.items.map((v) => (
                      <option key={v.variantId} value={v.variantId}>
                        {v.product.name} — {v.title} ({v.sku})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(e) => {
                      const next = [...poItems];
                      next[index] = { ...item, quantity: e.target.value };
                      setPoItems(next);
                    }}
                    placeholder="Qty"
                    className="input sm:col-span-2"
                    aria-label={`Quantity for line ${index + 1}`}
                  />
                  <input
                    type="number"
                    min={0}
                    value={item.unitCost}
                    onChange={(e) => {
                      const next = [...poItems];
                      next[index] = { ...item, unitCost: e.target.value };
                      setPoItems(next);
                    }}
                    placeholder="Unit cost"
                    className="input sm:col-span-3"
                    aria-label={`Unit cost for line ${index + 1}`}
                  />
                  <button
                    type="button"
                    onClick={() => setPoItems(poItems.filter((_, i) => i !== index))}
                    className="text-xs font-semibold text-red-600 sm:col-span-1"
                    aria-label={`Remove line ${index + 1}`}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPoItems([...poItems, { variantId: "", quantity: "1", unitCost: "" }])}
                className="btn-secondary text-xs"
              >
                + Add line
              </button>
              <button type="submit" disabled={busy} className="btn-primary text-sm">
                Create purchase order
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {purchaseOrders.length === 0 && (
              <div className="card p-6 text-sm text-slate-500">No purchase orders yet.</div>
            )}
            {purchaseOrders.map((po) => (
              <div key={po.id} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-bold text-slate-900">{po.reference}</p>
                    <p className="text-xs text-slate-500">
                      {po.supplier.name} · created {formatDate(po.createdAt)}
                      {po.expectedAt ? ` · expected ${formatDate(po.expectedAt)}` : ""}
                    </p>
                    {po.notes && <p className="mt-1 text-xs text-slate-500">{po.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`badge ${statusBadgeClass(po.status)}`}>
                      {statusLabel(po.status)}
                    </span>
                    {po.status === "DRAFT" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => approvePurchaseOrder(po)}
                        className="btn-primary px-2.5 py-1 text-xs"
                      >
                        Approve
                      </button>
                    )}
                    {(po.status === "APPROVED" || po.status === "PARTIALLY_RECEIVED") && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => receivePurchaseOrder(po)}
                        className="btn-primary px-2.5 py-1 text-xs"
                      >
                        Receive all
                      </button>
                    )}
                  </div>
                </div>
                <ul className="mt-3 divide-y divide-slate-100 text-xs">
                  {po.items.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                      <span>
                        <span className="font-medium text-slate-900">{item.productName}</span>{" "}
                        <span className="text-slate-500">
                          {item.variantTitle} · {item.variantSku}
                        </span>
                      </span>
                      <span className="text-right text-slate-600">
                        {item.receivedQuantity}/{item.quantity} received ·{" "}
                        {formatMoney(item.unitCost)} each
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
