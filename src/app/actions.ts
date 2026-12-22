"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/auth";
import { prisma } from "@/lib/prisma";
import { addMonths, parseBRLToCents, parseMonth } from "@/lib/money";
import { applyRulesToUnassigned } from "@/lib/rules";
import { propagateToInstallments } from "@/lib/installments";
import { recomputeOpenCompetence, syncAllItems, syncItem } from "@/lib/sync";

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

function done() {
  revalidatePath("/", "layout");
}

// ---------- Sincronização ----------

export async function syncNowAction() {
  await requireUser();
  await syncAllItems();
  done();
}

export async function addItemAction(fd: FormData) {
  await requireUser();
  const itemId = str(fd, "itemId");
  if (!/^[0-9a-f-]{36}$/i.test(itemId)) return;
  await syncItem(itemId);
  done();
}

export async function removeItemAction(fd: FormData) {
  await requireUser();
  await prisma.pluggyItem.delete({ where: { id: str(fd, "itemId") } });
  done();
}

// ---------- Pessoas ----------

export async function createPersonAction(fd: FormData) {
  await requireUser();
  const name = str(fd, "name");
  if (!name) return;
  const isMe = fd.get("isMe") === "on";
  if (isMe) await prisma.person.updateMany({ data: { isMe: false } });
  await prisma.person.create({ data: { name, color: str(fd, "color") || "#043d20", isMe } });
  done();
}

/** Marca quem é você (só uma pessoa por vez). */
export async function setMeAction(fd: FormData) {
  await requireUser();
  const id = str(fd, "id");
  if (!id) return;
  await prisma.$transaction([
    prisma.person.updateMany({ data: { isMe: false } }),
    prisma.person.update({ where: { id }, data: { isMe: true } }),
  ]);
  done();
}

export async function deletePersonAction(fd: FormData) {
  await requireUser();
  const id = str(fd, "id");
  // As compras dessa pessoa voltam para "a classificar".
  const txIds = (await prisma.transactionSplit.findMany({ where: { personId: id }, select: { transactionId: true } }))
    .map((s) => s.transactionId);
  await prisma.person.delete({ where: { id } });
  await prisma.transaction.updateMany({
    where: { id: { in: txIds }, splits: { none: {} } },
    data: { assignment: "NONE" },
  });
  done();
}

// ---------- Regras ----------

export async function createRuleAction(fd: FormData) {
  await requireUser();
  const kind = str(fd, "kind") === "CARD" ? "CARD" : "DESCRIPTION";
  const pattern = str(fd, "pattern");
  const personId = str(fd, "personId");
  if (!pattern || !personId) return;
  await prisma.assignmentRule.create({
    data: { kind, pattern, personId, category: str(fd, "category") || null },
  });
  await applyRulesToUnassigned();
  done();
}

export async function deleteRuleAction(fd: FormData) {
  await requireUser();
  await prisma.assignmentRule.delete({ where: { id: str(fd, "id") } });
  done();
}

// ---------- Limites ----------

export async function saveBudgetAction(fd: FormData) {
  await requireUser();
  const personId = str(fd, "personId");
  const category = str(fd, "category") || null;
  const amountCents = parseBRLToCents(str(fd, "amount"));
  if (!personId || amountCents == null) return;

  // `category` nulo não funciona no @@unique do Postgres, então fazemos o upsert na mão.
  const existing = await prisma.budget.findFirst({ where: { personId, category } });
  if (existing) await prisma.budget.update({ where: { id: existing.id }, data: { amountCents } });
  else await prisma.budget.create({ data: { personId, category, amountCents } });
  done();
}

export async function deleteBudgetAction(fd: FormData) {
  await requireUser();
  await prisma.budget.delete({ where: { id: str(fd, "id") } });
  done();
}

// ---------- Classificação das compras ----------

export async function assignAction(fd: FormData) {
  await requireUser();
  const txId = str(fd, "txId");
  const personId = str(fd, "personId");
  const tx = await prisma.transaction.findUnique({ where: { id: txId } });
  if (!tx || !personId) return;

  await prisma.$transaction([
    prisma.transactionSplit.deleteMany({ where: { transactionId: txId } }),
    prisma.transactionSplit.create({ data: { transactionId: txId, personId, amountCents: tx.amountCents } }),
    prisma.transaction.update({ where: { id: txId }, data: { assignment: "MANUAL", ignored: false } }),
  ]);
  await propagateToInstallments(txId);

  if (fd.get("remember") === "on") {
    const rule = tx.cardNumber
      ? { kind: "CARD", pattern: tx.cardNumber.replace(/\D/g, "").slice(-4) }
      : { kind: "DESCRIPTION", pattern: (tx.merchantName ?? tx.description).trim() };
    if (rule.pattern) {
      const exists = await prisma.assignmentRule.findFirst({ where: rule });
      if (!exists) await prisma.assignmentRule.create({ data: { ...rule, personId } });
      await applyRulesToUnassigned();
    }
  }
  done();
}

/** Atribui várias compras de uma vez a uma pessoa (seleção múltipla em Compras). */
export async function bulkAssignAction(fd: FormData) {
  await requireUser();
  const personId = str(fd, "personId");
  const ids = [...new Set(fd.getAll("txIds").map(String).filter(Boolean))];
  if (!personId || ids.length === 0) return;
  const person = await prisma.person.findUnique({ where: { id: personId } });
  if (!person) return;

  const txs = await prisma.transaction.findMany({
    where: { id: { in: ids }, type: "DEBIT" },
    select: { id: true, amountCents: true, totalInstallments: true },
  });
  if (txs.length === 0) return;
  const txIds = txs.map((t) => t.id);

  await prisma.$transaction([
    prisma.transactionSplit.deleteMany({ where: { transactionId: { in: txIds } } }),
    prisma.transactionSplit.createMany({
      data: txs.map((t) => ({ transactionId: t.id, personId, amountCents: t.amountCents })),
    }),
    prisma.transaction.updateMany({ where: { id: { in: txIds } }, data: { assignment: "MANUAL", ignored: false } }),
  ]);
  for (const t of txs) if ((t.totalInstallments ?? 0) > 1) await propagateToInstallments(t.id);
  done();
}

