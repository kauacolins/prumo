import { LoginForm } from "@/components/auth-forms";

export default function LoginPage() {
  return (
    <div className="mx-auto mt-16 max-w-sm card space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Entrar no Prumo</h1>
        <p className="text-sm text-zinc-500">Use o e-mail e a senha da sua conta.</p>
      </div>
      <LoginForm />
    </div>
  );
}
