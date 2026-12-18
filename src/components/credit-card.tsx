import Link from "next/link";
import { formatBRL, shortDate } from "@/lib/money";
import type { HomeCard } from "@/lib/home";

/** Tons sólidos dos cartões, na ordem do carrossel. Texto sempre claro sobre eles. */
const TONES = ["#1e2a2f", "#24504f", "#5b3a2e", "#3a3f63", "#4d5a2a"];

function eventLabel(daysToClose: number | null, daysToDue: number | null) {
  const fmt = (days: number, verb: string) =>
    days === 0 ? `${verb} hoje` : days === 1 ? `${verb} amanhã` : `${verb} em ${days} dias`;
  if (daysToClose != null && (daysToDue == null || daysToClose <= daysToDue)) return fmt(daysToClose, "Fecha");
  if (daysToDue != null) return fmt(daysToDue, "Vence");
  return null;
}

export function CreditCard({
  card,
  index,
  selected,
  href,
  daysToClose,
  daysToDue,
  showMine,
}: {
  card: HomeCard;
  index: number;
  selected: boolean;
  href: string;
  daysToClose: number | null;
  daysToDue: number | null;
  showMine: boolean;
}) {
  const event = eventLabel(daysToClose, daysToDue);
  const usedPct =
    card.creditLimitCents && card.usedCents != null ? Math.min(card.usedCents / card.creditLimitCents, 1) : null;

  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? "true" : undefined}
      aria-label={`Filtrar compras do cartão ${card.name}`}
      style={{ backgroundColor: TONES[index % TONES.length] }}
      className={`relative flex h-44 w-72 shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl p-5 text-surface transition-[box-shadow] ${
        selected ? "ring-2 ring-brass ring-offset-2 ring-offset-paper" : ""
      }`}
    >
      {/* fio de prumo: a única marca no cartão */}
      <span className="pointer-events-none absolute inset-y-0 right-10 w-px bg-surface/15" aria-hidden />
      <span className="pointer-events-none absolute right-[2.35rem] top-[58%] size-2 rotate-45 rounded-[2px] bg-brass" aria-hidden />

      <div className="flex items-start justify-between gap-3 pr-8">
        <div className="min-w-0">
          <div className="truncate font-medium">{card.name}</div>
          {card.lastDigits && <div className="num text-xs text-surface/60">final {card.lastDigits}</div>}
        </div>
        {event && <span className="shrink-0 text-xs text-surface/80">{event}</span>}
      </div>

      <div className="pr-8">
        <div className="text-xs text-surface/60">{showMine ? "Sua parte" : "Fatura aberta"}</div>
        <div className="num font-display text-3xl font-semibold tracking-tight">
          {formatBRL(showMine ? card.myCents : card.billTotalCents)}
        </div>
      </div>

      <div className="space-y-1.5 pr-8 text-xs text-surface/70">
        <div className="num flex justify-between gap-2">
          <span>{showMine ? `Fatura ${formatBRL(card.billTotalCents)}` : "\u00a0"}</span>
          {card.nextDue && <span>vence {shortDate(card.nextDue)}</span>}
        </div>
        {usedPct != null && (
          <div
            className="h-1 overflow-hidden rounded-full bg-surface/20"
            title={`${Math.round(usedPct * 100)}% do limite do cartão em uso`}
          >
            <div className="h-full rounded-full bg-surface/85" style={{ width: `${usedPct * 100}%` }} />
          </div>
        )}
      </div>
    </Link>
  );
}
