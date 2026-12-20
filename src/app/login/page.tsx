import { LoginForm } from "@/components/auth-forms";

export default function LoginPage() {
  return (
    <div className="mx-auto -mt-6 flex max-w-sm flex-col items-center pb-12 sm:-mt-10">
      <div className="mt-[14svh] flex size-16 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-brand-2 text-3xl font-extrabold text-white shadow-[0_14px_30px_-12px_rgb(4_61_32/0.6)]" aria-hidden>
        P
      </div>
      <h1 className="mt-5 text-[24px] font-semibold tracking-tight">Prumo</h1>
      <p className="mt-1 text-center text-[13px] text-ink-2">A fatura do cartão compartilhado, em ordem.</p>

      <div className="panel mt-8 w-full p-6">
        <LoginForm />
      </div>
    </div>
  );
}
