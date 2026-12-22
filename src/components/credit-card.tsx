import Link from "next/link";
import { Nfc } from "lucide-react";
import { shortDate } from "@/lib/money";
import type { HomeCard } from "@/lib/home";
import { Money } from "./ui";
import { HideValuesToggle } from "./home-client";

/** Sem cor do banco nem de Ajustes: o verde da marca. */
export const CARD_FALLBACK = "#043d20";

const rgb = (hex: string) => {
  const m = hex.replace("#", "").match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  return m ? m.slice(1).map((h) => parseInt(h, 16)) : null;
};

/** true quando a cor de fundo é clara o bastante para pedir texto escuro. */
export function isLight(hex: string) {
  const c = rgb(hex);
  if (!c) return false;
  const [r, g, b] = c.map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45;
}

/** Mistura a cor com branco (amount > 0) ou preto (amount < 0). */
export function mix(hex: string, amount: number) {
  const c = rgb(hex);
  if (!c) return hex;
  const target = amount > 0 ? 255 : 0;
  const a = Math.abs(amount);
  return `#${c.map((v) => Math.round(v + (target - v) * a).toString(16).padStart(2, "0")).join("")}`;
}

/** Gradiente vibrante na cor do cartão: do tom escuro para um tom mais claro. */
export function cardGradient(color: string | null) {
  const base = color ?? CARD_FALLBACK;
  const light = isLight(base);
  const from = light ? mix(base, -0.08) : mix(base, -0.12);
  const to = light ? mix(base, 0.18) : mix(base, 0.3);
  return { background: `linear-gradient(135deg, ${from} 0%, ${base} 45%, ${to} 100%)`, light };
}

function eventLabel(daysToClose: number | null, daysToDue: number | null) {
  const fmt = (days: number, verb: string) =>
    days === 0 ? `${verb} hoje` : days === 1 ? `${verb} amanhã` : `${verb} em ${days} dias`;
  if (daysToClose != null && (daysToDue == null || daysToClose <= daysToDue)) return fmt(daysToClose, "fecha");
  if (daysToDue != null) return fmt(daysToDue, "vence");
  return null;
}

/** Marca da bandeira: Mastercard em círculos, as outras em texto. */
function BrandMark({ brand }: { brand: string | null }) {
  const b = brand?.toUpperCase() ?? "";
  if (b.includes("MASTER")) {
    return (
      <span className="flex" role="img" aria-label="Mastercard">
        <span className="size-6 rounded-full bg-[#eb001b]" />
        <span className="-ml-2.5 size-6 rounded-full bg-[#f79e1b]/90" />
      </span>
    );
  }
  if (b.includes("VISA")) return <span className="text-lg font-extrabold italic tracking-tight">VISA</span>;
  if (b) return <span className="text-sm font-bold tracking-tight">{b}</span>;
  return null;
}

export function CreditCard({
  card,
  selected,
  href,
  daysToClose,
  daysToDue,
  showMine,
}: {
  card: HomeCard;
  selected: boolean;
  href: string;
  daysToClose: number | null;
  daysToDue: number | null;
  showMine: boolean;
}) {
  const { background, light } = cardGradient(card.color);
  const soft = light ? "text-ink/65" : "text-white/70";
  const event = eventLabel(daysToClose, daysToDue);

  return (
    <article
      style={{ background }}
      aria-label={`Cartão ${card.name}`}
      className={`relative flex aspect-[1.6/1] w-[84%] max-w-[340px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-xl p-5 transition-transform has-[a:active]:scale-[0.985] ${
        light ? "text-ink" : "text-white"
      } ${selected ? "outline-2 outline-offset-2 outline-brand" : ""}`}
    >
      {/* leve brilho */}
      <span
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-white/20 blur-3xl"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,transparent_40%,rgb(255_255_255/0.08)_55%,transparent_70%)]"
      />

      {/* Toque no cartão filtra as compras dele. */}
      <Link
        href={href}
        scroll={false}
        aria-current={selected ? "true" : undefined}
        aria-label={selected ? `Mostrar compras de todos os cartões` : `Mostrar só as compras do cartão ${card.name}`}
        className="absolute inset-0 z-0 rounded-xl"
      />

      <div className="pointer-events-none relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold">{card.name}</div>
          {card.bank && card.bank !== card.name && <div className={`truncate text-xs ${soft}`}>{card.bank}</div>}
        </div>
        <BrandMark brand={card.brand} />
      </div>

      <div className="relative">
        <div className={`flex items-center gap-1 text-xs ${soft}`}>
          <span className="pointer-events-none">{showMine ? "Sua parte" : "Fatura atual"}{event && ` · ${event}`}</span>
          <HideValuesToggle tone={light ? "dark" : "light"} className="relative z-10 -my-2 size-8" />
        </div>
        <div className="pointer-events-none mt-0.5 text-[30px] font-semibold leading-tight tracking-tight">
          <Money cents={showMine ? card.myCents : card.billTotalCents} sensitive />
        </div>
        {showMine && (
          <div className={`pointer-events-none text-xs ${soft}`}>
            Total da fatura <Money cents={card.billTotalCents} sensitive centsClassName="" />
          </div>
        )}
      </div>

      <div className={`pointer-events-none relative flex items-end justify-between gap-3 text-xs ${soft}`}>
        <span className="num text-sm font-medium tracking-wider">{card.lastDigits ? `•••• ${card.lastDigits}` : ""}</span>
        <span className="flex items-center gap-2">
          {card.nextDue && <span className="num">Vence {shortDate(card.nextDue)}</span>}
          <Nfc className="size-5" strokeWidth={1.5} aria-hidden />
        </span>
      </div>
    </article>
  );
}

/** Esqueleto do cartão (carregando). */
export function CreditCardSkeleton() {
  return <div className="aspect-[1.6/1] w-[84%] max-w-[340px] shrink-0 animate-pulse rounded-xl bg-line-soft" aria-hidden />;
}
