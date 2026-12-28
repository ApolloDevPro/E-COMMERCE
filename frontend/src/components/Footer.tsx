import Link from "next/link";
import type { PublicSettings } from "@/lib/types";

const linkClass = "text-xs text-slate-400 transition-colors hover:text-orange-400";

function FooterHeading({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">{children}</p>
  );
}

export default function Footer({ settings }: { settings: PublicSettings | null }) {
  const email = settings?.contactEmail ?? "support@shopkart.ug";
  const phone = settings?.contactPhone ?? "+256 700 000 000";
  const address = settings?.contactAddress ?? "Kampala, Uganda";
  const whatsappNumber = settings?.supportWhatsApp?.replace(/[^0-9]/g, "");
  const hasSocials = Boolean(
    settings?.socialFacebook ||
      settings?.socialInstagram ||
      settings?.socialTwitter ||
      whatsappNumber,
  );

  return (
    <footer className="relative mt-8 overflow-hidden bg-slate-950 text-slate-300">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 right-0 h-72 w-72 rounded-full bg-orange-500/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-32 left-1/4 h-72 w-72 rounded-full bg-orange-500/5 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4">
        <div className="grid gap-6 border-b border-white/10 py-7 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-4">
            <Link href="/" className="inline-flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-600 text-sm font-black text-white">
                S
              </span>
              <span className="text-lg font-extrabold tracking-tight text-white">
                Shop<span className="text-orange-500">Kart</span>
              </span>
            </Link>
            <p className="mt-2.5 max-w-sm text-xs leading-relaxed text-slate-400">
              Uganda&apos;s online store for smartphones, laptops, fashion and home essentials —
              with Mobile Money, card payments and cash on delivery.
            </p>

            <ul className="mt-3 space-y-1.5 text-xs text-slate-400">
              <li className="flex items-start gap-2.5">
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="mt-0.5 h-4 w-4 shrink-0 text-orange-500"
                >
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m3 7 9 6 9-6" />
                </svg>
                <a href={`mailto:${email}`} className="transition-colors hover:text-white">
                  {email}
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="mt-0.5 h-4 w-4 shrink-0 text-orange-500"
                >
                  <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" />
                </svg>
                <a
                  href={`tel:${phone.replace(/[^0-9+]/g, "")}`}
                  className="transition-colors hover:text-white"
                >
                  {phone}
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="mt-0.5 h-4 w-4 shrink-0 text-orange-500"
                >
                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>{address}</span>
              </li>
            </ul>

            {hasSocials && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {whatsappNumber && (
                  <a
                    href={`https://wa.me/${whatsappNumber}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 ring-1 ring-inset ring-emerald-500/30 transition hover:bg-emerald-500/20"
                  >
                    <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5">
                      <path d="M17.5 14.4c-.3-.2-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-1 1.2-.2.2-.3.2-.6.1-.3-.2-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.5c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5-.1-.2-.7-1.6-.9-2.2-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.2-.3-.3-.6-.4ZM12 21.8a9.9 9.9 0 0 1-5-1.4l-.4-.2-3.7 1 1-3.6-.3-.4a9.9 9.9 0 0 1-1.5-5.3C2.1 6.5 6.5 2 12 2c2.6 0 5.1 1 7 2.9a9.8 9.8 0 0 1 2.9 7c0 5.4-4.4 9.9-9.9 9.9Zm8.4-18.3A11.8 11.8 0 0 0 12 0C5.5 0 .2 5.3.2 11.9c0 2.1.5 4.1 1.6 6L.1 24l6.3-1.7c1.7 1 3.7 1.4 5.7 1.4 6.6 0 11.9-5.3 11.9-11.9 0-3.2-1.2-6.2-3.5-8.4Z" />
                    </svg>
                    Chat on WhatsApp
                  </a>
                )}
                {settings?.socialFacebook && (
                  <a
                    href={settings.socialFacebook}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="ShopKart on Facebook"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/5 text-slate-300 ring-1 ring-inset ring-white/10 transition hover:bg-orange-600 hover:text-white"
                  >
                    <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5">
                      <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.9h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.78-1.63 1.57v1.89h2.78l-.45 2.9h-2.33V22c4.78-.76 8.44-4.92 8.44-9.94Z" />
                    </svg>
                  </a>
                )}
                {settings?.socialInstagram && (
                  <a
                    href={settings.socialInstagram}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="ShopKart on Instagram"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/5 text-slate-300 ring-1 ring-inset ring-white/10 transition hover:bg-orange-600 hover:text-white"
                  >
                    <svg
                      aria-hidden
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      className="h-3.5 w-3.5"
                    >
                      <rect x="3" y="3" width="18" height="18" rx="5" />
                      <circle cx="12" cy="12" r="4" />
                      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
                    </svg>
                  </a>
                )}
                {settings?.socialTwitter && (
                  <a
                    href={settings.socialTwitter}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="ShopKart on X"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/5 text-slate-300 ring-1 ring-inset ring-white/10 transition hover:bg-orange-600 hover:text-white"
                  >
                    <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5">
                      <path d="M18.9 2H22l-7 8 8.2 12h-6.4l-5-7.3L5.9 22H2.8l7.5-8.6L2.4 2h6.6l4.6 6.7L18.9 2Zm-1.1 18h1.7L8.3 3.9H6.5L17.8 20Z" />
                    </svg>
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:col-span-8">
            <div>
              <FooterHeading>Shop</FooterHeading>
              <ul className="mt-3 space-y-1.5">
                <li><Link href="/shop" className={linkClass}>All products</Link></li>
                <li><Link href="/deals" className={linkClass}>Deals</Link></li>
                <li><Link href="/best-sellers" className={linkClass}>Best sellers</Link></li>
                <li><Link href="/new-arrivals" className={linkClass}>New arrivals</Link></li>
                <li><Link href="/orders/track" className={linkClass}>Track an order</Link></li>
              </ul>
            </div>
            <div>
              <FooterHeading>Account</FooterHeading>
              <ul className="mt-3 space-y-1.5">
                <li><Link href="/account" className={linkClass}>My account</Link></li>
                <li><Link href="/orders" className={linkClass}>My orders</Link></li>
                <li><Link href="/cart" className={linkClass}>Cart</Link></li>
                <li><Link href="/wishlist" className={linkClass}>Wishlist</Link></li>
                <li><Link href="/login" className={linkClass}>Sign in</Link></li>
              </ul>
            </div>
            <div>
              <FooterHeading>Help</FooterHeading>
              <ul className="mt-3 space-y-1.5">
                <li><Link href="/faqs" className={linkClass}>FAQs</Link></li>
                <li><Link href="/support" className={linkClass}>Support</Link></li>
                <li><Link href="/contact" className={linkClass}>Contact us</Link></li>
                <li><Link href="/about" className={linkClass}>About us</Link></li>
                <li><Link href="/seller" className={linkClass}>Sell on ShopKart</Link></li>
                <li><Link href="/pages/returns-policy" className={linkClass}>Returns policy</Link></li>
                <li><Link href="/pages/privacy-policy" className={linkClass}>Privacy policy</Link></li>
                <li><Link href="/pages/terms-of-service" className={linkClass}>Terms of service</Link></li>
              </ul>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 py-4 md:flex-row md:items-center md:justify-between">
          <p className="text-[11px] text-slate-500">
            © {new Date().getFullYear()} ShopKart. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] text-slate-500">We accept</span>
            {["MTN MoMo", "Airtel Money", "Visa", "Mastercard", "Cash on delivery"].map((method) => (
              <span
                key={method}
                className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-slate-300"
              >
                {method}
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
