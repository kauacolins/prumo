"use server";

import { AuthError } from "next-auth";
import { hashPassword, MIN_PASSWORD, requireUser, signIn, signOut } from "@/auth";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";

export type FormState = { error?: string; ok?: string } | undefined;

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    await signIn("credentials", {
      email: String(fd.get("email") ?? ""),
      password: String(fd.get("password") ?? ""),
      redirectTo: "/",
    });
  } catch (err) {
    // signIn bem-sucedido lança um redirect; só tratamos erro de credencial.
    if (err instanceof AuthError) {
      return { error: "E-mail ou senha inválidos. Após 5 tentativas o acesso fica bloqueado por 15 minutos." };
    }
    throw err;
  }
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}

export async function changePasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const { id } = await requireUser();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || !(await bcrypt.compare(current, user.passwordHash))) return { error: "Senha atual incorreta." };
  if (next.length < MIN_PASSWORD) return { error: `A nova senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.` };
  if (next !== confirm) return { error: "As senhas não conferem." };

  await prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(next) } });
  return { ok: "Senha alterada." };
}
