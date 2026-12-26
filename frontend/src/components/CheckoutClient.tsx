"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import type { CheckoutPreview, OrderView, PaymentView } from "@/lib/commerce-types";

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `chk-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

type PlacedResult = {
  order: OrderView;
  payment: PaymentView | null;
};

export default function CheckoutClient({
  defaultName,
  defaultEmail,
  defaultPhone,
  isSignedIn,
  couponCode,
}: {
  defaultName: string;
  defaultEmail: string;
  defaultPhone: string;
  isSignedIn: boolean;
  couponCode: string | null;
}) {
  const router = useRouter();
  const [preview, setPreview] = useState<CheckoutPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [methodId, setMethodId] = useState<string | null>(null);
  const [zoneId, setZoneId] = useState<string | null>(null);
  const [district, setDistrict] = useState("");

  const [customerName, setCustomerName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [phone, setPhone] = useState(defaultPhone);
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [notes, setNotes] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<PlacedResult | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [simulateMessage, setSimulateMessage] = useState<string | null>(null);
  const idempotencyKey = useRef<string>(newIdempotencyKey());
  const initialized = useRef(false);

  const loadPreview = useCallback(
    async (selection: { methodId: string | null; zoneId: string | null; districtName: string }) => {
      try {
        const data = await apiJson<CheckoutPreview>("/api/checkout/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            deliveryMethodId: selection.methodId || undefined,
            deliveryZoneId: selection.zoneId || undefined,
            district: selection.districtName || undefined,
          }),
        });
        setPreview(data);
        if (!initialized.current) {
          initialized.current = true;
          setMethodId(data.delivery.deliveryMethodId ?? data.deliveryMethods[0]?.id ?? null);
          if (data.delivery.deliveryZoneId) {
            setZoneId(data.delivery.deliveryZoneId);
            const zone = data.deliveryZones.find((z) => z.id === data.delivery.deliveryZoneId);
            if (zone && zone.districts.length > 0) setDistrict(zone.districts[0]);
          }
          const firstAvailable = data.paymentMethods.find((m) => !m.unavailableReason);
          setPaymentMethod(firstAvailable?.value ?? "");
        }
      } catch (err) {
        setPreviewError(err instanceof ApiError ? err.message : "Could not load checkout details.");
      } finally {
        setLoadingPreview(false);
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (cancelled) return;
      await loadPreview({ methodId: null, zoneId: null, districtName: "" });
    })();
    return () => {
      cancelled = true;
    };
  }, [loadPreview]);

  function chooseMethod(nextId: string) {
    setMethodId(nextId);
    setSimulateMessage(null);
    setPreviewError(null);
    void loadPreview({ methodId: nextId, zoneId, districtName: district });
  }

  function chooseZone(nextId: string) {
    const nextZoneId = nextId || null;
    setZoneId(nextZoneId);
    const zone = preview?.deliveryZones.find((z) => z.id === nextId);
    const nextDistrict =
      zone && zone.districts.length > 0 && !zone.districts.includes(district)
        ? zone.districts[0]
        : district;
    if (nextDistrict !== district) setDistrict(nextDistrict);
    setPreviewError(null);
    void loadPreview({ methodId, zoneId: nextZoneId, districtName: nextDistrict });
  }

  function chooseDistrict(nextDistrict: string) {
    setDistrict(nextDistrict);
    const zone = preview?.deliveryZones.find((z) => z.districts.includes(nextDistrict));
    const nextZoneId = zone?.id ?? zoneId;
    setZoneId(nextZoneId);
    setPreviewError(null);
    void loadPreview({ methodId, zoneId: nextZoneId, districtName: nextDistrict });
  }

  const districtsByZone = useMemo(() => {
    if (!preview) return [];
    return preview.deliveryZones.filter((z) => z.districts.length > 0);
  }, [preview]);

  async function placeOrder(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await apiJson<PlacedResult>("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          email,
          phone,
          deliveryMethodId: methodId,
          deliveryZoneId: zoneId || null,
          shippingAddress: {
            fullName: customerName,
            phone,
            line1,
            line2: line2 || null,
            city,
            district,
            notes: notes || null,
          },
          paymentMethod,
          couponCode: couponCode || null,
          notes: notes || null,
          deliveryInstructions: deliveryInstructions || null,
          idempotencyKey: idempotencyKey.current,
        }),
      });
      setPlaced(result);
      router.refresh();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not place your order. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function simulatePayment(reference: string) {
    setSimulating(true);
    setSimulateMessage(null);
    try {
      await apiJson(`/api/payments/${encodeURIComponent(reference)}/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      setSimulateMessage("Payment received! Your order is now confirmed.");
      router.refresh();
      if (placed) {
        const orderStatus = placed.order.status;
        setPlaced({
          ...placed,
          order: {
            ...placed.order,
            status: orderStatus === "AWAITING_PAYMENT" || orderStatus === "PENDING" ? "CONFIRMED" : orderStatus,
            paymentStatus: "SUCCESSFUL",
            paymentMethodLabel: placed.order.paymentMethodLabel,
          },
        });
      }
    } catch (err) {
      setSimulateMessage(err instanceof ApiError ? err.message : "Could not complete the payment.");
    } finally {
      setSimulating(false);
    }
  }

  if (placed) {
    const { order, payment } = placed;
    const pendingPayment = order.payments.find((p) => p.status === "PENDING") ?? payment;
    return (
      <div className="mx-auto max-w-3xl space-y-4 sm:space-y-5">
        <div className="card p-4 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600">
            Order placed
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Thank you for your order!</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your order number is{" "}
            <strong className="font-mono text-slate-900">{order.orderNumber}</strong>. A
            confirmation has been sent to {order.customer.email}.
          </p>
          <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            <div className="flex justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
              <dt className="text-slate-600">Status</dt>
              <dd className="font-semibold text-slate-900">{order.statusLabel}</dd>
            </div>
            <div className="flex justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
              <dt className="text-slate-600">Total</dt>
              <dd className="font-semibold text-slate-900">
                {formatMoney(order.totals.grandTotal, order.currency)}
              </dd>
            </div>
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            {isSignedIn ? (
              <Link href={`/orders/${order.orderNumber}`} className="btn-primary text-sm">
                View your order
              </Link>
            ) : (
              <Link
                href={`/orders/track?orderNumber=${encodeURIComponent(order.orderNumber)}&email=${encodeURIComponent(order.customer.email)}`}
                className="btn-primary text-sm"
              >
                Track your order
              </Link>
            )}
            <Link href="/shop" className="btn-secondary text-sm">
              Continue shopping
            </Link>
          </div>
        </div>

        {pendingPayment && pendingPayment.status === "PENDING" && pendingPayment.instructions && (
          <div className="card p-4 sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">{pendingPayment.instructions.title}</h2>
            <p className="mt-1 text-sm text-slate-600">
              Reference{" "}
              <strong className="font-mono text-slate-900">{pendingPayment.reference}</strong> ·{" "}
              {formatMoney(pendingPayment.amount, pendingPayment.currency)}
            </p>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
              {pendingPayment.instructions.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {pendingPayment.devSimulate && (
              <div className="mt-4 rounded-lg border border-dashed border-orange-300 bg-orange-50 p-3">
                <p className="text-xs font-semibold text-orange-800">
                  Development mode: payment simulation is available.
                </p>
                <button
                  type="button"
                  disabled={simulating}
                  onClick={() => void simulatePayment(pendingPayment.reference)}
                  className="btn-primary mt-2 text-sm"
                >
                  {simulating ? "Processing..." : "Simulate successful payment"}
                </button>
              </div>
            )}
            {simulateMessage && (
              <p className="mt-3 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">
                {simulateMessage}
              </p>
            )}
          </div>
        )}

        {order.paymentMethod === "CASH_ON_DELIVERY" && (
          <div className="card p-4 sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">Cash on delivery</h2>
            <p className="mt-1 text-sm text-slate-600">
              Please have {formatMoney(order.totals.grandTotal, order.currency)} ready to pay the
              rider when your order arrives.
            </p>
          </div>
        )}
      </div>
    );
  }

  if (loadingPreview && !preview) {
    return <p className="text-sm text-slate-500">Loading checkout…</p>;
  }

  if (previewError && !preview) {
    return (
      <div className="card p-6">
        <p className="text-sm text-red-700">{previewError}</p>
        <Link href="/cart" className="btn-secondary mt-4 text-sm">
          Back to cart
        </Link>
      </div>
    );
  }

  if (!preview) return null;

  const currency = preview.currency;
  const selectedPayment = preview.paymentMethods.find((m) => m.value === paymentMethod);

  if (preview.items.length === 0) {
    return (
      <div className="card p-8 text-center">
        <h2 className="text-lg font-semibold text-slate-900">Your cart is empty</h2>
        <p className="mt-1 text-sm text-slate-500">Add products to your cart before checking out.</p>
        <Link href="/shop" className="btn-primary mt-4 inline-flex">
          Start shopping
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={placeOrder} className="grid gap-6 sm:gap-8 lg:grid-cols-3">
      <div className="min-w-0 space-y-4 sm:space-y-6 lg:col-span-2">
        {(error || previewError) && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error ?? previewError}</p>
        )}
        {!preview.canCheckout && preview.blockers.length > 0 && (
          <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            <p className="font-semibold">Before you can place this order:</p>
            <ul className="mt-1 list-disc pl-5">
              {preview.blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>
        )}

        <section className="card p-4 sm:p-5">
          <h2 className="text-lg font-bold text-slate-900">1. Contact &amp; delivery details</h2>
          {!isSignedIn && (
            <p className="mt-1 text-xs text-slate-500">
              You are checking out as a guest. We will email you a secure link to track your order.
            </p>
          )}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="co-name" className="mb-1 block text-sm font-medium text-slate-700">
                Full name
              </label>
              <input
                id="co-name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                required
                minLength={2}
                className="input"
              />
            </div>
            <div>
              <label htmlFor="co-phone" className="mb-1 block text-sm font-medium text-slate-700">
                Phone number
              </label>
              <input
                id="co-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                minLength={7}
                className="input"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="co-email" className="mb-1 block text-sm font-medium text-slate-700">
                Email address
              </label>
              <input
                id="co-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="input"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="co-line1" className="mb-1 block text-sm font-medium text-slate-700">
                Street address
              </label>
              <input
                id="co-line1"
                value={line1}
                onChange={(e) => setLine1(e.target.value)}
                required
                minLength={3}
                placeholder="Plot / house number and street"
                className="input"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="co-line2" className="mb-1 block text-sm font-medium text-slate-700">
                Apartment, building, landmark (optional)
              </label>
              <input
                id="co-line2"
                value={line2}
                onChange={(e) => setLine2(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label htmlFor="co-city" className="mb-1 block text-sm font-medium text-slate-700">
                Town / city
              </label>
              <input
                id="co-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
                minLength={2}
                className="input"
              />
            </div>
            <div>
              <label htmlFor="co-district" className="mb-1 block text-sm font-medium text-slate-700">
                District
              </label>
              {districtsByZone.length > 0 ? (
                <>
                  <select
                    id="co-district"
                    value={district}
                    onChange={(e) => chooseDistrict(e.target.value)}
                    required
                    className="input"
                  >
                    <option value="">Choose a district</option>
                    {districtsByZone.map((zone) => (
                      <optgroup key={zone.id} label={zone.name}>
                        {zone.districts.map((d) => (
                          <option key={`${zone.id}-${d}`} value={d}>
                            {d}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-slate-500">
                    Not listed? Choose the closest district or select a delivery zone below.
                  </p>
                </>
              ) : (
                <input
                  id="co-district"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  required
                  minLength={2}
                  className="input"
                />
              )}
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="co-instructions" className="mb-1 block text-sm font-medium text-slate-700">
                Delivery instructions (optional)
              </label>
              <input
                id="co-instructions"
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                className="input"
              />
            </div>
          </div>
        </section>

        <section className="card p-4 sm:p-5">
          <h2 className="text-lg font-bold text-slate-900">2. Delivery method</h2>
          <div className="mt-3 space-y-2">
            {preview.deliveryMethods.length === 0 && (
              <p className="text-sm text-slate-500">No delivery methods are available right now.</p>
            )}
            {preview.deliveryMethods.map((method) => (
              <label
                key={method.id}
                className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3 text-sm transition ${
                  methodId === method.id
                    ? "border-orange-400 bg-orange-50"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <span className="flex min-w-0 items-start gap-2">
                  <input
                    type="radio"
                    name="deliveryMethod"
                    className="mt-1 shrink-0"
                    checked={methodId === method.id}
                    onChange={() => chooseMethod(method.id)}
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold text-slate-900">{method.name}</span>
                    {method.description && (
                      <span className="block text-xs text-slate-500">{method.description}</span>
                    )}
                    <span className="block text-xs text-slate-500">
                      {method.estimatedMinDays === method.estimatedMaxDays
                        ? `${method.estimatedMinDays} day(s)`
                        : `${method.estimatedMinDays}–${method.estimatedMaxDays} days`}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 whitespace-nowrap font-semibold text-slate-900">
                  {method.fee <= 0 ? "Free" : formatMoney(method.fee, currency)}
                </span>
              </label>
            ))}
          </div>
          {preview.delivery.estimatedEarliest && preview.delivery.estimatedLatest && (
            <p className="mt-3 text-xs text-slate-500">
              Estimated delivery: {formatDate(preview.delivery.estimatedEarliest)} –{" "}
              {formatDate(preview.delivery.estimatedLatest)}
            </p>
          )}
          {preview.deliveryZones.length > 0 && (
            <div className="mt-4">
              <label htmlFor="co-zone" className="mb-1 block text-sm font-medium text-slate-700">
                Delivery zone
              </label>
              <select
                id="co-zone"
                value={zoneId ?? ""}
                onChange={(e) => chooseZone(e.target.value)}
                className="input"
              >
                <option value="">Not sure / outside listed zones</option>
                {preview.deliveryZones.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.name} ({zone.districts.join(", ")})
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>

        <section className="card p-4 sm:p-5">
          <h2 className="text-lg font-bold text-slate-900">3. Payment method</h2>
          <div className="mt-3 space-y-2">
            {preview.paymentMethods.map((method) => (
              <label
                key={method.value}
                className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${
                  method.unavailableReason
                    ? "cursor-not-allowed border-slate-200 bg-slate-50 opacity-60"
                    : paymentMethod === method.value
                      ? "cursor-pointer border-orange-400 bg-orange-50"
                      : "cursor-pointer border-slate-200 hover:border-slate-300"
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  className="mt-1"
                  value={method.value}
                  checked={paymentMethod === method.value}
                  disabled={Boolean(method.unavailableReason)}
                  onChange={() => setPaymentMethod(method.value)}
                />
                <span>
                  <span className="block font-semibold text-slate-900">{method.label}</span>
                  {method.unavailableReason && (
                    <span className="block text-xs text-amber-700">{method.unavailableReason}</span>
                  )}
                </span>
              </label>
            ))}
          </div>
          {selectedPayment?.value === "CASH_ON_DELIVERY" && (
            <p className="mt-3 text-xs text-slate-500">
              Pay the rider in cash when your order arrives. Please have the exact amount ready.
            </p>
          )}
          <div className="mt-4">
            <label htmlFor="co-notes" className="mb-1 block text-sm font-medium text-slate-700">
              Order notes (optional)
            </label>
            <textarea
              id="co-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="input"
            />
          </div>
        </section>
      </div>

      <aside className="lg:sticky lg:top-32 lg:self-start">
        <div className="card p-4 sm:p-5">
          <h2 className="text-lg font-bold text-slate-900">Order summary</h2>
          <ul className="mt-3 divide-y divide-slate-100">
            {preview.items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-2">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                  {item.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.image} alt={item.productName} className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 text-sm font-medium text-slate-900">{item.productName}</p>
                  <p className="text-xs text-slate-500">Qty {item.quantity}</p>
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  {formatMoney(item.lineTotal, currency)}
                </p>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-2 border-t border-slate-200 pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600">Items ({preview.summary.itemCount})</dt>
              <dd className="font-medium">{formatMoney(preview.summary.subtotal, currency)}</dd>
            </div>
            {preview.summary.catalogSavings > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Catalogue savings</dt>
                <dd>−{formatMoney(preview.summary.catalogSavings, currency)}</dd>
              </div>
            )}
            {preview.summary.couponDiscount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Coupon{preview.summary.couponCode ? ` (${preview.summary.couponCode})` : ""}</dt>
                <dd>−{formatMoney(preview.summary.couponDiscount, currency)}</dd>
              </div>
            )}
            {preview.summary.tax > 0 && (
              <div className="flex justify-between">
                <dt className="text-slate-600">Tax</dt>
                <dd>{formatMoney(preview.summary.tax, currency)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-slate-600">Delivery</dt>
              <dd>
                {preview.summary.deliveryFee <= 0
                  ? "Free"
                  : formatMoney(preview.summary.deliveryFee, currency)}
              </dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold">
              <dt>Total</dt>
              <dd>{formatMoney(preview.summary.grandTotal, currency)}</dd>
            </div>
          </dl>

          <button
            type="submit"
            disabled={busy || !preview.canCheckout || !methodId || !paymentMethod || !district}
            className="btn-primary mt-4 w-full"
          >
            {busy ? "Placing order..." : "Place order"}
          </button>
          <Link href="/cart" className="mt-3 block text-center text-sm text-orange-600 hover:text-orange-700">
            Back to cart
          </Link>
          <p className="mt-3 text-xs text-slate-500">
            By placing this order you agree to our{" "}
            <Link href="/pages/terms-of-service" className="underline">
              terms of service
            </Link>
            .
          </p>
        </div>
      </aside>
    </form>
  );
}
