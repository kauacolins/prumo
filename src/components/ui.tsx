import Link from "next/link";
import { ChevronLeft, ChevronRight, EllipsisVertical, Info, type LucideIcon } from "lucide-react";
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
      className={`my-2 overflow-hidden rounded-sm bg-line-soft ${size === "lg" ? "h-3" : "h-2"}`}
    >
      <div className={`h-full rounded-sm ${STATUS[status].bg}`} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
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
  const arrow = "flex size-9 items-center justify-center rounded-lg text-ink-2 hover:bg-muted hover:text-ink";
  return (
    <div className="panel flex items-center gap-1 p-1">
      <Link className={arrow} href={link(addMonths(month, -1))} aria-label="Mês anterior" scroll={false}>
        <ChevronLeft className="size-[18px]" strokeWidth={1.75} aria-hidden />
      </Link>
      <span className="inline-block min-w-32 text-center text-sm font-medium first-letter:uppercase">{monthLabel(month)}</span>
      <Link className={arrow} href={link(addMonths(month, 1))} aria-label="Próximo mês" scroll={false}>
        <ChevronRight className="size-[18px]" strokeWidth={1.75} aria-hidden />
      </Link>
    </div>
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

export function PageTitle({ children, aside, subtitle }: { children: React.ReactNode; aside?: React.ReactNode; subtitle?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-[23px] font-semibold tracking-tight">{children}</h1>
        {subtitle && <p className="mt-0.5 text-[13px] text-ink-2">{subtitle}</p>}
      </div>
      {aside}
    </div>
  );
}

export type MenuItem = { label: string; href: string };

/** Título de seção (15–16px medium) com o "⋮" à direita, que abre um menu de atalhos. */
export function SectionTitle({ children, menu, aside }: { children: React.ReactNode; menu?: MenuItem[]; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-base font-medium tracking-tight">{children}</h2>
      <div className="flex items-center gap-1">
        {aside}
        {menu && menu.length > 0 && <SectionMenu items={menu} label={typeof children === "string" ? children : "seção"} />}
      </div>
    </div>
  );
}

function SectionMenu({ items, label }: { items: MenuItem[]; label: string }) {
  return (
    <details className="group relative">
      <summary
        className="flex size-9 cursor-pointer list-none items-center justify-center rounded-lg text-ink-2 hover:bg-surface hover:text-ink [&::-webkit-details-marker]:hidden"
        aria-label={`Mais opções: ${label}`}
      >
        <EllipsisVertical className="size-[18px]" strokeWidth={1.75} aria-hidden />
      </summary>
      <ul className="panel absolute right-0 top-10 z-30 min-w-44 overflow-hidden p-1.5">
        {items.map((it) => (
          <li key={it.href}>
            <Link href={it.href} className="block rounded-md px-3 py-2.5 text-sm hover:bg-muted">
              {it.label}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Tela/lista vazia: card branco, ícone em círculo cinza e o que fazer. */
export function EmptyState({ children, action, icon: Icon }: { children: React.ReactNode; action?: React.ReactNode; icon?: LucideIcon }) {
  return (
    <div className="panel flex flex-col items-center gap-3 px-6 py-8 text-center">
      {Icon && (
        <span className="flex size-12 items-center justify-center rounded-xl bg-muted text-ink-2">
          <Icon className="size-5" strokeWidth={1.75} aria-hidden />
        </span>
      )}
      <p className="max-w-xs text-sm text-ink-2">{children}</p>
      {action}
    </div>
  );
}

/** Aviso: card branco com o ícone "i" e texto cinza pequeno. */
export function Notice({ children, tone = "info", action }: { children: React.ReactNode; tone?: "info" | "warn" | "over"; action?: React.ReactNode }) {
  const ring = tone === "over" ? "text-over" : tone === "warn" ? "text-warn" : "text-ink-2";
  return (
    <div className="panel flex items-start gap-3 p-4">
      <Info className={`mt-0.5 size-[18px] shrink-0 ${ring}`} strokeWidth={1.75} aria-hidden />
      <div className="min-w-0 flex-1 text-[13px] leading-relaxed text-ink-2">
        {children}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}

/** Esqueleto cinza suave para estados de carregamento. */
export function Skeleton({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={`animate-pulse rounded-md bg-line-soft ${className}`} style={style} aria-hidden />;
}

/**
 * Valor em reais com os centavos menores (R$ 3.450<small>,00</small>).
 * `sensitive` some quando o olho do Início está fechado.
 */
export function Money({ cents, sign, sensitive = false, centsClassName = "text-[0.6em]" }: { cents: number; sign?: "+" | "-"; sensitive?: boolean; centsClassName?: string }) {
  const text = formatBRL(Math.abs(cents));
  const i = text.lastIndexOf(",");
  const whole = (sign ? (sign === "-" ? "-" : "+") : cents < 0 ? "-" : "") + text.slice(0, i);
  const shown = (
    <span className="num">
      {whole}
      <span className={centsClassName}>{text.slice(i)}</span>
    </span>
  );
  if (!sensitive) return shown;
  return (
    <>
      <span className="money-shown">{shown}</span>
      <span className="money-hidden num" aria-label="Valor oculto">R$ ••••</span>
    </>
  );
}
