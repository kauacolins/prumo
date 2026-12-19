import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

/** Todas as páginas exigem login, exceto /login e /cadastro (ver auth.config.ts). */
export default NextAuth(authConfig).auth;

export const config = {
  // O webhook da Pluggy é validado pela assinatura HMAC, não por sessão.
  // Ícones, manifest, capa e public/brand ficam abertos para navegador e robôs de link sem login.
  matcher: [
    "/((?!api/pluggy/webhook|api/auth|_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|manifest.webmanifest|opengraph-image.png|twitter-image.png|brand/).*)",
  ],
};
