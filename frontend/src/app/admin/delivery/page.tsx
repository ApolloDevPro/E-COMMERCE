import { redirect } from "next/navigation";
import AdminDeliveryClient from "@/components/admin/AdminDeliveryClient";
import { serverApiSafe } from "@/lib/server-api";
import type {
  DeliveryMethodAdmin,
  DeliveryZoneAdmin,
  RiderAdmin,
} from "@/lib/commerce-types";

export const metadata = { title: "Delivery setup — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminDeliveryPage() {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/delivery");
  if (!me.data.permissions.includes("deliveries:manage")) redirect("/admin?denied=delivery");

  const [methods, zones, riders] = await Promise.all([
    serverApiSafe<DeliveryMethodAdmin[]>("/api/admin/delivery/methods"),
    serverApiSafe<DeliveryZoneAdmin[]>("/api/admin/delivery/zones"),
    serverApiSafe<RiderAdmin[]>("/api/admin/delivery/riders"),
  ]);

  if (!methods.ok || !zones.ok || !riders.ok) {
    const message = !methods.ok
      ? methods.message
      : !zones.ok
        ? zones.message
        : !riders.ok
          ? riders.message
          : "Could not load delivery setup.";
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Delivery setup</h1>
        <p className="mt-2 text-sm text-red-700">{message}</p>
      </div>
    );
  }

  return (
    <AdminDeliveryClient
      initialMethods={methods.data}
      initialZones={zones.data}
      initialRiders={riders.data}
    />
  );
}
