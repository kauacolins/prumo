import Link from "next/link";
import { formatBRL, shortDate } from "@/lib/money";
import type { HomeCard } from "@/lib/home";

/** Gradientes dos cartões, na ordem do carrossel (o destaque usa o primeiro). */
const GRADIENTS = [
  "from-violet-500 via-purple-500 to-fuchsia-400",
  "from-sky-500 via-cyan-500 to-teal-400",
  "from-emerald-500 via-green-500 to-lime-400",
  "from-orange-500 via-amber-500 to-yellow-400",
  "from-rose-500 via-pink-500 to-fuchsia-400",
  "from-zinc-700 via-zinc-600 to-zinc-500",
];

function dueLabel(days: number, verb: "Fecha" | "Vence") {
  if (days === 0) return `${verb} hoje`;
  if (days === 1) return `${verb} amanhã`;
  return `${verb} em ${days} dias`;
}

export function CreditCard({
  card,
  index,
  featured,
  selected,
  href,
  daysToClose,
  daysToDue,
}: {
  card: HomeCard;
  index: number;
  featured: boolean;
  selected: boolean;
  href: string;
  daysToClose: number | null;
  daysToDue: number | null;
}) {
  const gradient = GRADIENTS[index % GRADIENTS.length];
  const status =
    daysToClose != null && (daysToDue == null || daysToClose <= daysToDue)
      ? dueLabel(daysToClose, "Fecha")
      : daysToDue != null
        ? dueLabel(daysToDue, "Vence")
        : "Sem datas";
  const usedPct = card.creditLimitCents && card.usedCents != null ? card.usedCents / card.creditLimitCents : null;

  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? "true" : undefined}
      className={`relative flex shrink-0 snap-center flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white shadow-lg transition ${gradient} ${
        featured ? "h-52 w-80 sm:w-96" : "h-44 w-64 opacity-90 hover:opacity-100"
      } ${selected ? "ring-4 ring-zinc-900/80 ring-offset-2" : ""}`}
    >
      {/* brilho decorativo */}
      <div className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-white/20 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-10 size-56 rounded-full bg-black/10 blur-2xl" />

      <div className="relative flex items-start justify-between gap-3">
        <span className="rounded-full bg-white/25 px-3 py-1 text-xs font-medium backdrop-blur">
          {featured ? `⏰ ${status}` : status}
        </span>
        <span className="flex" aria-hidden>
          <span className="size-6 rounded-full bg-white/70" />
          <span className="-ml-2.5 size-6 rounded-full bg-white/40" />
        </span>
      </div>

      <div className="relative">
        <div className={`font-semibold tabular-nums tracking-tight ${featured ? "text-4xl" : "text-2xl"}`}>
          {formatBRL(card.myCents)}
        </div>
        <div className="text-sm text-white/85">Meu gasto nesta fatura</div>
      </div>

      <div className="relative flex items-end justify-between gap-3 text-xs text-white/85">
        <div className="min-w-0">
          <div className="truncate font-medium text-white">
            {card.name}
            {card.lastDigits && <span className="font-normal text-white/80"> •••• {card.lastDigits}</span>}
          </div>
          <div>
            Fatura {formatBRL(card.billTotalCents)}
            {card.nextDue && <> · vence {shortDate(card.nextDue)}</>}
          </div>
          {featured && usedPct != null && (
            <div className="mt-1.5 h-1 w-40 overflow-hidden rounded-full bg-white/30" title={`${Math.round(usedPct * 100)}% do limite usado`}>
              <div className="h-full bg-white" style={{ width: `${Math.min(usedPct, 1) * 100}%` }} />
            </div>
          )}
        </div>
        <span className="text-lg leading-none" aria-hidden>)))</span>
      </div>
    </Link>
  );
}
