import "server-only";
import { prisma } from "@/lib/prisma";
import * as pluggy from "@/lib/pluggy";
import { addMonths, billMonthFor, monthStart, toCents } from "@/lib/money";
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
    primaryColor: item.connector?.primaryColor?.replace(/^#/, "") || null,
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
    brand: acc.creditData?.brand ?? null,
    level: acc.creditData?.level ?? null,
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

type AccountForCompetence = { id: string; type: string; closeDate: Date | null; dueDate: Date | null; closeDay: number | null; dueDay: number | null };

export async function upsertTransactions(account: AccountForCompetence, txs: pluggy.PluggyTransaction[]) {
  const billIds = [...new Set(txs.map((t) => t.creditCardMetadata?.billId).filter(Boolean))] as string[];
  const bills = new Map(
    (await prisma.bill.findMany({ where: { id: { in: billIds } } })).map((b) => [b.id, b]),
  );

  const [closeDay, lastBill] =
    account.type === "CREDIT" ? await Promise.all([inferCloseDay(account.id), getLastBill(account.id)]) : [null, null];

  const rows = txs.map((t) => {
    const meta = t.creditCardMetadata ?? {};
    const date = new Date(t.date);
    const bill = meta.billId ? bills.get(meta.billId) : undefined;
    return {
      id: t.id,
      accountId: account.id,
      date,
      description: t.description,
      amountCents: toCents(t.amount) ?? 0,
      type: t.type,
      status: t.status,
      pluggyCategory: t.category ?? null,
      merchantName: t.merchant?.name || t.merchant?.businessName || null,
      cardNumber: meta.cardNumber ?? null,
      installmentNumber: meta.installmentNumber ?? null,
      totalInstallments: meta.totalInstallments ?? null,
      billId: bill ? bill.id : null,
      competence: competenceFor(account, date, bill?.dueDate, closeDay, lastBill),
    };
  });

  // Uma consulta para saber o que já existe (em vez de uma por transação: o banco pode estar longe).
  const existing = new Map<string, Awaited<ReturnType<typeof findExisting>>[number]>();
  for (let i = 0; i < rows.length; i += 1000) {
    for (const e of await findExisting(rows.slice(i, i + 1000).map((r) => r.id))) existing.set(e.id, e);
  }

  // Novas: em lote.
  const fresh = rows.filter((r) => !existing.has(r.id));
  for (let i = 0; i < fresh.length; i += 500) {
    await prisma.transaction.createMany({ data: fresh.slice(i, i + 500), skipDuplicates: true });
  }

  // Existentes: só atualiza o que mudou de fato.
  for (const r of rows) {
    const old = existing.get(r.id);
    if (!old || !hasChanged(old, r)) continue;
    const { id, ...data } = r;
    await prisma.transaction.update({ where: { id }, data });

    // Valor mudou (ex.: pendente -> confirmada com IOF): reescala a divisão proporcionalmente.
    if (old.amountCents !== r.amountCents && old.splits.length && old.amountCents > 0) {
      await rescaleSplits(old.splits, old.amountCents, r.amountCents);
    }
  }
}

const COMPARED_FIELDS = [
  "accountId", "description", "amountCents", "type", "status", "pluggyCategory", "merchantName",
  "cardNumber", "installmentNumber", "totalInstallments", "billId",
] as const;

function findExisting(ids: string[]) {
  return prisma.transaction.findMany({
    where: { id: { in: ids } },
    include: { splits: { select: { id: true, amountCents: true } } },
  });
}

type Comparable = { date: Date; competence: Date } & { [K in (typeof COMPARED_FIELDS)[number]]: unknown };

function hasChanged(old: Comparable, row: Comparable) {
  if (old.date.getTime() !== row.date.getTime()) return true;
  if (old.competence.getTime() !== row.competence.getTime()) return true;
  return COMPARED_FIELDS.some((f) => old[f] !== row[f]);
}

type LastBill = { dueDate: Date; lastPurchase: Date };

/** Última fatura que o banco fechou e a data da última compra dela. */
export async function getLastBill(accountId: string): Promise<LastBill | null> {
  const bill = await prisma.bill.findFirst({
    where: { accountId, transactions: { some: {} } },
    orderBy: { dueDate: "desc" },
    select: { dueDate: true, transactions: { orderBy: { date: "desc" }, take: 1, select: { date: true } } },
  });
  return bill && { dueDate: bill.dueDate, lastPurchase: bill.transactions[0].date };
}

export function competenceFor(
  account: AccountForCompetence,
  date: Date,
  billDueDate?: Date,
  inferredCloseDay?: number | null,
  lastBill?: LastBill | null,
) {
  if (account.type !== "CREDIT") return monthStart(date);
  if (billDueDate) return monthStart(billDueDate);
  // Dias escolhidos em Ajustes: valem mais que as datas do banco.
  if (account.closeDay && account.dueDay) {
    const month = billMonthFor(date, account.closeDay, account.dueDay);
    // Quando os dias do cartão mudam, a última fatura fechou no ciclo antigo: compra posterior a ela
    // não cabe mais nessa fatura e vai para a seguinte.
    const billed = lastBill && monthStart(lastBill.dueDate);
    return billed && month <= billed && date > lastBill.lastPurchase ? addMonths(billed, 1) : month;
  }
  if (!account.dueDate) return monthStart(date);
  const dueDay = account.dueDate.getUTCDate();
  // Sem fechamento informado nem histórico suficiente: a maioria dos bancos fecha ~8 dias antes do vencimento.
  const closeDay = account.closeDate?.getUTCDate() ?? inferredCloseDay ?? ((dueDay - 9 + 30) % 30) + 1;
  return billMonthFor(date, closeDay, dueDay);
}

/**
 * Muitos bancos não informam a data de fechamento (balanceCloseDate). Estimamos pelo histórico:
 * em cada fatura fechada, o último dia incluído fica entre a última compra dela e a primeira compra
 * da fatura seguinte (ou das compras ainda sem fatura). Cada dia do mês nesse intervalo ganha um voto,
 * com peso maior para as faturas mais recentes; vence o dia mais votado.
 * Retorna o último dia do mês que ainda entra na fatura (compras depois dele vão para a próxima).
 */
async function inferCloseDay(accountId: string): Promise<number | null> {
  const purchases = { where: { type: "DEBIT", installmentNumber: null }, select: { date: true } } as const;
  const [bills, open] = await Promise.all([
    prisma.bill.findMany({
      where: { accountId },
      orderBy: { dueDate: "asc" },
      select: { dueDate: true, transactions: purchases },
    }),
    prisma.transaction.findMany({ where: { accountId, billId: null, ...purchases.where }, select: purchases.select }),
  ]);

  const day = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const votes = new Array<number>(32).fill(0);
  bills.forEach((bill, i) => {
    const due = day(bill.dueDate);
    const own = bill.transactions.map((t) => day(t.date)).filter((t) => t < due);
    if (!own.length) return;
    const last = Math.max(...own);
    const after = (i + 1 < bills.length ? bills[i + 1].transactions : open)
      .map((t) => day(t.date))
      .filter((t) => t > last);
    if (!after.length) return;
    const first = Math.min(...after);
    if (first - last > 20 * DAY) return; // intervalo largo demais (pouco uso do cartão): não informa nada
    const weight = 1 + i / bills.length;
    for (let t = last; t < first; t += DAY) votes[new Date(t).getUTCDate()] += weight;
  });

  let best = 0;
  for (let d = 1; d <= 31; d++) if (votes[d] > votes[best]) best = d;
  return best || null;
}

/** Recalcula a competência das compras ainda sem fatura (fatura aberta e parcelas futuras). */
export async function recomputeOpenCompetence(account: AccountForCompetence) {
  const [closeDay, lastBill] = await Promise.all([inferCloseDay(account.id), getLastBill(account.id)]);
  const open = await prisma.transaction.findMany({
    where: { accountId: account.id, billId: null },
    select: { id: true, date: true, competence: true },
  });
  // Um update por mês de destino (em vez de um por compra: o banco pode estar longe).
  const moved = new Map<number, string[]>();
  for (const t of open) {
    const competence = competenceFor(account, t.date, undefined, closeDay, lastBill).getTime();
    if (competence !== t.competence.getTime()) moved.set(competence, [...(moved.get(competence) ?? []), t.id]);
  }
  await prisma.$transaction(
    [...moved].map(([competence, ids]) =>
      prisma.transaction.updateMany({ where: { id: { in: ids } }, data: { competence: new Date(competence) } }),
    ),
  );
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
