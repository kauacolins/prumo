import "server-only";
import { prisma } from "@/lib/prisma";
import { addMonths, monthKey, monthStart } from "@/lib/money";

/**
 * Regras da fatura do cartão, usadas no Início e na tela Fatura:
 * valor como o banco calcula, datas de vencimento/fechamento, status e encargos.
 */

export const DAY = 24 * 60 * 60 * 1000;

export const startOfToday = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
};

/** Mesmo dia do mês em outro mês (31 vira o último dia quando o mês é mais curto). */
function sameDayIn(month: Date, day: number) {
  const lastDay = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), Math.min(day, lastDay)));
}

/** Avança uma data mês a mês (mantendo o dia) até não estar mais no passado. */
export function rollForward(date: Date, today: Date): Date {
  let d = date;
  for (let i = 0; d.getTime() < today.getTime() && i < 36; i++) d = sameDayIn(addMonths(d, 1), date.getUTCDate());
  return d;
}

/**
 * Cartão com as datas do ciclo: os dias escolhidos em Ajustes valem mais que as datas do banco.
 * A base é janeiro (31 dias, para não perder o dia) do ano atual; o mês certo vem de rollForward/billDates.
 */
export function withCycle<T extends { dueDate: Date | null; closeDate: Date | null; dueDay: number | null; closeDay: number | null }>(
  acc: T,
  today = startOfToday(),
): T {
  if (!acc.dueDay || !acc.closeDay) return acc;
  const base = (day: number) => new Date(Date.UTC(today.getUTCFullYear(), 0, day));
  return { ...acc, dueDate: base(acc.dueDay), closeDate: base(acc.closeDay) };
}

/** Competência da fatura aberta: o mês do próximo vencimento (ou o mês atual, sem vencimento conhecido). */
export function openCompetence(acc: { dueDate: Date | null }, today = startOfToday()) {
  return acc.dueDate ? monthStart(rollForward(acc.dueDate, today)) : monthStart(today);
}

/**
 * Vencimento e fechamento da fatura de uma competência. Com a fatura da Pluggy, vale o vencimento dela;
 * sem ela, os dias do cartão aplicados ao mês. O fechamento vem antes do vencimento (pode ser no mês anterior).
 */
export function billDates(acc: { dueDate: Date | null; closeDate: Date | null }, competence: Date, billDue?: Date | null) {
  const due = billDue ?? (acc.dueDate ? sameDayIn(competence, acc.dueDate.getUTCDate()) : null);
  if (!due || !acc.closeDate) return { due, close: null };
  // Fatura do banco com vencimento de um ciclo antigo (os dias mudaram): não sabemos quando fechou.
  // A folga cobre vencimento adiado por fim de semana ou feriado.
  if (billDue && acc.dueDate && Math.abs(billDue.getTime() - sameDayIn(monthStart(billDue), acc.dueDate.getUTCDate()).getTime()) > 4 * DAY)
    return { due, close: null };
  const closeDay = acc.closeDate.getUTCDate();
  let close = sameDayIn(monthStart(due), closeDay);
  if (close.getTime() >= due.getTime()) close = sameDayIn(addMonths(monthStart(due), -1), closeDay);
  return { due, close };
}

/** Pagamento da fatura anterior: entra como crédito no cartão, mas não abate a fatura atual. */
export const isBillPayment = (t: { description: string; pluggyCategory: string | null }) =>
  t.pluggyCategory === "Credit card payment" || /^(pagamento|pgto)\b/i.test(t.description.trim());

/** Juros, IOF, multa, encargos e anuidade (categoria da Pluggy, em pt ou en, ou descrição). */
const FEE_RULES: RegExp[] = [
  /\bjuros\b|interest/i,
  /\biof\b/i,
  /\bmulta\b|late fee|penalt/i,
  /encargo|\bcharges?\b/i,
  /anuidade|annual fee/i,
  /\btarifa\b|bank fees?|service fee/i,
];

export const isFee = (t: { description: string; pluggyCategory: string | null; categoryOverride?: string | null }) =>
  [t.categoryOverride, t.pluggyCategory, t.description].some((text) => !!text && FEE_RULES.some((re) => re.test(text)));

