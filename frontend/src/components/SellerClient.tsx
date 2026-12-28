"use client";

import { ApiError, apiJson } from "@/lib/api";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import SellerDashboard from "./seller/SellerDashboard";
import SellerFinance from "./seller/SellerFinance";
import SellerOnboarding from "./seller/SellerOnboarding";
import SellerOrders from "./seller/SellerOrders";
import SellerPayoutAccount from "./seller/SellerPayoutAccount";
import SellerProducts from "./seller/SellerProducts";
import SellerProfile from "./seller/SellerProfile";
import SellerReviews from "./seller/SellerReviews";
import type { SellerMeResponse, SellerTab } from "./seller/types";
import { Banner, errMessage } from "./seller/ui";

const TABS: Array<{ id: SellerTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "orders", label: "Orders" },
  { id: "products", label: "Products" },
  { id: "inventory", label: "Inventory" },
  { id: "earnings", label: "Earnings" },
  { id: "reviews", label: "Reviews" },
  { id: "payoutAccount", label: "Payout account" },
  { id: "profile", label: "Profile" },
];

export default function SellerClient() {
  const router = useRouter();
  const [me, setMe] = useState<SellerMeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<SellerTab>("overview");
  const [acceptBusy, setAcceptBusy] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiJson<SellerMeResponse>("/api/seller/me");
      setMe(data);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login?next=/seller");
        return;
      }
      setError(errMessage(err));
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function acceptAgreement() {
    if (!me) return;
    setAcceptBusy(true);
    setAcceptError(null);
    try {
      await apiJson("/api/seller/agreement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: me.agreementVersion, accepted: true }),
      });
      await load();
    } catch (err) {
      setAcceptError(errMessage(err));
    } finally {
      setAcceptBusy(false);
    }
  }

  if (loading && !me) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <p className="text-sm text-slate-500">Loading your seller account…</p>
      </div>
    );
  }

  if (error && !me) {
    return (
      <div className="mx-auto max-w-6xl space-y-3 px-4 py-10">
        <Banner tone="error">{error}</Banner>
        <button type="button" className="btn-secondary" onClick={() => void load()}>
          Retry
        </button>
      </div>
    );
  }

  if (!me) return null;
  const seller = me.seller;
  const approved = seller?.status === "APPROVED";
  const agreementOutdated = Boolean(
    seller &&
      (seller.agreementVersion !== me.agreementVersion || !seller.agreementCurrent),
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">
            ShopKart Marketplace
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {approved && seller ? seller.businessName : "Seller Centre"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {approved && seller
              ? `Seller dashboard · ${seller.statusLabel}${seller.commissionRate !== null ? ` · ${seller.commissionRate}% commission` : ""}`
              : seller
                ? `Application status: ${seller.statusLabel}`
                : "Apply to sell on ShopKart and manage your store."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {approved && seller && (
            <span className="badge bg-emerald-100 text-emerald-700">Approved seller</span>
          )}
          <a href="/" className="btn-secondary">
            Back to ShopKart
          </a>
        </div>
      </div>

      {approved && agreementOutdated && (
        <div className="mt-5 space-y-2">
          <Banner tone="warning">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                A newer version of the seller agreement ({me.agreementVersion}) is available.
                Accept it to keep submitting products and receiving payouts.
              </span>
              <button
                type="button"
                className="btn-primary"
                disabled={acceptBusy}
                onClick={() => void acceptAgreement()}
              >
                {acceptBusy ? "Please wait…" : `Accept version ${me.agreementVersion}`}
              </button>
            </div>
          </Banner>
          {acceptError && <Banner tone="error">{acceptError}</Banner>}
        </div>
      )}

      {approved && seller ? (
        <div className="mt-6 space-y-6">
          <nav
            aria-label="Seller sections"
            className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1"
          >
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-current={tab === item.id ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                  tab === item.id
                    ? "bg-orange-500 text-white"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {tab === "overview" && <SellerDashboard seller={seller} onNavigate={setTab} />}
          {tab === "orders" && <SellerOrders />}
          {tab === "products" && <SellerProducts mode="products" />}
          {tab === "inventory" && <SellerProducts mode="inventory" />}
          {tab === "earnings" && <SellerFinance />}
          {tab === "reviews" && <SellerReviews />}
          {tab === "payoutAccount" && <SellerPayoutAccount />}
          {tab === "profile" && <SellerProfile seller={seller} onChanged={load} />}
        </div>
      ) : (
        <div className="mt-6">
          <SellerOnboarding me={me} onChanged={load} />
        </div>
      )}
    </div>
  );
}
