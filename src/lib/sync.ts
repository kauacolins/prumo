import "server-only";
import { prisma } from "@/lib/prisma";
import * as pluggy from "@/lib/pluggy";
import { billMonthFor, monthStart, toCents } from "@/lib/money";
import { applyRulesToUnassigned } from "@/lib/rules";

const DAY = 24 * 60 * 60 * 1000;
const FIRST_SYNC_DAYS = 365; // Open Finance costuma liberar até 12 meses
const RESYNC_OVERLAP_DAYS = 45; // pega compras pendentes que mudaram/foram confirmadas

const toDate = (s?: string | null) => (s ? new Date(s) : null);

/** Itens configurados no .env (PLUGGY_ITEM_IDS) + os já salvos no banco. */
export async function knownItemIds(): Promise<string[]> {
  const fromEnv = (process.env.PLUGGY_ITEM_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const fromDb = await prisma.pluggyItem.findMany({ select: { id: true } });
  return [...new Set([...fromEnv, ...fromDb.map((i) => i.id)])];
}

export async function syncAllItems() {
  const results = [];
  for (const id of await knownItemIds()) results.push(await syncItem(id));
  return results;
}

export async function syncItem(itemId: string) {
  try {
    const item = await pluggy.getItem(itemId);
    const previous = await prisma.pluggyItem.findUnique({ where: { id: itemId } });

    await prisma.pluggyItem.upsert({
      where: { id: itemId },
      create: { id: itemId, ...itemData(item) },
      update: itemData(item),
    });

    const since = previous?.lastSyncAt
      ? new Date(previous.lastSyncAt.getTime() - RESYNC_OVERLAP_DAYS * DAY)
      : new Date(Date.now() - FIRST_SYNC_DAYS * DAY);

    let imported = 0;
    for (const account of await pluggy.listAccounts(itemId)) {
      imported += await syncAccount(itemId, account, since);
    }
    const classified = await applyRulesToUnassigned();

    await prisma.pluggyItem.update({
      where: { id: itemId },
      data: { lastSyncAt: new Date(), lastSyncError: null },
    });
    return { itemId, ok: true as const, imported, classified };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await prisma.pluggyItem.upsert({
      where: { id: itemId },
      create: { id: itemId, lastSyncError: message },
      update: { lastSyncError: message },
    });
    return { itemId, ok: false as const, error: message };
  }
}

function itemData(item: pluggy.PluggyItem) {
  return {
    connectorName: item.connector?.name ?? null,
    status: item.status ?? null,
    executionStatus: item.executionStatus ?? null,
    errorCode: item.error?.code ?? null,
    consentExpiresAt: toDate(item.consentExpiresAt),
    pluggyUpdatedAt: toDate(item.lastUpdatedAt),
  };
}

async function syncAccount(itemId: string, acc: pluggy.PluggyAccount, since: Date) {
  const data = {
    itemId,
    type: acc.type,
    subtype: acc.subtype ?? null,
    name: acc.marketingName || acc.name,
    number: acc.number ?? null,
    balanceCents: acc.balance == null ? null : Math.round(acc.balance * 100),
    creditLimitCents: toCents(acc.creditData?.creditLimit),
    availableLimitCents: toCents(acc.creditData?.availableCreditLimit),
    closeDate: toDate(acc.creditData?.balanceCloseDate),
    dueDate: toDate(acc.creditData?.balanceDueDate),
  };
  const account = await prisma.account.upsert({
    where: { id: acc.id },
    create: { id: acc.id, ...data },
    update: data,
  });

  if (acc.type === "CREDIT") {
    try {
      for (const bill of await pluggy.listBills(acc.id)) {
        const b = { accountId: acc.id, dueDate: new Date(bill.dueDate), totalAmountCents: toCents(bill.totalAmount) ?? 0 };
        await prisma.bill.upsert({ where: { id: bill.id }, create: { id: bill.id, ...b }, update: b });
      }
    } catch (err) {
      // Faturas são opcionais em alguns conectores; seguimos sem elas.
      console.warn(`[sync] faturas indisponíveis para ${acc.id}:`, err);
    }
  }

  const remote = await pluggy.listTransactions(acc.id, { dateFrom: since });
  await upsertTransactions(account, remote);
  if (acc.type === "CREDIT") await recomputeOpenCompetence(account);

  // O que sumiu da Pluggy dentro da janela (ex.: compra pendente que virou outra) é apagado.
  await prisma.transaction.deleteMany({
    where: { accountId: acc.id, date: { gte: since }, id: { notIn: remote.map((t) => t.id) } },
  });
  return remote.length;
}

type AccountForCompetence = { id: string; type: string; closeDate: Date | null; dueDate: Date | null };

export async function upsertTransactions(account: AccountForCompetence, txs: pluggy.PluggyTransaction[]) {
  const billIds = [...new Set(txs.map((t) => t.creditCardMetadata?.billId).filter(Boolean))] as string[];
  const bills = new Map(
    (await prisma.bill.findMany({ where: { id: { in: billIds } } })).map((b) => [b.id, b]),
  );

  for (const t of txs) {
    const meta = t.creditCardMetadata ?? {};
    const date = new Date(t.date);
    const bill = meta.billId ? bills.get(meta.billId) : undefined;
    const amountCents = toCents(t.amount) ?? 0;

    const data = {
      accountId: account.id,
      date,
      description: t.description,
      amountCents,
      type: t.type,
      status: t.status,
      pluggyCategory: t.category ?? null,
      merchantName: t.merchant?.name || t.merchant?.businessName || null,
      cardNumber: meta.cardNumber ?? null,
      installmentNumber: meta.installmentNumber ?? null,
      totalInstallments: meta.totalInstallments ?? null,
      billId: bill ? bill.id : null,
      competence: competenceFor(account, date, bill?.dueDate),
    };

    const existing = await prisma.transaction.findUnique({
      where: { id: t.id },
      select: { amountCents: true, splits: true },
    });
    if (!existing) {
      await prisma.transaction.create({ data: { id: t.id, ...data } });
      continue;
    }
    await prisma.transaction.update({ where: { id: t.id }, data });

    // Valor mudou (ex.: pendente -> confirmada com IOF): reescala a divisão proporcionalmente.
    if (existing.amountCents !== amountCents && existing.splits.length && existing.amountCents > 0) {
      await rescaleSplits(existing.splits, existing.amountCents, amountCents);
    }
  }
}

function competenceFor(
  account: AccountForCompetence,
  date: Date,
  billDueDate?: Date,
  inferredCloseDay?: number | null,
) {
  if (account.type !== "CREDIT") return monthStart(date);
  if (billDueDate) return monthStart(billDueDate);
  const closeDay = account.closeDate?.getUTCDate() ?? inferredCloseDay;
  if (closeDay && account.dueDate) return billMonthFor(date, closeDay, account.dueDate.getUTCDate());
  return monthStart(date);
}

/**
 * Muitos bancos não informam a data de fechamento (balanceCloseDate). Estimamos pelo histórico:
 * o maior dia do mês de uma compra que caiu na fatura que vence nesse mesmo mês.
 */
async function inferCloseDay(accountId: string): Promise<number | null> {
  const rows = await prisma.transaction.findMany({
    where: { accountId, type: "DEBIT", installmentNumber: null, bill: { isNot: null } },
    select: { date: true, bill: { select: { dueDate: true } } },
  });
  const days = rows
    .filter(
      (r) =>
        r.bill &&
        r.date.getUTCFullYear() === r.bill.dueDate.getUTCFullYear() &&
        r.date.getUTCMonth() === r.bill.dueDate.getUTCMonth() &&
        r.date.getUTCDate() < r.bill.dueDate.getUTCDate(),
    )
    .map((r) => r.date.getUTCDate());
  return days.length ? Math.max(...days) : null;
}

/** Recalcula a competência das compras ainda sem fatura (fatura aberta e parcelas futuras). */
async function recomputeOpenCompetence(account: AccountForCompetence) {
  const closeDay = await inferCloseDay(account.id);
  const open = await prisma.transaction.findMany({
    where: { accountId: account.id, billId: null },
    select: { id: true, date: true, competence: true },
  });
  for (const t of open) {
    const competence = competenceFor(account, t.date, undefined, closeDay);
    if (competence.getTime() !== t.competence.getTime()) {
      await prisma.transaction.update({ where: { id: t.id }, data: { competence } });
    }
  }
}

async function rescaleSplits(
  splits: { id: string; amountCents: number }[],
  oldTotal: number,
  newTotal: number,
) {
  let remaining = newTotal;
  for (const [i, s] of splits.entries()) {
    const value = i === splits.length - 1 ? remaining : Math.round((s.amountCents / oldTotal) * newTotal);
    remaining -= value;
    await prisma.transactionSplit.update({ where: { id: s.id }, data: { amountCents: value } });
  }
}

// ---------- Usado pelo webhook ----------

export async function refreshTransactionsByIds(accountId: string, ids: string[]) {
  const account = await prisma.account.findUnique({ where: { id: accountId } });
  if (!account) return; // conta ainda não conhecida: o próximo syncItem resolve
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    await upsertTransactions(account, await pluggy.listTransactions(accountId, { ids: chunk }));
  }
  if (account.type === "CREDIT") await recomputeOpenCompetence(account);
  await applyRulesToUnassigned(ids);
}

export async function deleteTransactions(ids: string[]) {
  await prisma.transaction.deleteMany({ where: { id: { in: ids } } });
}