/** Divide igualmente entre todas as pessoas cadastradas. */
export async function splitEquallyAction(fd: FormData) {
  await requireUser();
  const txId = str(fd, "txId");
  const tx = await prisma.transaction.findUnique({ where: { id: txId } });
  const people = await prisma.person.findMany({ orderBy: { createdAt: "asc" } });
  if (!tx || people.length < 2) return;

  const base = Math.floor(tx.amountCents / people.length);
  const rest = tx.amountCents - base * people.length;
  await prisma.$transaction([
    prisma.transactionSplit.deleteMany({ where: { transactionId: txId } }),
    ...people.map((p, i) =>
      prisma.transactionSplit.create({
        data: { transactionId: txId, personId: p.id, amountCents: base + (i < rest ? 1 : 0) },
      }),
    ),
    prisma.transaction.update({ where: { id: txId }, data: { assignment: "MANUAL", ignored: false } }),
  ]);
  await propagateToInstallments(txId);
  done();
}

export async function unassignAction(fd: FormData) {
  await requireUser();
  const txId = str(fd, "txId");
  await prisma.$transaction([
    prisma.transactionSplit.deleteMany({ where: { transactionId: txId } }),
    prisma.transaction.update({ where: { id: txId }, data: { assignment: "NONE", ignored: false } }),
  ]);
  await propagateToInstallments(txId);
  done();
}

/** Ignorar = não conta em limite nenhum (ex.: anuidade estornada, compra devolvida). */
export async function toggleIgnoreAction(fd: FormData) {
  await requireUser();
  const txId = str(fd, "txId");
  const tx = await prisma.transaction.findUnique({ where: { id: txId } });
  if (!tx) return;
  await prisma.transaction.update({ where: { id: txId }, data: { ignored: !tx.ignored } });
  done();
}

export async function setCategoryAction(fd: FormData) {
  await requireUser();
  await prisma.transaction.update({
    where: { id: str(fd, "txId") },
    data: { categoryOverride: str(fd, "category") || null },
  });
  done();
}

// ---------- Cartões ----------

const dayOfMonth = (value: string) => (/^([1-9]|[12]\d|3[01])$/.test(value) ? Number(value) : null);

/** Apelido, cor e dias da fatura do cartão (vazio volta para o que vem do banco). */
export async function updateCardAction(fd: FormData) {
  await requireUser();
  const color = str(fd, "color");
  // Sem mudar a cor (o seletor sempre envia um valor), segue valendo a cor do banco.
  const useBankColor = fd.get("bankColor") === "on" || color.toLowerCase() === str(fd, "defaultColor").toLowerCase();
  // Os dois dias juntos ou nenhum: com um só não dá para montar o ciclo.
  const close = dayOfMonth(str(fd, "closeDay"));
  const due = dayOfMonth(str(fd, "dueDay"));
  const cycle = close && due ? { closeDay: close, dueDay: due } : { closeDay: null, dueDay: null };
  const account = await prisma.account.update({
    where: { id: str(fd, "accountId") },
    data: {
      displayName: str(fd, "displayName") || null,
      color: useBankColor || !/^#[0-9a-f]{6}$/i.test(color) ? null : color,
      ...cycle,
    },
  });
  if (account.type === "CREDIT") await recomputeOpenCompetence(account);
  done();
}

// ---------- Fatura paga ----------

/** Cartões e mês do formulário da Fatura (accountIds repetido, month = AAAA-MM). */
async function billScope(fd: FormData) {
  const ids = [...new Set(fd.getAll("accountIds").map(String).filter(Boolean))];
  const month = str(fd, "month");
  if (!ids.length || !/^\d{4}-\d{2}$/.test(month)) return null;
  const competence = parseMonth(month);
  const accounts = await prisma.account.findMany({ where: { id: { in: ids }, type: "CREDIT" }, select: { id: true } });
  return { accountIds: accounts.map((a) => a.id), competence, range: { gte: competence, lt: addMonths(competence, 1) } };
}

/**
 * Marca a fatura do mês como paga. Com a fatura da Pluggy (Bill), grava nela; sem ela, guarda a marca
 * por cartão + competência (BillPaymentMark).
 */
export async function markBillPaidAction(fd: FormData) {
  await requireUser();
  const scope = await billScope(fd);
  if (!scope) return;
  const now = new Date();
  for (const accountId of scope.accountIds) {
    const bills = await prisma.bill.updateMany({ where: { accountId, dueDate: scope.range }, data: { paidAt: now } });
    if (bills.count === 0) {
      await prisma.billPaymentMark.upsert({
        where: { accountId_competence: { accountId, competence: scope.competence } },
        create: { accountId, competence: scope.competence, paidAt: now },
        update: { paidAt: now },
      });
    }
  }
  done();
}

export async function unmarkBillPaidAction(fd: FormData) {
  await requireUser();
  const scope = await billScope(fd);
  if (!scope) return;
  await prisma.$transaction([
    prisma.bill.updateMany({ where: { accountId: { in: scope.accountIds }, dueDate: scope.range }, data: { paidAt: null } }),
    prisma.billPaymentMark.deleteMany({ where: { accountId: { in: scope.accountIds }, competence: scope.competence } }),
  ]);
  done();
}
