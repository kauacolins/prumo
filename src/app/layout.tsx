import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, IBM_Plex_Sans_Condensed } from "next/font/google";
import "./globals.css";
import { auth } from "@/auth";
import { BottomNav } from "@/components/bottom-nav";

// Plex: desenho de instrumento técnico, com algarismos tabulares bons para dinheiro.
const plex = IBM_Plex_Sans({ variable: "--font-plex", subsets: ["latin"], weight: ["400", "500", "600"] });
const plexCondensed = IBM_Plex_Sans_Condensed({ variable: "--font-plex-condensed", subsets: ["latin"], weight: ["500", "600"] });

export const metadata: Metadata = {
  title: "Prumo",
  description: "Gastos do cartão compartilhado e limites mensais",
};

// viewport-fit=cover libera o env(safe-area-inset-bottom) usado pela barra no iPhone.
export const viewport: Viewport = { viewportFit: "cover", themeColor: "#f2f3ef" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await auth();
  return (
    <html lang="pt-BR">
      <body className={`${plex.variable} ${plexCondensed.variable} antialiased bg-paper text-ink`}>
        <main
          className={`mx-auto max-w-3xl px-4 pt-6 sm:pt-10 ${session?.user ? "pb-[calc(env(safe-area-inset-bottom)+7rem)]" : ""}`}
        >
          {children}
        </main>
        {session?.user && <BottomNav />}
      </body>
    </html>
  );
}
