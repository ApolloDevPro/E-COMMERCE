import { redirect } from "next/navigation";
import AdminInventoryClient, {
  type InventoryResponse,
  type PurchaseOrderRow,
  type StockMovementRow,
  type SupplierRow,
} from "@/components/admin/AdminInventoryClient";
import { serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Inventory — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminInventoryPage() {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/inventory");
  if (!me.data.permissions.includes("inventory:manage")) redirect("/admin?denied=inventory");

  const [inventory, movements, suppliers, purchaseOrders] = await Promise.all([
    serverApiSafe<InventoryResponse>("/api/admin/inventory?pageSize=50"),
    serverApiSafe<StockMovementRow[]>("/api/admin/inventory/movements?take=100"),
    serverApiSafe<SupplierRow[]>("/api/admin/suppliers"),
    serverApiSafe<PurchaseOrderRow[]>("/api/admin/purchase-orders"),
  ]);

  if (!inventory.ok) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Inventory</h1>
        <p className="mt-2 text-sm text-red-700">{inventory.message}</p>
      </div>
    );
  }

  return (
    <AdminInventoryClient
      initialInventory={inventory.data}
      initialMovements={movements.ok ? movements.data : []}
      initialSuppliers={suppliers.ok ? suppliers.data : []}
      initialPurchaseOrders={purchaseOrders.ok ? purchaseOrders.data : []}
    />
  );
}
