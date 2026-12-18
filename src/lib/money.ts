export const toCents = (value: number | null | undefined) =>
  value == null ? null : Math.round(Math.abs(value) * 100);

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const formatBRL = (cents: number) => brl.format(cents / 100);

/** "1.234,56" | "1234.56" | "1234,5" -> centavos */
export function parseBRLToCents(input: string): number | null {
  const clean = input.replace(/[^\d,.-]/g, "");
  if (!clean) return null;
  const normalized = clean.includes(",") ? clean.replace(/\./g, "").replace(",", ".") : clean;
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
}

// ---------- Meses (competência) ----------
// Trabalhamos em UTC com o 1º dia do mês para evitar problema de fuso.

export const monthStart = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));

export const addMonths = (d: Date, n: number) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));

/** "2026-12" -> Date (1º dia, UTC). Inválido -> mês atual. */
export function parseMonth(value?: string | null): Date {
  const m = value?.match(/^(\d{4})-(\d{2})$/);
  if (m) return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1));
  return monthStart(new Date());
}

export const monthKey = (d: Date) =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

const monthFmt = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
export const monthLabel = (d: Date) => monthFmt.format(d);

const dateFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
export const shortDate = (d: Date) => dateFmt.format(d);

/**
 * Mês da fatura em que uma compra cai, usando o dia de fechamento e de vencimento do cartão.
 * Ex.: fecha dia 25, vence dia 5 -> compra em 26/11 cai na fatura que fecha 25/12 e vence em jan.
 */
export function billMonthFor(date: Date, closeDay: number, dueDay: number): Date {
  let close = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  if (date.getUTCDate() > closeDay) close = addMonths(close, 1);
  return dueDay <= closeDay ? addMonths(close, 1) : close;
}
