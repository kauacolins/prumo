import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { authConfig } from "./auth.config";

// ---------- Proteção simples contra força bruta (em memória) ----------
const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
const attempts = new Map<string, { count: number; until: number }>();

function isLocked(email: string) {
  const a = attempts.get(email);
  return !!a && a.count >= MAX_ATTEMPTS && a.until > Date.now();
}
function registerFailure(email: string) {
  const a = attempts.get(email);
  const fresh = !a || a.until < Date.now();
  attempts.set(email, { count: fresh ? 1 : a.count + 1, until: Date.now() + LOCK_MS });
}

// Hash fixo para gastar o mesmo tempo quando o e-mail não existe.
const DUMMY_HASH = bcrypt.hashSync("prumo-dummy-password", 12);

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: { label: "E-mail" }, password: { label: "Senha", type: "password" } },
      async authorize(credentials) {
        const email = normalizeEmail(String(credentials?.email ?? ""));
        const password = String(credentials?.password ?? "");
        if (!email || !password || isLocked(email)) return null;

        const user = await prisma.user.findUnique({ where: { email } });
        const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
        if (!user || !ok) {
          registerFailure(email);
          return null;
        }
        attempts.delete(email);
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
});

export const hashPassword = (password: string) => bcrypt.hash(password, 12);

export const MIN_PASSWORD = 8;

/** Para server actions: o middleware já barra páginas, mas a ação também confere. */
export async function requireUser() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Não autenticado");
  return session.user;
}
