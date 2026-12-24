import { redirect } from "next/navigation";
import AccountClient from "@/components/AccountClient";
import type {
  AccountProfile,
  AccountSession,
  LoginHistoryEntry,
} from "@/components/AccountClient";
import { ServerApiError, serverApi } from "@/lib/server-api";

export const metadata = { title: "My account" };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  let profile: AccountProfile;
  let sessions: AccountSession[];
  let history: LoginHistoryEntry[];
  try {
    [profile, sessions, history] = await Promise.all([
      serverApi<AccountProfile>("/api/me"),
      serverApi<AccountSession[]>("/api/me/sessions"),
      serverApi<LoginHistoryEntry[]>("/api/me/login-history"),
    ]);
  } catch (error) {
    if (
      error instanceof ServerApiError &&
      (error.status === 401 ||
        error.status === 403 ||
        error.code === "ACCOUNT_NOT_ACTIVE" ||
        error.code === "ACCOUNT_DELETION_REQUESTED")
    ) {
      redirect("/login?next=/account");
    }
    throw error;
  }

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold text-slate-900 sm:text-3xl">My account</h1>
      <AccountClient profile={profile} sessions={sessions} history={history} />
    </div>
  );
}
