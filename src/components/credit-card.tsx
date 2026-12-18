import Link from "next/link";
import { formatBRL, shortDate } from "@/lib/money";
import type { HomeCard } from "@/lib/home";

/** Sem cor do banco: cartão preto, como o da referência. */
const FALLBACK = "#141417";

/** true quando a cor de fundo é clara o bastante para pedir texto escuro. */
export function isLight(hex: string) {
  const m = hex.replace("#", "").match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return false;
  const [r, g, b] = m.slice(1).map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45;
}

function eventLabel(daysToClose: number | null, daysToDue: number | null) {
  const fmt = (days: number, verb: string) =>
    days === 0 ? `${verb} hoje` : days === 1 ? `${verb} amanhã` : `${verb} em ${days} dias`;
  if (daysToClose != null && (daysToDue == null || daysToClose <= daysToDue)) return fmt(daysToClose, "Fecha");
  if (daysToDue != null) return fmt(daysToDue, "Vence");
  return null;
}

/** Marca da bandeira: Mastercard em círculos, as outras em texto. */
function BrandMark({ brand, fallback }: { brand: string | null; fallback: string }) {
  const b = brand?.toUpperCase() ?? "";
  if (b.includes("MASTER")) {
    return (
      <span className="flex" role="img" aria-label="Mastercard">
        <span className="size-6 rounded-full bg-[#eb001b]" />
        <span className="-ml-2.5 size-6 rounded-full bg-[#f79e1b]/90" />
      </span>
    );
  }
  if (b.includes("VISA")) return <span className="text-xl font-extrabold italic tracking-tight">VISA</span>;
  if (b) return <span className="text-lg font-extrabold tracking-tight">{b}</span>;
  return <span className="block truncate text-base font-bold tracking-tight">{fallback}</span>;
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
  const bg = card.color ?? FALLBACK;
  const light = isLight(bg);
  const soft = light ? "text-ink/65" : "text-white/70";
  const event = eventLabel(daysToClose, daysToDue);
  const subtitle = [card.level?.toLowerCase(), card.brand ? card.bank : null].filter(Boolean).join(" · ");

  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? "true" : undefined}
      aria-label={`Filtrar compras do cartão ${card.name}`}
      style={{ backgroundColor: bg }}
      className={`relative flex h-60 w-[17rem] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-[1.75rem] p-5 shadow-xl shadow-ink/15 transition-transform active:scale-[0.98] sm:w-72 ${
        light ? "text-ink" : "text-white"
      } ${selected ? "ring-[3px] ring-accent ring-offset-2 ring-offset-paper" : ""}`}
    >
      {/* pétalas decorativas */}
      <svg
        viewBox="0 0 200 200"
        className={`pointer-events-none absolute -bottom-12 -right-14 size-64 ${light ? "fill-black/[0.07]" : "fill-white/[0.08]"}`}
        aria-hidden
      >
        <path d="M100 100C60 70 55 20 100 0c45 20 40 70 0 100Z" />
        <path d="M100 100c30-40 80-45 100 0-20 45-70 40-100 0Z" />
        <path d="M100 100c40 30 45 80 0 100-45-20-40-70 0-100Z" />
        <path d="M100 100C70 140 20 145 0 100c20-45 70-40 100 0Z" />
      </svg>

      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <BrandMark brand={card.brand} fallback={card.bank ?? card.name} />
          {subtitle && <div className={`mt-0.5 truncate text-[11px] capitalize ${soft}`}>{subtitle}</div>}
        </div>
        {card.lastDigits && <span className="num shrink-0 text-sm font-semibold">•••• {card.lastDigits}</span>}
      </div>

      <div className="relative">
        {event && <div className={`mb-1 text-xs font-medium ${soft}`}>{event}</div>}
        <div className="num text-[2.1rem] font-bold leading-none tracking-tight">{formatBRL(card.billTotalCents)}</div>
        <div className={`num mt-1.5 text-xs ${soft}`}>
          {showMine ? <>Sua parte {formatBRL(card.myCents)}</> : "Fatura aberta"}
          {card.nextDue && <> · vence {shortDate(card.nextDue)}</>}
        </div>
        <span
          className={`mt-3 inline-block max-w-full truncate rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide ${
            light ? "bg-ink text-white" : "bg-white text-ink"
          }`}
        >
          {card.name}
        </span>
      </div>
    </Link>
  );
}
