import ContactForm from "@/components/ContactForm";

export const metadata = { title: "Contact us" };

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-4xl py-6">
      <h1 className="text-3xl font-bold text-slate-900">Contact ShopKart</h1>
      <p className="mt-4 text-slate-600">
        Our support team is here to help with orders, deliveries, returns and account questions.
      </p>
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="font-semibold text-slate-900">Customer care</h2>
            <p className="mt-1 text-sm text-slate-600">Email: support@shopkart.ug</p>
            <p className="text-sm text-slate-600">Phone: +256 700 000 000</p>
            <p className="mt-2 text-xs text-slate-500">Monday to Saturday, 8:00 – 18:00 EAT</p>
          </div>
          <div className="card p-4">
            <h2 className="font-semibold text-slate-900">Have an account?</h2>
            <p className="mt-1 text-sm text-slate-600">
              Sign in and visit the Support page to track your tickets and read replies.
            </p>
          </div>
        </div>
        <div className="lg:col-span-2">
          <ContactForm />
        </div>
      </div>
    </div>
  );
}
