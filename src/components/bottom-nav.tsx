"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, House, Receipt, Settings } from "lucide-react";

const items = [
  { href: "/", label: "Início", icon: House },
  { href: "/compras/fatura", label: "Fatura", icon: CreditCard },
  { href: "/compras", label: "Compras", icon: Receipt },
  { href: "/configuracoes", label: "Ajustes", icon: Settings },
];

/** Navbar flutuante no rodapé: branca, cantos discretos, sombra suave; o item ativo em verde com um traço em cima. */
export function BottomNav() {
  const pathname = usePathname();
  // O item mais específico vence: em /compras/fatura fica ativa a Fatura, não Compras.
  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    const match = (h: string) => pathname === h || pathname.startsWith(`${h}/`);
    return match(href) && !items.some((i) => i.href.length > href.length && i.href.startsWith(href) && match(i.href));
  };

  return (
    <nav
      aria-label="Navegação principal"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]"
    >
      <ul className="pointer-events-auto mx-auto flex max-w-sm items-stretch justify-between gap-1 rounded-xl bg-surface px-1.5 shadow-[0_12px_32px_-12px_rgb(18_20_18/0.28)]">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 border-t-2 px-2 pb-2 pt-2.5 text-[11px] font-medium transition-colors ${
                  active ? "border-brand text-ink" : "border-transparent text-ink-3 hover:text-ink"
                }`}
              >
                <Icon className={`size-5 ${active ? "text-brand" : ""}`} strokeWidth={active ? 2 : 1.6} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