const sum = (xs: { amountCents: number }[]) => xs.reduce((s, x) => s + x.amountCents, 0);

type RefundTx = { id: string; date: Date; amountCents: number };

/**
 * Compra que cada estorno desfaz: mesmo valor, feita até 120 dias antes. Cada compra é usada uma vez;
 * `debits` vem da mais nova para a mais antiga e `credits`, da mais antiga para a mais nova.
 */
function matchRefunds<T extends RefundTx>(credits: { date: Date; amountCents: number }[], debits: T[]): T[] {
  if (!credits.length) return [];
  const oldest = credits[0].date.getTime() - 120 * DAY;
  const used = new Set<string>();
  const matches: T[] = [];
  for (const c of credits) {
    const match = debits.find(
      (d) => !used.has(d.id) && d.amountCents === c.amountCents && d.date.getTime() >= oldest && d.date.getTime() <= c.date.getTime() + DAY,
    );
    if (!match) continue;
    used.add(match.id);
    matches.push(match);
  }
  return matches;
}

/**
 * Valor da fatura de uma competência, do jeito que o banco calcula: compras menos estornos e créditos
 * (o pagamento da fatura anterior não conta). Se a fatura já fechou, vale o total informado pelo banco.
 * A parte de cada pessoa desconta as compras dela que foram estornadas (crédito de mesmo valor, até
 * 120 dias depois). `perPerson` tem a parte de quem tem compra na fatura; `myCents`, a de `meId`.
 */
export async function getBillAmounts(accountId: string, competence: Date, meId: string | null) {
  const range = { gte: competence, lt: addMonths(competence, 1) };
  const splits = { select: { personId: true, amountCents: true } };
  const [closedBill, txs] = await Promise.all([
    prisma.bill.findFirst({ where: { accountId, dueDate: range }, orderBy: { dueDate: "desc" } }),
    prisma.transaction.findMany({
      where: { accountId, competence: range, ignored: false },
      select: { date: true, type: true, amountCents: true, description: true, pluggyCategory: true, splits },
    }),
  ]);

  const debits = txs.filter((t) => t.type === "DEBIT");
  const credits = txs.filter((t) => t.type === "CREDIT" && !isBillPayment(t)).sort((a, b) => a.date.getTime() - b.date.getTime());

  const perPerson = new Map<string, number>();
  const add = (xs: { personId: string; amountCents: number }[], sign: 1 | -1) => {
    for (const x of xs) perPerson.set(x.personId, (perPerson.get(x.personId) ?? 0) + sign * x.amountCents);
  };
  for (const t of debits) add(t.splits, 1);

  if (credits.length) {
    const dates = credits.map((c) => c.date.getTime());
    const candidates = await prisma.transaction.findMany({
      where: {
        accountId,
        type: "DEBIT",
        amountCents: { in: credits.map((c) => c.amountCents) },
        date: { gte: new Date(Math.min(...dates) - 120 * DAY), lte: new Date(Math.max(...dates) + DAY) },
      },
      select: { id: true, date: true, amountCents: true, splits },
      orderBy: { date: "desc" },
    });
    for (const match of matchRefunds(credits, candidates)) add(match.splits, -1);
  }
  for (const [id, cents] of perPerson) perPerson.set(id, Math.max(0, cents));

  return {
    closed: !!closedBill,
    bill: closedBill,
    totalCents: closedBill ? closedBill.totalAmountCents : Math.max(0, sum(debits) - sum(credits)),
    myCents: meId ? (perPerson.get(meId) ?? 0) : 0,
    perPerson,
  };
}

export type BillStatus = "open" | "closed" | "paid" | "future";

/**
 * Status de uma fatura: paga (marcada no app) > fechada (a Pluggy trouxe a fatura, o mês já passou ou
 * a data de fechamento, que ainda entra na fatura, já passou) > futura (depois da próxima fatura) > aberta.
 */
