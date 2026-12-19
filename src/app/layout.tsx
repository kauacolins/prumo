import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { auth } from "@/auth";
import { BottomNav } from "@/components/bottom-nav";

// Inter: a fonte do design base. Tem algarismos tabulares (classe .num) bons para dinheiro.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

export const metadata: Metadata = {
  title: "Prumo",
  description: "Gastos do cartão compartilhado e limites mensais",
  applicationName: "Prumo",
  appleWebApp: { title: "Prumo", capable: true, statusBarStyle: "default" },
  openGraph: {
    title: "Prumo",
    description: "A fatura do cartão compartilhado, em ordem.",
    siteName: "Prumo",
    locale: "pt_BR",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: "Prumo", description: "A fatura do cartão compartilhado, em ordem." },
};

// viewport-fit=cover libera o env(safe-area-inset-bottom) usado pela barra no iPhone.
export const viewport: Viewport = { viewportFit: "cover", themeColor: "#f3f2f0" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await auth();
  return (
    <html lang="pt-BR">
      <body className={`${inter.variable} antialiased bg-paper text-ink`}>
        <main
          className={`mx-auto max-w-2xl px-5 pt-6 sm:pt-10 ${session?.user ? "pb-[calc(env(safe-area-inset-bottom)+7rem)]" : ""}`}
        >
          {children}
        </main>
        {session?.user && <BottomNav />}
      </body>
    </html>
  );
}
