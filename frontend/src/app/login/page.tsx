import { Suspense } from "react";
import LoginForm from "@/components/LoginForm";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-md py-6">
      <div className="card p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-slate-900">Welcome back</h1>
        <p className="mt-1 mb-6 text-sm text-slate-500">
          Sign in with the email address or phone number you registered with.
        </p>
        <Suspense fallback={<p className="text-sm text-slate-500">Loading...</p>}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
