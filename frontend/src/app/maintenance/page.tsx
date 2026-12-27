import Link from "next/link";
import { serverApiSafe } from "@/lib/server-api";
import type { PublicSettings } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function MaintenancePage() {
  const result = await serverApiSafe<PublicSettings>("/api/settings/public");
  const settings = result.ok ? result.data : null;
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-100 text-3xl">
        🛠️
      </div>
      <h1 className="mt-4 text-2xl font-bold text-slate-900">
        {settings?.siteName ?? "ShopKart"} is under maintenance
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        {settings?.maintenanceMessage ||
          "We are performing scheduled maintenance. Please check back shortly."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3 text-sm">
        {settings?.contactEmail && (
          <a href={`mailto:${settings.contactEmail}`} className="btn-secondary">
            Email support
          </a>
        )}
        {settings?.contactPhone && (
          <a href={`tel:${settings.contactPhone}`} className="btn-secondary">
            Call {settings.contactPhone}
          </a>
        )}
        <Link href="/admin" className="text-slate-500 underline">
          Staff sign in
        </Link>
      </div>
    </div>
  );
}
