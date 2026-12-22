import type { NextAuthConfig } from "next-auth";

/** Rotas abertas sem login. O webhook da Pluggy tem assinatura própria e fica fora do middleware. */
const PUBLIC_PATHS = ["/login"];

/** Arquivos da marca (favicon SVG, capa, public/brand): abertos para navegador e robôs de preview de link.
 *  Manifest, /icons e apple-icon já ficam fora do middleware (ver matcher). */
const BRAND_ASSETS = ["/icon.svg", "/opengraph-image.png", "/twitter-image.png"];
const isBrandAsset = (path: string) => BRAND_ASSETS.includes(path) || path.startsWith("/brand/");

/**
 * Parte da configuração que roda no middleware (Edge): sem Prisma e sem bcrypt aqui.
 * Os providers com acesso ao banco ficam em src/auth.ts.
 */
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  providers: [],
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      if (isBrandAsset(nextUrl.pathname)) return true;
      const isPublic = PUBLIC_PATHS.some((p) => nextUrl.pathname.startsWith(p));
      if (isPublic) {
        // Quem já está logado não precisa ver o login.
        return auth?.user ? Response.redirect(new URL("/", nextUrl)) : true;
      }
      return !!auth?.user; // false -> redireciona para /login
    },
    jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
} satisfies NextAuthConfig;
