import "server-only";
import { prisma } from "@/lib/prisma";
import { inheritInstallmentAssignments } from "@/lib/installments";

type RuleLike = { kind: string; pattern: string; personId: string; category: string | null };
type TxLike = { description: string; cardNumber: string | null };

const digits = (s: string) => s.replace(/\D/g, "");

/** Regras de final do cartão têm prioridade sobre as de descrição. */
export function findMatchingRule<R extends RuleLike>(tx: TxLike, rules: R[]): R | undefined {
  const card = tx.cardNumber ? digits(tx.cardNumber) : "";
  const byCard = rules.find(
    (r) => r.kind === "CARD" && card && digits(r.pattern) && card.endsWith(digits(r.pattern)),
  );
  if (byCard) return byCard;
  const desc = tx.description.toLowerCase();
  return rules.find((r) => r.kind === "DESCRIPTION" && desc.includes(r.pattern.toLowerCase()));
}

/**
 * Classifica as compras ainda sem atribuição. Antes das regras, parcelas novas herdam a atribuição
 * das outras parcelas da mesma compra. Retorna quantas foram classificadas.
 */
export async function applyRulesToUnassigned(transactionIds?: string[]): Promise<number> {
  const inherited = await inheritInstallmentAssignments(transactionIds);
  const rules = await prisma.assignmentRule.findMany({ orderBy: { createdAt: "asc" } });
  if (!rules.length) return inherited;

  const pending = await prisma.transaction.findMany({
    where: {
      assignment: "NONE",
      type: "DEBIT",
      ignored: false,
      ...(transactionIds ? { id: { in: transactionIds } } : {}),
    },
    select: { id: true, description: true, cardNumber: true, amountCents: true },
  });

  let count = 0;
  for (const tx of pending) {
    const rule = findMatchingRule(tx, rules);
    if (!rule) continue;
    await prisma.$transaction([
      prisma.transactionSplit.deleteMany({ where: { transactionId: tx.id } }),
      prisma.transactionSplit.create({
        data: { transactionId: tx.id, personId: rule.personId, amountCents: tx.amountCents },
      }),
      prisma.transaction.update({
        where: { id: tx.id },
        data: { assignment: "RULE", ...(rule.category ? { categoryOverride: rule.category } : {}) },
      }),
    ]);
    count++;
  }
  return inherited + count;
}
