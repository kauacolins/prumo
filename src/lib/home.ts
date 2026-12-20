import "server-only";
import { prisma } from "@/lib/prisma";
import { addMonths, monthStart } from "@/lib/money";

const DAY = 24 * 60 * 60 * 1000;

/** Avança uma data mês a mês (mantendo o dia) até não estar mais no passado. */
function rollForward(date: Date, today: Date): Date {
  let d = date;
  for (let i = 0; d.getTime() < today.getTime() && i < 36; i++) {
    const next = addMonths(d, 1);
    const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
    d = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth(), Math.min(date.getUTCDate(), lastDay)));
  }
  return d;
}

const startOfToday = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
};

export const daysUntil = (d: Date) => Math.round((d.getTime() - startOfToday().getTime()) / DAY);

export type HomeCard = Awaited<ReturnType<typeof getHomeCards>>["cards"][number];

/**
 * Cartões de crédito com a fatura aberta: quanto é meu, total da fatura e próximas datas.
 * O primeiro da lista é o destaque: o que fecha ou vence primeiro.
 */
export async function getHomeCards() {
  const today = startOfToday();
  const [accounts, me] = await Promise.all([
    prisma.account.findMany({
      where: { type: "CREDIT" },
      include: { item: { select: { connectorName: true, primaryColor: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.person.findFirst({ where: { isMe: true } }),
  ]);

  const cards = await Promise.all(
    accounts.map(async (acc) => {
      const nextDue = acc.dueDate ? rollForward(acc.dueDate, today) : null;
      const nextClose = acc.closeDate ? rollForward(acc.closeDate, today) : null;
      // A fatura aberta é a que vence no próximo vencimento (competência = mês do vencimento).
      const competence = nextDue ? monthStart(nextDue) : monthStart(today);
      const bill = await getBillAmounts(acc.id, competence, me?.id ?? null);
      const usedCents =
        acc.creditLimitCents != null && acc.availableLimitCents != null
          ? acc.creditLimitCents - acc.availableLimitCents
          : null;
      return {
        id: acc.id,
        name: acc.displayName || acc.name,
        bank: acc.item.connectorName,
        brand: acc.brand,
        level: acc.level,
        /** Cor escolhida em Ajustes, senão a cor do banco na Pluggy, senão null (o cartão usa um tom neutro). */
        color: acc.color || (acc.item.primaryColor ? `#${acc.item.primaryColor}` : null),
        lastDigits: acc.number?.replace(/\D/g, "").slice(-4) || null,
        nextDue,
        nextClose,
        competence,
        billTotalCents: bill.totalCents,
        billClosed: bill.closed,
        myCents: bill.myCents,
        creditLimitCents: acc.creditLimitCents,
        usedCents,
      };
    }),
  );

  // Destaque: o próximo evento (fechamento ou vencimento) mais perto de hoje.
  const urgency = (c: (typeof cards)[number]) =>
    Math.min(c.nextClose?.getTime() ?? Infinity, c.nextDue?.getTime() ?? Infinity);
  cards.sort((a, b) => urgency(a) - urgency(b));
  return { cards, me };
}

/** Pagamento da fatura anterior: entra como crédito no cartão, mas não abate a fatura atual. */
const isBillPayment = (t: { description: string; pluggyCategory: string | null }) =>
  t.pluggyCategory === "Credit card payment" || /^(pagamento|pgto)\b/i.test(t.description.trim());

/**
 * Valor da fatura de uma competência, do jeito que o banco calcula: compras menos estornos e créditos
 * (o pagamento da fatura anterior não conta). Se a fatura já fechou, vale o total informado pelo banco.
 * "Minha parte" desconta as compras minhas que foram estornadas (crédito de mesmo valor, até 120 dias depois).
 */
async function getBillAmounts(accountId: string, competence: Date, meId: string | null) {
  const range = { gte: competence, lt: addMonths(competence, 1) };
  const mySplits = { where: { personId: meId ?? "" }, select: { amountCents: true } };
  const [closedBill, txs] = await Promise.all([
    prisma.bill.findFirst({ where: { accountId, dueDate: range }, orderBy: { dueDate: "desc" } }),
    prisma.transaction.findMany({
      where: { accountId, competence: range, ignored: false },
      select: { date: true, type: true, amountCents: true, description: true, pluggyCategory: true, splits: mySplits },
    }),
  ]);

  const sum = (xs: { amountCents: number }[]) => xs.reduce((s, x) => s + x.amountCents, 0);
  const debits = txs.filter((t) => t.type === "DEBIT");
  const credits = txs.filter((t) => t.type === "CREDIT" && !isBillPayment(t)).sort((a, b) => a.date.getTime() - b.date.getTime());

  let myCents = sum(debits.flatMap((t) => t.splits));
  if (meId && credits.length) {
    const dates = credits.map((c) => c.date.getTime());
    const candidates = await prisma.transaction.findMany({
      where: {
        accountId,
        type: "DEBIT",
        amountCents: { in: credits.map((c) => c.amountCents) },
        date: { gte: new Date(Math.min(...dates) - 120 * DAY), lte: new Date(Math.max(...dates) + DAY) },
      },
      select: { id: true, date: true, amountCents: true, splits: mySplits },
      orderBy: { date: "desc" },
    });
    const used = new Set<string>();
    for (const c of credits) {
      const match = candidates.find(
        (d) => !used.has(d.id) && d.amountCents === c.amountCents && d.date.getTime() <= c.date.getTime() + DAY,
      );
      if (!match) continue;
      used.add(match.id);
      myCents -= sum(match.splits);
    }
  }

  return {
    closed: !!closedBill,
    totalCents: closedBill ? closedBill.totalAmountCents : Math.max(0, sum(debits) - sum(credits)),
    myCents: Math.max(0, myCents),
  };
}

export async function getRecentTransactions(accountId: string | null, take = 20) {
  return prisma.transaction.findMany({
    where: {
      account: { type: "CREDIT" },
      // Parcelas futuras já vêm da Pluggy com data adiante; "últimas" é só até hoje.
      date: { lt: new Date(startOfToday().getTime() + DAY) },
      ...(accountId ? { accountId } : {}),
    },
    include: {
      account: { select: { id: true, name: true } },
      splits: { include: { person: true } },
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take,
  });
}
