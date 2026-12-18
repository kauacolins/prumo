import Link from "next/link";
import { addMonths, formatBRL, monthKey, monthLabel } from "@/lib/money";

// ---------- Status de limite (reservado: sempre com ícone + texto, nunca só cor) ----------

export type LimitStatus = "ok" | "warn" | "over";

export const statusOf = (ratio: number): LimitStatus => (ratio > 1 ? "over" : ratio >= 0.8 ? "warn" : "ok");

const STATUS = {
  ok: { text: "text-ok", bg: "bg-ok", label: "Dentro do limite" },
  warn: { text: "text-warn", bg: "bg-warn", label: "Perto do limite" },
  over: { text: "text-over", bg: "bg-over", label: "Passou do limite" },
} as const;

function StatusIcon({ status }: { status: LimitStatus }) {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
      <circle cx="8" cy="8" r="6.5" />
      {status === "ok" && <path d="M5 8.2 7.1 10.2 11 6" strokeLinecap="round" strokeLinejoin="round" />}
      {status === "warn" && <path d="M8 4.8v3.8M8 11v.2" strokeLinecap="round" />}
      {status === "over" && <path d="M5.8 5.8 10.2 10.2M10.2 5.8 5.8 10.2" strokeLinecap="round" />}
    </svg>
  );
}

export function StatusTag({ status, children }: { status: LimitStatus; children?: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${STATUS[status].text}`}>
      <StatusIcon status={status} />
      {children ?? STATUS[status].label}
    </span>
  );
}

// ---------- Barra de gasto x limite ----------

/** Barra arredondada de 0 a 100% do limite; a cor segue o status (ok, perto, passou). */
export function ProgressBar({
  spentCents,
  limitCents,
  size = "lg",
  label,
}: {
  spentCents: number;
  limitCents: number;
  size?: "lg" | "sm";
  label: string;
}) {
  const ratio = limitCents > 0 ? spentCents / limitCents : 0;
  const status = statusOf(ratio);
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={limitCents / 100}
      aria-valuenow={spentCents / 100}
      aria-valuetext={`${formatBRL(spentCents)} de ${formatBRL(limitCents)} (${Math.round(ratio * 100)}%)`}
      className={`my-2 overflow-hidden rounded-full bg-line-soft ${size === "lg" ? "h-3" : "h-2"}`}
    >
      <div className={`h-full rounded-full ${STATUS[status].bg}`} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
    </div>
  );
}

/** Uma linha de limite: nome, valores, régua e quanto sobra. */
export function LimitLine({
  label,
  spentCents,
  limitCents,
  size = "sm",
}: {
  label: string;
  spentCents: number;
  limitCents: number | null;
  size?: "lg" | "sm";
}) {
  if (!limitCents) {
    return (
      <div className="flex items-baseline justify-between gap-3 py-1 text-sm">
        <span>{label}</span>
        <span className="num text-ink-2">
          {formatBRL(spentCents)} <span className="text-ink-3">sem limite</span>
        </span>
      </div>
    );
  }
  const ratio = spentCents / limitCents;
  const status = statusOf(ratio);
  const left = limitCents - spentCents;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="num">
          {formatBRL(spentCents)} <span className="text-ink-3">de {formatBRL(limitCents)}</span>
        </span>
      </div>
      <ProgressBar spentCents={spentCents} limitCents={limitCents} size={size} label={label} />
      <div className="mt-1 flex items-center justify-between gap-3">
        <StatusTag status={status}>
          {status === "over" ? `Passou ${formatBRL(-left)}` : `Sobram ${formatBRL(left)}`}
        </StatusTag>
        <span className="num text-xs text-ink-3">{Math.round(ratio * 100)}%</span>
      </div>
    </div>
  );
}

// ---------- Navegação de mês ----------

export function MonthPicker({ month, basePath, extra = "" }: { month: Date; basePath: string; extra?: string }) {
  const link = (d: Date) => `${basePath}?month=${monthKey(d)}${extra}`;
  const arrow = "flex size-9 items-center justify-center rounded-full text-ink-2 hover:bg-line-soft hover:text-ink";
  return (
    <div className="flex items-center gap-1">
      <Link className={arrow} href={link(addMonths(month, -1))} aria-label="Mês anterior">
        <Chevron dir="left" />
      </Link>
      <span className="inline-block min-w-36 text-center font-display text-lg font-medium first-letter:uppercase">{monthLabel(month)}</span>
      <Link className={arrow} href={link(addMonths(month, 1))} aria-label="Próximo mês">
        <Chevron dir="right" />
      </Link>
    </div>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={dir === "left" ? "M10 3.5 5.5 8l4.5 4.5" : "M6 3.5 10.5 8 6 12.5"} />
    </svg>
  );
}

// ---------- Pequenos ----------

export function PersonDot({ color }: { color: string }) {
  return <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />;
}

export function PersonTag({ name, color }: { name: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
      <PersonDot color={color} />
      {name}
    </span>
  );
}

export function PageTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold tracking-tight">{children}</h1>
      {aside}
    </div>
  );
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-bold tracking-tight">{children}</h2>
      {aside}
    </div>
  );
}

/** Tela vazia: diz o que fazer. */
export function EmptyState({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="panel flex flex-col items-start gap-3 p-5 text-sm text-ink-2">
      <p>{children}</p>
      {action}
    </div>
  );
}
