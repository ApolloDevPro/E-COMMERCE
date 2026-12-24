export const metadata = { title: "Contact us" };

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-3xl py-6">
      <h1 className="text-3xl font-bold text-slate-900">Contact ShopKart</h1>
      <p className="mt-4 text-slate-600">
        Our support team is here to help with orders, deliveries, returns and account questions.
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="card p-4">
          <h2 className="font-semibold text-slate-900">Customer care</h2>
          <p className="mt-1 text-sm text-slate-600">Email: support@shopkart.ug</p>
          <p className="text-sm text-slate-600">Phone: +256 700 000 000</p>
          <p className="mt-2 text-xs text-slate-500">Monday to Saturday, 8:00 – 18:00 EAT</p>
        </div>
        <div className="card p-4">
          <h2 className="font-semibold text-slate-900">Seller support</h2>
          <p className="mt-1 text-sm text-slate-600">Email: sellers@shopkart.ug</p>
          <p className="mt-2 text-xs text-slate-500">
            For order or account issues, sign in and use the help options in your account.
          </p>
        </div>
      </div>
    </div>
  );
}
