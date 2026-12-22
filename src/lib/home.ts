import "server-only";
import { prisma } from "@/lib/prisma";
import { DAY, getBillAmounts, openCompetence, rollForward, startOfToday, withCycle } from "@/lib/bill";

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
    accounts.map((a) => withCycle(a, today)).map(async (acc) => {
      const nextDue = acc.dueDate ? rollForward(acc.dueDate, today) : null;
      const nextClose = acc.closeDate ? rollForward(acc.closeDate, today) : null;
      // A fatura aberta é a que vence no próximo vencimento (competência = mês do vencimento).
      const competence = openCompetence(acc, today);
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
