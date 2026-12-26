import CheckoutClient from "@/components/CheckoutClient";
import { serverApiSafe } from "@/lib/server-api";
import type { CartView } from "@/lib/types";

export const metadata = { title: "Checkout" };
export const dynamic = "force-dynamic";

type Me = {
  fullName: string;
  email: string | null;
  phone: string | null;
  status: string;
};

export default async function CheckoutPage() {
  const [me, cart] = await Promise.all([
    serverApiSafe<Me>("/api/me"),
    serverApiSafe<CartView>("/api/cart"),
  ]);
  const signedIn = me.ok && me.data.status === "ACTIVE";
  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold text-slate-900 sm:text-3xl">Checkout</h1>
      <CheckoutClient
        defaultName={signedIn ? (me.ok ? me.data.fullName : "") : ""}
        defaultEmail={signedIn && me.ok ? (me.data.email ?? "") : ""}
        defaultPhone={signedIn && me.ok ? (me.data.phone ?? "") : ""}
        isSignedIn={signedIn}
        couponCode={cart.ok ? (cart.data.coupon?.valid ? cart.data.coupon.code : null) : null}
      />
    </div>
  );
}
