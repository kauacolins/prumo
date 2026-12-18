import { LoginForm } from "@/components/auth-forms";

export default function LoginPage() {
  return (
    <div className="mx-auto -mt-6 flex max-w-sm flex-col items-center pb-12 sm:-mt-10">
      {/* o fio de prumo desce do topo da tela até a marca */}
      <div className="flex flex-col items-center" aria-hidden>
        <div className="h-[22svh] w-px bg-ink/35" />
        <svg viewBox="0 0 10 14" className="h-6 w-4" fill="var(--color-brass)">
          <path d="M5 14 0.6 5.2A4.9 4.9 0 0 1 5 0a4.9 4.9 0 0 1 4.4 5.2Z" />
        </svg>
      </div>
      <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight">Prumo</h1>
      <p className="mt-1 text-center text-sm text-ink-2">A fatura do cartão compartilhado, em ordem.</p>

      <div className="panel mt-8 w-full p-5">
        <LoginForm />
      </div>
    </div>
  );
}
