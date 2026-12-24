"use client";

import { apiFetch } from "@/lib/api";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { formatMoney } from "@/lib/format";

export type WishlistItemView = {
  id: string;
  addedAt: string | Date;
  variantId: string | null;
  product: {
    id: string;
    name: string;
    slug: string;
    sku: string;
    price: number;
    discountPrice: number | null;
    currentPrice: number;
    currency: string;
    status: string;
    ratingAvg: number;
    ratingCount: number;
    image: { url: string; alt: string | null } | null;
    inStock: boolean;
    availability: string;
  };
};

export type WishlistView = {
  id: string;
  name: string;
  isDefault: boolean;
  sharingEnabled: boolean;
  shareToken: string | null;
  shareUrl: string | null;
  itemCount: number;
  items: WishlistItemView[];
  createdAt: string | Date;
};

export default function WishlistClient({ initial }: { initial: WishlistView[] }) {
  const router = useRouter();
  const [wishlists, setWishlists] = useState(initial);
  const [activeId, setActiveId] = useState(initial.find((w) => w.isDefault)?.id ?? initial[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newDefault, setNewDefault] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  const active = wishlists.find((w) => w.id === activeId) ?? wishlists[0] ?? null;

  async function refresh(messageText?: string) {
    const res = await apiFetch("/api/wishlists");
    const json = await res.json();
    if (res.ok) {
      const next = json.data as WishlistView[];
      setWishlists(next);
      if (!next.some((w) => w.id === activeId)) {
        setActiveId(next.find((w) => w.isDefault)?.id ?? next[0]?.id ?? "");
      }
      if (messageText) setMessage(messageText);
      router.refresh();
    }
  }

  async function run(action: () => Promise<Response>, successMessage?: string): Promise<boolean> {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await action();
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message ?? "Something went wrong");
        return false;
      }
      await refresh(successMessage);
      return true;
    } catch {
      setError("Network error. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function jsonInit(method: string, body?: unknown): RequestInit {
    return {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    };
  }

  async function createWishlist(event: FormEvent) {
    event.preventDefault();
    const ok = await run(
      () => apiFetch("/api/wishlists", jsonInit("POST", { name: newName, isDefault: newDefault })),
      "Wishlist created.",
    );
    if (ok) {
      setNewName("");
      setNewDefault(false);
    }
  }

  async function saveRename(wishlistId: string) {
    const ok = await run(
      () => apiFetch(`/api/wishlists/${wishlistId}`, jsonInit("PATCH", { name: renameValue })),
      "Wishlist renamed.",
    );
    if (ok) setRenaming(null);
  }

  async function toggleSharing(wishlist: WishlistView) {
    await run(
      () =>
        apiFetch(`/api/wishlists/${wishlist.id}/share`, jsonInit("POST", { enabled: !wishlist.sharingEnabled })),
      wishlist.sharingEnabled ? "Sharing disabled." : "Sharing enabled. Copy the link to share.",
    );
  }

  async function copyShareLink(wishlist: WishlistView) {
    if (!wishlist.shareUrl) return;
    const url = `${window.location.origin}${wishlist.shareUrl}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(wishlist.id);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setError(`Copy this link: ${url}`);
    }
  }

  return (
    <div className="space-y-4">
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

      <div className="grid gap-6 lg:grid-cols-4">
        <aside className="space-y-4">
          <div className="card p-4">
            <h2 className="mb-2 text-sm font-semibold text-slate-900">Your wishlists</h2>
            <ul className="space-y-1">
              {wishlists.map((wishlist) => (
                <li key={wishlist.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(wishlist.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${
                      active?.id === wishlist.id
                        ? "bg-orange-50 font-semibold text-orange-700"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="truncate">
                      {wishlist.name}
                      {wishlist.isDefault && (
                        <span className="ml-1 text-[10px] font-semibold uppercase text-slate-400">
                          default
                        </span>
                      )}
                    </span>
                    <span className="ml-2 text-xs text-slate-400">{wishlist.itemCount}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <form onSubmit={createWishlist} className="card space-y-3 p-4">
            <h2 className="text-sm font-semibold text-slate-900">New wishlist</h2>
            <div>
              <label htmlFor="wishlist-name" className="label">Name</label>
              <input
                id="wishlist-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={60}
                required
                className="input"
                placeholder="e.g. Birthday ideas"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={newDefault}
                onChange={(e) => setNewDefault(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Make this my default wishlist
            </label>
            <button type="submit" disabled={busy} className="btn-primary w-full">
              Create wishlist
            </button>
          </form>
        </aside>

        <section className="lg:col-span-3">
          {active ? (
            <div className="space-y-4">
              <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  {renaming === active.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void saveRename(active.id);
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        maxLength={60}
                        required
                        aria-label="Wishlist name"
                        className="input py-1"
                      />
                      <button type="submit" disabled={busy} className="btn-primary px-3 py-1 text-xs">
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenaming(null)}
                        className="text-xs text-slate-500"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <h2 className="text-lg font-bold text-slate-900">
                      {active.name}
                      {active.isDefault && (
                        <span className="badge ml-2 bg-orange-100 text-orange-700">Default</span>
                      )}
                    </h2>
                  )}
                  <p className="text-xs text-slate-500">
                    {active.itemCount} item{active.itemCount === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {renaming !== active.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setRenaming(active.id);
                        setRenameValue(active.name);
                      }}
                      className="btn-secondary px-3 py-1 text-xs"
                    >
                      Rename
                    </button>
                  )}
                  {!active.isDefault && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        run(
                          () => apiFetch(`/api/wishlists/${active.id}`, jsonInit("PATCH", { isDefault: true })),
                          "Default wishlist updated.",
                        )
                      }
                      className="btn-secondary px-3 py-1 text-xs"
                    >
                      Set as default
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => toggleSharing(active)}
                    className="btn-secondary px-3 py-1 text-xs"
                  >
                    {active.sharingEnabled ? "Disable sharing" : "Share list"}
                  </button>
                  {wishlists.length > 1 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Delete the wishlist "${active.name}"?`)) {
                          void run(
                            () => apiFetch(`/api/wishlists/${active.id}`, { method: "DELETE" }),
                            "Wishlist deleted.",
                          );
                        }
                      }}
                      className="px-3 py-1 text-xs font-medium text-red-600 hover:text-red-700"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>

              {active.sharingEnabled && active.shareUrl && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
                  <span>
                    Anyone with the link can view this wishlist:{" "}
                    <code className="break-all text-xs">{active.shareUrl}</code>
                  </span>
                  <button
                    type="button"
                    onClick={() => copyShareLink(active)}
                    className="btn-secondary px-3 py-1 text-xs"
                  >
                    {copied === active.id ? "Copied!" : "Copy link"}
                  </button>
                </div>
              )}

              {active.items.length === 0 ? (
                <div className="card p-8 text-center">
                  <p className="text-sm text-slate-500">
                    This wishlist is empty. Browse products and tap &ldquo;Add to wishlist&rdquo;.
                  </p>
                  <Link href="/shop" className="btn-primary mt-4 inline-flex">
                    Browse products
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {active.items.map((item) => {
                    const p = item.product;
                    return (
                      <article key={item.id} className="card flex flex-col overflow-hidden">
                        <Link href={`/products/${p.slug}`} className="block aspect-[4/3] bg-slate-100">
                          {p.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.image.url}
                              alt={p.image.alt ?? p.name}
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </Link>
                        <div className="flex flex-1 flex-col p-4">
                          <Link
                            href={`/products/${p.slug}`}
                            className="font-semibold text-slate-900 hover:text-orange-600"
                          >
                            {p.name}
                          </Link>
                          <div className="mt-1 flex items-baseline gap-2">
                            <span className="font-bold text-slate-900">
                              {formatMoney(p.currentPrice, p.currency)}
                            </span>
                            {p.discountPrice && p.discountPrice < p.price && (
                              <span className="text-xs text-slate-400 line-through">
                                {formatMoney(p.price, p.currency)}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {p.inStock ? "In stock" : "Out of stock"}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busy || !p.inStock}
                              onClick={() =>
                                run(
                                  () =>
                                    apiFetch(
                                      `/api/wishlists/${active.id}/items/${p.id}/move-to-cart`,
                                      { method: "POST" },
                                    ),
                                  `${p.name} moved to your cart.`,
                                )
                              }
                              className="btn-primary px-3 py-1 text-xs"
                            >
                              Move to cart
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                run(
                                  () =>
                                    apiFetch(`/api/wishlists/${active.id}/items/${p.id}`, {
                                      method: "DELETE",
                                    }),
                                  "Removed from wishlist.",
                                )
                              }
                              className="btn-secondary px-3 py-1 text-xs"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="card p-8 text-center text-sm text-slate-500">
              You do not have any wishlists yet.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
