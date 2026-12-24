import RegisterForm from "@/components/RegisterForm";

export const metadata = { title: "Create an account" };

export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-xl py-6">
      <div className="card p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-slate-900">Create your ShopKart account</h1>
        <p className="mt-1 mb-6 text-sm text-slate-500">
          Register with your email address, phone number, or both.
        </p>
        <RegisterForm />
      </div>
    </div>
  );
}
