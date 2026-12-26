import TrackOrderClient from "@/components/TrackOrderClient";

export const metadata = { title: "Track your order" };
export const dynamic = "force-dynamic";

export default async function TrackOrderPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const orderNumber = typeof query.orderNumber === "string" ? query.orderNumber : "";
  const email = typeof query.email === "string" ? query.email : "";
  return (
    <div className="py-4">
      <h1 className="mb-6 text-center text-2xl font-bold text-slate-900 sm:text-3xl">
        Track your order
      </h1>
      <TrackOrderClient defaultOrderNumber={orderNumber} defaultEmail={email} />
    </div>
  );
}
