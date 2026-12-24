import CartClient from "@/components/CartClient";
import { serverApi } from "@/lib/server-api";
import type { CartView } from "@/lib/types";

export const metadata = { title: "Shopping cart" };
export const dynamic = "force-dynamic";

export default async function CartPage() {
  const view = await serverApi<CartView>("/api/cart");
  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold text-slate-900 sm:text-3xl">Shopping cart</h1>
      <CartClient initial={view} />
    </div>
  );
}
