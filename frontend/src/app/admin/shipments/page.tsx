import { redirect } from "next/navigation";
import AdminShipmentsClient from "@/components/admin/AdminShipmentsClient";
import { serverApiSafe } from "@/lib/server-api";
import type { Paginated, RiderAdmin, ShipmentAdmin } from "@/lib/commerce-types";

export const metadata = { title: "Shipments — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminShipmentsPage() {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/shipments");
  const perms = me.data.permissions;
  if (
    !perms.some((p) =>
      ["deliveries:manage", "orders:view", "orders:manage"].includes(p),
    )
  ) {
    redirect("/admin?denied=shipments");
  }

  const [shipments, riders] = await Promise.all([
    serverApiSafe<Paginated<ShipmentAdmin>>("/api/admin/shipments?pageSize=20"),
    serverApiSafe<RiderAdmin[]>("/api/admin/delivery/riders?activeOnly=true"),
  ]);

  if (!shipments.ok) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Shipments</h1>
        <p className="mt-2 text-sm text-red-700">{shipments.message}</p>
      </div>
    );
  }

  return (
    <AdminShipmentsClient
      initial={shipments.data}
      initialRiders={riders.ok ? riders.data : []}
    />
  );
}
