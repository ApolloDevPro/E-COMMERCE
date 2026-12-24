import ForgotPasswordForm from "@/components/ForgotPasswordForm";

export const metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto max-w-md py-6">
      <div className="card p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-slate-900">Forgot your password?</h1>
        <p className="mt-1 mb-6 text-sm text-slate-500">
          Enter your account email address or phone number and we will send you a reset code.
        </p>
        <ForgotPasswordForm />
      </div>
    </div>
  );
}
