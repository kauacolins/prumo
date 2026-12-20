import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

/** Todas as páginas exigem login, exceto /login e /cadastro (ver auth.config.ts). */
export default NextAuth(authConfig).auth;

export const config = {
  // O webhook da Pluggy é validado pela assinatura HMAC, não por sessão.
  // Manifesto, service worker e ícones precisam abrir sem login (o navegador os busca sem cookie).
  matcher: [
    "/((?!api/pluggy/webhook|api/auth|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons/|apple-icon).*)",
  ],
};
