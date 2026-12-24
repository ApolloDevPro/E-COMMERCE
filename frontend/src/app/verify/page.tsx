import { Suspense } from "react";
import VerifyForm from "@/components/VerifyForm";

export const metadata = { title: "Verify your account" };

export default function VerifyPage() {
  return (
    <div className="mx-auto max-w-md py-6">
      <div className="card p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-slate-900">Verify your contact</h1>
        <p className="mt-1 mb-6 text-sm text-slate-500">
          Enter the 6-digit code we sent to your email address or phone number.
        </p>
        <Suspense fallback={<p className="text-sm text-slate-500">Loading...</p>}>
          <VerifyForm />
        </Suspense>
      </div>
    </div>
  );
}
