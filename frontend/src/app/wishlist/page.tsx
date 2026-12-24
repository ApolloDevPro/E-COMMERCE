import { redirect } from "next/navigation";
import WishlistClient from "@/components/WishlistClient";
import { ServerApiError, serverApi } from "@/lib/server-api";
import type { WishlistView } from "@/components/WishlistClient";

export const metadata = { title: "My wishlist" };
export const dynamic = "force-dynamic";

export default async function WishlistPage() {
  let wishlists: WishlistView[];
  try {
    wishlists = await serverApi<WishlistView[]>("/api/wishlists");
  } catch (error) {
    if (
      error instanceof ServerApiError &&
      (error.status === 401 ||
        error.status === 403 ||
        error.code === "ACCOUNT_NOT_ACTIVE" ||
        error.code === "ACCOUNT_DELETION_REQUESTED")
    ) {
      redirect("/login?next=/wishlist");
    }
    throw error;
  }
  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold text-slate-900 sm:text-3xl">My wishlists</h1>
      <WishlistClient initial={wishlists} />
    </div>
  );
}
