import Link from "next/link";
import { addMonths, formatBRL, monthKey, monthLabel } from "@/lib/money";

export function MonthPicker({ month, basePath }: { month: Date; basePath: string }) {
  const link = (d: Date) => `${basePath}?month=${monthKey(d)}`;
  return (
    <div className="flex items-center gap-2">
      <Link className="btn" href={link(addMonths(month, -1))} aria-label="Mês anterior">←</Link>
      <span className="min-w-40 text-center font-medium capitalize">{monthLabel(month)}</span>
      <Link className="btn" href={link(addMonths(month, 1))} aria-label="Próximo mês">→</Link>
    </div>
  );
}

/** Barra de gasto x limite: verde < 80%, âmbar 80–100%, vermelho > 100%. */
export function BudgetBar({ label, spentCents, limitCents }: { label: string; spentCents: number; limitCents: number | null }) {
  if (!limitCents) {
    return (
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="tabular-nums">{formatBRL(spentCents)} <span className="text-zinc-400">· sem limite</span></span>
      </div>
    );
  }
  const pct = spentCents / limitCents;
  const color = pct > 1 ? "bg-red-500" : pct >= 0.8 ? "bg-amber-500" : "bg-emerald-500";
  const left = limitCents - spentCents;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="tabular-nums">
          {formatBRL(spentCents)} <span className="text-zinc-400">de {formatBRL(limitCents)}</span>
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
        <div className={`h-full ${color}`} style={{ width: `${Math.min(pct, 1) * 100}%` }} />
      </div>
      <div className={`text-xs ${pct > 1 ? "text-red-600" : pct >= 0.8 ? "text-amber-600" : "text-zinc-500"}`}>
        {pct > 1
          ? `Passou ${formatBRL(-left)} do limite`
          : `${Math.round(pct * 100)}% usado · restam ${formatBRL(left)}`}
      </div>
    </div>
  );
}

export function PersonDot({ color }: { color: string }) {
  return <span className="inline-block size-2.5 rounded-full" style={{ backgroundColor: color }} />;
}
