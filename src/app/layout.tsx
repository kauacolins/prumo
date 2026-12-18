import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { auth } from "@/auth";
import { logoutAction } from "./auth-actions";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Prumo",
  description: "Gastos do cartão compartilhado e limites mensais",
};

const nav = [
  { href: "/", label: "Painel" },
  { href: "/compras", label: "Compras" },
  { href: "/configuracoes", label: "Configurações" },
];

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await auth();
  return (
    <html lang="pt-BR">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased bg-zinc-50 text-zinc-900`}>
        {session?.user && (
          <header className="border-b border-zinc-200 bg-white">
            <div className="mx-auto flex max-w-5xl items-center gap-6 px-4 h-14">
              <Link href="/" className="font-semibold tracking-tight">Prumo</Link>
              <nav className="flex gap-4 text-sm text-zinc-600">
                {nav.map((n) => (
                  <Link key={n.href} href={n.href} className="hover:text-zinc-900">{n.label}</Link>
                ))}
              </nav>
              <form action={logoutAction} className="ml-auto flex items-center gap-3 text-sm text-zinc-500">
                <span className="hidden sm:inline">{session.user.email}</span>
                <button className="btn">Sair</button>
              </form>
            </div>
          </header>
        )}
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
