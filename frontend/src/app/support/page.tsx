import Link from "next/link";
import SupportClient from "@/components/SupportClient";
import ContactForm from "@/components/ContactForm";
import { serverApiSafe } from "@/lib/server-api";
import type { SupportTicketView } from "@/lib/commerce-types";

export const metadata = { title: "Support" };
export const dynamic = "force-dynamic";

export default async function SupportPage() {
  const me = await serverApiSafe<{ fullName: string; email: string | null; status: string }>(
    "/api/me",
  );
  const signedIn = me.ok && me.data.status === "ACTIVE";

  if (!signedIn) {
    return (
      <div className="mx-auto max-w-3xl py-4">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Support</h1>
        <p className="mt-2 text-sm text-slate-600">
          Sign in to track your support tickets and read replies from our team. You can also send
          us a message below without an account.
        </p>
        <p className="mt-2 text-sm">
          <Link href="/login?next=/support" className="font-semibold text-orange-600 hover:text-orange-700">
            Sign in to view your tickets &rarr;
          </Link>
        </p>
        <div className="mt-6">
          <ContactForm mode="public" />
        </div>
      </div>
    );
  }

  const result = await serverApiSafe<SupportTicketView[]>("/api/support/tickets");
  const tickets = result.ok ? result.data : [];

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold text-slate-900 sm:text-3xl">Support</h1>
      <p className="mb-6 text-sm text-slate-500">
        Follow up on your questions, order issues and return requests.
      </p>
      {!result.ok && (
        <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{result.message}</p>
      )}
      <SupportClient
        initialTickets={tickets}
        profile={{ fullName: me.ok ? me.data.fullName : "", email: me.ok ? (me.data.email ?? "") : "" }}
      />
    </div>
  );
}
