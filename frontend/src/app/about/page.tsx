import Link from "next/link";

export const metadata = { title: "About ShopKart" };

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl py-6">
      <h1 className="text-3xl font-bold text-slate-900">About ShopKart</h1>
      <p className="mt-4 text-slate-600">
        ShopKart is an online marketplace made for Ugandan shoppers and sellers. We bring
        together electronics, fashion, home and living, beauty, groceries, sports and more in one
        simple storefront — with prices in Ugandan Shillings, delivery across the country and
        mobile-friendly browsing.
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <div className="card p-4">
          <h2 className="font-semibold text-slate-900">Wide catalogue</h2>
          <p className="mt-1 text-sm text-slate-600">
            Browse curated categories, compare variants and find deals updated regularly.
          </p>
        </div>
        <div className="card p-4">
          <h2 className="font-semibold text-slate-900">Secure accounts</h2>
          <p className="mt-1 text-sm text-slate-600">
            Email or phone verification, optional two-factor codes and session management.
          </p>
        </div>
        <div className="card p-4">
          <h2 className="font-semibold text-slate-900">Shop your way</h2>
          <p className="mt-1 text-sm text-slate-600">
            Save products to wishlists, keep items for later and use coupons at checkout.
          </p>
        </div>
      </div>
      <p className="mt-8 text-sm text-slate-500">
        Questions? Visit our{" "}
        <Link href="/contact" className="font-medium text-orange-600 hover:text-orange-700">
          contact page
        </Link>
        .
      </p>
    </div>
  );
}
