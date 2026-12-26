import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import "./globals.css";
import {
  GUEST_CART_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  serverApiSafe,
} from "@/lib/server-api";
import type { CartView } from "@/lib/types";
import HeaderUser from "@/components/HeaderUser";
import SearchBox from "@/components/SearchBox";
import StorefrontOnly from "@/components/StorefrontOnly";

export const metadata: Metadata = {
  title: {
    default: "ShopKart Uganda — Online Shopping for Electronics, Fashion & More",
    template: "%s | ShopKart",
  },
  description:
    "ShopKart is Uganda's online store for smartphones, laptops, fashion, home essentials and more. Secure payment, mobile money and cash on delivery.",
};

type HeaderProfile = {
  fullName: string;
  status: string;
};

type HeaderWishlist = { itemCount: number };

async function getHeaderData() {
  try {
    const store = await cookies();
    const hasSession = Boolean(store.get(SESSION_COOKIE_NAME)?.value);
    const hasGuestCart = Boolean(store.get(GUEST_CART_COOKIE_NAME)?.value);
    // First-time visitors carry neither cookie: skip the personalised API calls
    // instead of paying for guaranteed-empty responses on every page view.
    if (!hasSession && !hasGuestCart) {
      return { user: null, cartCount: 0, wishlistCount: 0 };
    }
    const [me, cart] = await Promise.all([
      hasSession ? serverApiSafe<HeaderProfile>("/api/me") : Promise.resolve(null),
      serverApiSafe<CartView>("/api/cart"),
    ]);
    const user = me?.ok ? me.data : null;
    const cartCount = cart.ok ? cart.data.summary.itemCount : 0;
    let wishlistCount = 0;
    if (user && user.status === "ACTIVE") {
      const wishlists = await serverApiSafe<HeaderWishlist[]>("/api/wishlists");
      if (wishlists.ok) {
        wishlistCount = wishlists.data.reduce((sum, w) => sum + w.itemCount, 0);
      }
    }
    return {
      user,
      cartCount,
      wishlistCount,
    };
  } catch {
    return { user: null, cartCount: 0, wishlistCount: 0 };
  }
}

const navLinks = [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop" },
  { href: "/deals", label: "Deals" },
  { href: "/best-sellers", label: "Best Sellers" },
  { href: "/new-arrivals", label: "New Arrivals" },
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact Us" },
];

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, cartCount, wishlistCount } = await getHeaderData();
  const displayName = user ? (user.status === "ACTIVE" ? user.fullName : null) : null;

  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        <StorefrontOnly>
        <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="full-bleed flex flex-wrap items-center gap-3 py-3 md:flex-nowrap">
            <Link href="/" className="flex shrink-0 items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-600 text-lg font-black text-white">
                S
              </span>
              <span className="text-xl font-extrabold tracking-tight text-slate-900">
                Shop<span className="text-orange-600">Kart</span>
              </span>
            </Link>

            <SearchBox />

            <div className="ml-auto flex items-center gap-4">
              <HeaderUser name={displayName} />
              <Link
                href="/wishlist"
                aria-label="Wishlist"
                className="relative flex items-center text-slate-700 hover:text-orange-600"
              >
                <span aria-hidden className="text-xl leading-none">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
                    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
                  </svg>
                </span>
                {wishlistCount > 0 && (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-600 px-1 text-[10px] font-bold text-white">
                    {wishlistCount}
                  </span>
                )}
              </Link>
              <Link
                href="/account#notifications"
                aria-label="Notifications"
                className="hidden items-center text-slate-700 hover:text-orange-600 sm:flex"
              >
                <span aria-hidden className="text-lg leading-none">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
                    <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.7 21a2 2 0 0 1-3.4 0" />
                  </svg>
                </span>
              </Link>
              <Link
                href="/cart"
                aria-label={`Cart with ${cartCount} item${cartCount === 1 ? "" : "s"}`}
                className="relative flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <span aria-hidden>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
                    <circle cx="9" cy="21" r="1" />
                    <circle cx="20" cy="21" r="1" />
                    <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" />
                  </svg>
                </span>
                <span className="hidden sm:inline">Cart</span>
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1 text-[11px] font-bold">
                  {cartCount}
                </span>
              </Link>
            </div>
          </div>
          <nav className="border-t border-slate-100 bg-white">
            <div className="full-bleed flex items-center gap-5 overflow-x-auto py-2 text-sm font-medium text-slate-600">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="whitespace-nowrap py-1 hover:text-orange-600"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </nav>
        </header>
        </StorefrontOnly>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">{children}</main>

        <StorefrontOnly>
        <footer className="mt-10 border-t border-slate-200 bg-slate-900 text-slate-300">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-lg font-extrabold text-white">
                Shop<span className="text-orange-500">Kart</span>
              </p>
              <p className="mt-2 text-sm text-slate-400">
                Shop online across Uganda with Mobile Money, card payments and cash on delivery.
              </p>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold text-white">Shop</p>
              <ul className="space-y-1 text-sm">
                <li><Link href="/shop" className="hover:text-white">All products</Link></li>
                <li><Link href="/deals" className="hover:text-white">Deals</Link></li>
                <li><Link href="/best-sellers" className="hover:text-white">Best sellers</Link></li>
                <li><Link href="/new-arrivals" className="hover:text-white">New arrivals</Link></li>
              </ul>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold text-white">Account</p>
              <ul className="space-y-1 text-sm">
                <li><Link href="/account" className="hover:text-white">My account</Link></li>
                <li><Link href="/cart" className="hover:text-white">Cart</Link></li>
                <li><Link href="/wishlist" className="hover:text-white">Wishlist</Link></li>
                <li><Link href="/login" className="hover:text-white">Sign in</Link></li>
              </ul>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold text-white">Contact us</p>
              <ul className="space-y-1 text-sm text-slate-400">
                <li>Email: support@shopkart.ug</li>
                <li>Phone: +256 700 000 000</li>
                <li>Kampala, Uganda</li>
                <li>Mon–Sat, 8:00–20:00</li>
              </ul>
            </div>
          </div>
          <div className="border-t border-slate-800 py-4 text-center text-xs text-slate-500">
            © {new Date().getFullYear()} ShopKart. All rights reserved.
          </div>
        </footer>
        </StorefrontOnly>
      </body>
    </html>
  );
}
