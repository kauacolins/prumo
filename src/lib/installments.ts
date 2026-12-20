import "server-only";
import { prisma } from "@/lib/prisma";

/**
 * Parcelas de uma mesma compra chegam da Pluggy como transações separadas, sem nada que as ligue.
 * Reconhecemos as "irmãs" por: mesmo cartão, mesmo total de parcelas, número de parcela diferente,
 * mesma descrição (sem o "3/10" e sem diferença de maiúsculas) e valor igual, com tolerância de
 * centavos (a 1ª parcela costuma ter alguns centavos a mais).
 */

type InstallmentTx = {
  id: string;
  accountId: string;
  date: Date;
  description: string;
  amountCents: number;
  cardNumber: string | null;
  installmentNumber: number | null;
  totalInstallments: number | null;
};

const select = {
  id: true, accountId: true, date: true, description: true, amountCents: true,
  cardNumber: true, installmentNumber: true, totalInstallments: true,
} as const;

const MONTH = 30.4 * 24 * 60 * 60 * 1000;

/** "Airton Otica 3/10" e "AIRTON OTICA" -> "airton otica" */
export const installmentKey = (description: string) =>
  description
    .toLowerCase()
    .replace(/\s*\d{1,2}\s*\/\s*\d{1,2}\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();

const tolerance = (cents: number) => Math.max(10, Math.round(cents * 0.01));
const sameCard = (a: string | null, b: string | null) => !a || !b || a.replace(/\D/g, "") === b.replace(/\D/g, "");

const isInstallment = (tx: Pick<InstallmentTx, "installmentNumber" | "totalInstallments">) =>
  (tx.totalInstallments ?? 0) > 1 && tx.installmentNumber != null && tx.installmentNumber <= tx.totalInstallments!;

/** As outras parcelas da mesma compra (sem a própria). No máximo uma por número de parcela. */
export async function findInstallmentSiblings<T extends InstallmentTx>(tx: T): Promise<InstallmentTx[]> {
  if (!isInstallment(tx)) return [];
  const tol = tolerance(tx.amountCents);
  const candidates = await prisma.transaction.findMany({
    where: {
      accountId: tx.accountId,
      type: "DEBIT",
      totalInstallments: tx.totalInstallments,
      installmentNumber: { not: tx.installmentNumber },
      amountCents: { gte: tx.amountCents - tol, lte: tx.amountCents + tol },
      id: { not: tx.id },
    },
    select,
  });

  const key = installmentKey(tx.description);
  // O banco às vezes muda o nome no meio do parcelamento ("M F Moura e Cia" -> "M F MOURA E CIA LTDA").
  const sameName = (other: string) => {
    const k = installmentKey(other);
    if (k === key) return true;
    const [short, long] = k.length < key.length ? [k, key] : [key, k];
    return short.length >= 8 && long.startsWith(short);
  };
  const matches = candidates.filter(
    (c) => isInstallment(c) && sameCard(c.cardNumber, tx.cardNumber) && sameName(c.description),
  );

  // Duas compras iguais (mesma loja, valor e nº de parcelas): fica, para cada número de parcela,
  // a que está mais perto da data esperada a partir desta parcela.
  const byNumber = new Map<number, InstallmentTx>();
  const expected = (c: InstallmentTx) => tx.date.getTime() + (c.installmentNumber! - tx.installmentNumber!) * MONTH;
  for (const c of matches) {
    const current = byNumber.get(c.installmentNumber!);
    if (!current || Math.abs(c.date.getTime() - expected(c)) < Math.abs(current.date.getTime() - expected(current))) {
      byNumber.set(c.installmentNumber!, c);
    }
  }
  return [...byNumber.values()];
}

type Split = { personId: string; amountCents: number };

/** Mesma divisão (proporcional) num valor que pode ter alguns centavos de diferença. */
function scaleSplits(splits: Split[], fromTotal: number, toTotal: number): Split[] {
  let remaining = toTotal;
  return splits.map((s, i) => {
    const value =
      i === splits.length - 1 ? remaining : fromTotal > 0 ? Math.round((s.amountCents / fromTotal) * toTotal) : 0;
    remaining -= value;
    return { personId: s.personId, amountCents: value };
  });
}

/**
 * Copia a atribuição de uma parcela (pessoas, divisão e se foi manual/regra) para as outras parcelas
 * da mesma compra. Sem divisão na origem, as irmãs também ficam sem atribuição.
 */
export async function propagateToInstallments(txId: string): Promise<number> {
  const source = await prisma.transaction.findUnique({
    where: { id: txId },
    select: { ...select, assignment: true, splits: { select: { personId: true, amountCents: true } } },
  });
  if (!source || !isInstallment(source)) return 0;
  const siblings = await findInstallmentSiblings(source);
  if (!siblings.length) return 0;

  await prisma.$transaction([
    prisma.transactionSplit.deleteMany({ where: { transactionId: { in: siblings.map((s) => s.id) } } }),
    ...(source.splits.length
      ? [
          prisma.transactionSplit.createMany({
            data: siblings.flatMap((s) =>
              scaleSplits(source.splits, source.amountCents, s.amountCents).map((x) => ({ ...x, transactionId: s.id })),
            ),
          }),
        ]
      : []),
    prisma.transaction.updateMany({
      where: { id: { in: siblings.map((s) => s.id) } },
      data: { assignment: source.splits.length ? source.assignment : "NONE" },
    }),
  ]);
  return siblings.length;
}

/**
 * Parcelas novas (vindas da sincronização) herdam a atribuição de uma parcela irmã já atribuída.
 * Retorna quantas foram atribuídas.
 */
export async function inheritInstallmentAssignments(transactionIds?: string[]): Promise<number> {
  const pending = await prisma.transaction.findMany({
    where: {
      assignment: "NONE",
      type: "DEBIT",
      ignored: false,
      totalInstallments: { gt: 1 },
      ...(transactionIds ? { id: { in: transactionIds } } : {}),
    },
    select,
  });

  let count = 0;
  for (const tx of pending) {
    const siblings = await findInstallmentSiblings(tx);
    if (!siblings.length) continue;
    const assigned = await prisma.transaction.findMany({
      where: { id: { in: siblings.map((s) => s.id) }, assignment: { not: "NONE" }, splits: { some: {} } },
      select: { amountCents: true, assignment: true, splits: { select: { personId: true, amountCents: true } } },
      orderBy: { updatedAt: "desc" },
    });
    // Escolha manual vale mais que regra; entre iguais, a mais recente.
    const from = assigned.find((a) => a.assignment === "MANUAL") ?? assigned[0];
    if (!from) continue;

    await prisma.$transaction([
      prisma.transactionSplit.deleteMany({ where: { transactionId: tx.id } }),
      prisma.transactionSplit.createMany({
        data: scaleSplits(from.splits, from.amountCents, tx.amountCents).map((x) => ({ ...x, transactionId: tx.id })),
      }),
      prisma.transaction.update({ where: { id: tx.id }, data: { assignment: from.assignment } }),
    ]);
    count++;
  }
  return count;
}