export function billStatus({
  paid,
  hasBill,
  competence,
  open,
  closeDate,
  today = startOfToday(),
}: {
  paid: boolean;
  hasBill: boolean;
  competence: Date;
  open: Date;
  closeDate?: Date | null;
  today?: Date;
}): BillStatus {
  if (paid) return "paid";
  if (hasBill) return "closed";
  if (competence.getTime() > open.getTime()) return "future";
  if (competence.getTime() < open.getTime()) return "closed";
  if (closeDate && closeDate.getTime() < today.getTime()) return "closed";
  return "open";
}

/** Já paga? Marcada na fatura da Pluggy (Bill.paidAt) ou, sem ela, em BillPaymentMark. */
export async function isBillPaid(accountId: string, competence: Date) {
  const range = { gte: competence, lt: addMonths(competence, 1) };
  const [bill, mark] = await Promise.all([
    prisma.bill.findFirst({ where: { accountId, dueDate: range, paidAt: { not: null } }, select: { id: true } }),
    prisma.billPaymentMark.findUnique({ where: { accountId_competence: { accountId, competence } }, select: { id: true } }),
  ]);
  return !!bill || !!mark;
}

/**
 * Fatura que a tela Fatura abre por padrão: a próxima a vencer (aberta ou já fechada, esperando
 * pagamento). Se ela já foi marcada como paga, a seguinte.
 */
export async function defaultBillMonth(acc: { id: string; dueDate: Date | null }, today = startOfToday()) {
  const next = openCompetence(acc, today);
  return (await isBillPaid(acc.id, next)) ? addMonths(next, 1) : next;
}

/**
 * Total de cada competência dos cartões (para o gráfico): meses com compras, dos últimos 12 até as
 * parcelas futuras. Mesma conta de getBillAmounts, mas numa consulta só. `myCents` é a parte de `meId`.
 */
export async function getBillSeries(accountIds: string[], meId: string | null, today = startOfToday()) {
  if (!accountIds.length) return [];
  const since = addMonths(monthStart(today), -12);
  const [txs, bills] = await Promise.all([
    prisma.transaction.findMany({
      // 6 meses a mais: compras antigas que um estorno do período pode desfazer.
      where: { accountId: { in: accountIds }, competence: { gte: addMonths(since, -6) } },
      select: {
        id: true, date: true, accountId: true, competence: true, type: true, amountCents: true, ignored: true,
        description: true, pluggyCategory: true,
        splits: { where: { personId: meId ?? "" }, select: { amountCents: true } },
      },
      orderBy: { date: "desc" },
    }),
    prisma.bill.findMany({ where: { accountId: { in: accountIds }, dueDate: { gte: since } }, select: { accountId: true, dueDate: true, totalAmountCents: true } }),
  ]);

  // Por cartão e mês: débitos - créditos (sem pagamento), ou o total da fatura fechada.
  const net = new Map<string, number>();
  const mine = new Map<string, number>();
  const credits = new Map<string, typeof txs>();
  const myShare = (t: (typeof txs)[number]) => t.splits.reduce((s, x) => s + x.amountCents, 0);
  for (const t of txs) {
    if (t.ignored || t.competence < since || (t.type === "CREDIT" && isBillPayment(t))) continue;
    const key = `${t.accountId}|${monthKey(t.competence)}`;
    net.set(key, (net.get(key) ?? 0) + (t.type === "DEBIT" ? t.amountCents : -t.amountCents));
    if (t.type === "DEBIT") mine.set(key, (mine.get(key) ?? 0) + myShare(t));
    else credits.set(key, [t, ...(credits.get(key) ?? [])]);
  }
  for (const [key, list] of credits) {
    const debits = txs.filter((t) => t.type === "DEBIT" && t.accountId === list[0].accountId);
    for (const match of matchRefunds(list, debits)) mine.set(key, (mine.get(key) ?? 0) - myShare(match));
  }
  for (const b of bills) net.set(`${b.accountId}|${monthKey(monthStart(b.dueDate))}`, b.totalAmountCents);

  const byMonth = new Map<string, { month: string; cents: number; myCents: number }>();
  for (const [key, cents] of net) {
    const month = key.split("|")[1];
    const point = byMonth.get(month) ?? { month, cents: 0, myCents: 0 };
    point.cents += Math.max(0, cents);
    point.myCents += Math.max(0, mine.get(key) ?? 0);
    byMonth.set(month, point);
  }
  return [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
}
