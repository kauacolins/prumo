import "server-only";
import { prisma } from "@/lib/prisma";
import { addMonths } from "@/lib/money";

export const NO_CATEGORY = "Sem categoria";

export const categoryOf = (t: { categoryOverride: string | null; pluggyCategory: string | null }) =>
  t.categoryOverride || t.pluggyCategory || NO_CATEGORY;

/** Só compras (DEBIT) de cartão de crédito, não ignoradas, na competência do mês. */
export const monthSpendingWhere = (month: Date) => ({
  competence: { gte: month, lt: addMonths(month, 1) },
  type: "DEBIT",
  ignored: false,
  account: { type: "CREDIT" },
});

export type BudgetLine = { id: string | null; category: string | null; limitCents: number | null; spentCents: number };

export async function getMonthSummary(month: Date) {
  const [people, budgets, txs] = await Promise.all([
    prisma.person.findMany({ orderBy: [{ isMe: "desc" }, { createdAt: "asc" }] }),
    prisma.budget.findMany(),
    prisma.transaction.findMany({
      where: monthSpendingWhere(month),
      select: {
        amountCents: true,
        categoryOverride: true,
        pluggyCategory: true,
        assignment: true,
        splits: { select: { personId: true, amountCents: true } },
      },
    }),
  ]);

  const spentByPerson = new Map<string, number>();
  const spentByPersonCategory = new Map<string, Map<string, number>>();
  const spentByCategory = new Map<string, number>();
  let totalCents = 0;
  let unassignedCents = 0;
  let unassignedCount = 0;

  for (const t of txs) {
    const cat = categoryOf(t);
    totalCents += t.amountCents;
    spentByCategory.set(cat, (spentByCategory.get(cat) ?? 0) + t.amountCents);
    if (!t.splits.length) {
      unassignedCents += t.amountCents;
      unassignedCount++;
      continue;
    }
    for (const s of t.splits) {
      spentByPerson.set(s.personId, (spentByPerson.get(s.personId) ?? 0) + s.amountCents);
      const perCat = spentByPersonCategory.get(s.personId) ?? new Map<string, number>();
      perCat.set(cat, (perCat.get(cat) ?? 0) + s.amountCents);
      spentByPersonCategory.set(s.personId, perCat);
    }
  }

  const perPerson = people.map((p) => {
    const mine = budgets.filter((b) => b.personId === p.id);
    const total = mine.find((b) => b.category === null);
    const perCat = spentByPersonCategory.get(p.id) ?? new Map<string, number>();
    const categoryLines: BudgetLine[] = mine
      .filter((b) => b.category !== null)
      .map((b) => ({ id: b.id, category: b.category, limitCents: b.amountCents, spentCents: perCat.get(b.category!) ?? 0 }))
      .sort((a, b) => ratio(b) - ratio(a));
    return {
      person: p,
      total: { id: total?.id ?? null, category: null, limitCents: total?.amountCents ?? null, spentCents: spentByPerson.get(p.id) ?? 0 } satisfies BudgetLine,
      categoryLines,
      topCategories: [...perCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    };
  });

  return {
    perPerson,
    totalCents,
    unassignedCents,
    unassignedCount,
    topCategories: [...spentByCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
  };
}

export const ratio = (l: { limitCents: number | null; spentCents: number }) =>
  l.limitCents ? l.spentCents / l.limitCents : 0;

/** Todas as categorias que já apareceram, para preencher selects. */
export async function listCategories(): Promise<string[]> {
  const [fromPluggy, fromOverride, fromBudgets] = await Promise.all([
    prisma.transaction.findMany({ distinct: ["pluggyCategory"], select: { pluggyCategory: true } }),
    prisma.transaction.findMany({ distinct: ["categoryOverride"], select: { categoryOverride: true } }),
    prisma.budget.findMany({ select: { category: true } }),
  ]);
  const all = [
    ...fromPluggy.map((t) => t.pluggyCategory),
    ...fromOverride.map((t) => t.categoryOverride),
    ...fromBudgets.map((b) => b.category),
  ].filter((c): c is string => !!c);
  return [...new Set(all)].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
