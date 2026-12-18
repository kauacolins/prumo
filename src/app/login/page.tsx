import { LoginForm } from "@/components/auth-forms";

export default function LoginPage() {
  return (
    <div className="mx-auto -mt-6 flex max-w-sm flex-col items-center pb-12 sm:-mt-10">
      <div className="mt-[14svh] flex size-14 items-center justify-center rounded-2xl bg-accent text-2xl font-extrabold text-white shadow-lg shadow-accent/30" aria-hidden>
        P
      </div>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">Prumo</h1>
      <p className="mt-1 text-center text-sm text-ink-2">A fatura do cartão compartilhado, em ordem.</p>

      <div className="panel mt-8 w-full p-6">
        <LoginForm />
      </div>
    </div>
  );
}
