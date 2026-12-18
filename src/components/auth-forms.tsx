"use client";

import { useActionState } from "react";
import { changePasswordAction, loginAction, type FormState } from "@/app/auth-actions";

function Field(props: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const { label, ...input } = props;
  return (
    <label className="block space-y-1 text-sm">
      <span className="text-ink-2">{label}</span>
      <input className="input w-full" {...input} />
    </label>
  );
}

function Feedback({ state }: { state: FormState }) {
  if (state?.error) return <p role="alert" className="text-sm text-over">{state.error}</p>;
  if (state?.ok) return <p role="status" className="text-sm text-ok">{state.ok}</p>;
  return null;
}

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <Field label="E-mail" name="email" type="email" autoComplete="email" required autoFocus />
      <Field label="Senha" name="password" type="password" autoComplete="current-password" required />
      <Feedback state={state} />
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, undefined);
  return (
    <form action={action} className="grid max-w-md gap-3">
      <Field label="Senha atual" name="current" type="password" autoComplete="current-password" required />
      <Field label="Nova senha" name="password" type="password" autoComplete="new-password" minLength={8} required />
      <Field label="Confirmar nova senha" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      <Feedback state={state} />
      <button className="btn-primary w-fit" disabled={pending}>Alterar senha</button>
    </form>
  );
}
