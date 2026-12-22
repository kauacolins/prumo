import Link from "next/link";
import { CalendarClock, CircleCheck, CreditCard as CardIcon, Lock, LockOpen, Receipt, Undo2, type LucideIcon } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { addMonths, formatBRL, monthKey, monthLabel, parseMonth, shortDate } from "@/lib/money";
import { categoryOf, listCategories } from "@/lib/reports";
import {
  billDates,
  billStatus,
  defaultBillMonth,
  getBillAmounts,
  getBillSeries,
  isBillPayment,
  isFee,
  openCompetence,
  rollForward,
  startOfToday,
  withCycle,
  type BillStatus,
} from "@/lib/bill";
import { BulkAssignBar, SelectAll, SelectBox } from "@/components/bulk-assign";
import { BillActions, BillChartSection, ShareBillButton, TxSheetRow, type Bar, type CsvRow } from "@/components/bill-client";
import { SubmitButton } from "@/components/settings";
import { TxAmount, TxTile } from "@/components/tx";
import { EmptyState, Money, MonthPicker, Notice, PersonDot, SectionTitle } from "@/components/ui";
import {
  assignAction,
  markBillPaidAction,
  setCategoryAction,
  splitEquallyAction,
  toggleIgnoreAction,
  unassignAction,
  unmarkBillPaidAction,
} from "../../actions";

export const dynamic = "force-dynamic";

const longDate = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const csvDate = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const shortMonth = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" });

/** "SET 26" */
const barLabel = (d: Date) => `${shortMonth.format(d).replace(".", "")} ${String(d.getUTCFullYear()).slice(2)}`;

const STATUS: Record<BillStatus, { label: string; className: string; icon: LucideIcon }> = {
  open: { label: "Fatura aberta", className: "text-ok", icon: LockOpen },
  closed: { label: "Fatura fechada", className: "text-over", icon: Lock },
  paid: { label: "Fatura paga", className: "text-ink-3", icon: CircleCheck },
  future: { label: "Fatura futura", className: "text-ink-3", icon: CalendarClock },
};

export default async function Fatura({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; cartao?: string; aba?: string; pessoa?: string }>;
}) {
  const sp = await searchParams;
  const aba = sp.aba === "cartoes" ? "cartoes" : "tudo";
  const today = startOfToday();

  const [cardList, me, people, categories] = await Promise.all([
    prisma.account.findMany({
      where: { type: "CREDIT" },
      include: { item: { select: { connectorName: true, primaryColor: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.person.findFirst({ where: { isMe: true } }),
    prisma.person.findMany({ orderBy: [{ isMe: "desc" }, { createdAt: "asc" }] }),
    listCategories(),
  ]);

  // Cartões na ordem da próxima fatura a vencer (empate: nome). Sem ?cartao, abre o primeiro.
  const nextDue = (a: { dueDate: Date | null }) => (a.dueDate ? rollForward(a.dueDate, today).getTime() : Infinity);
  const accounts = cardList.map((a) => withCycle(a, today)).sort(
    (a, b) => nextDue(a) - nextDue(b) || (a.displayName || a.name).localeCompare(b.displayName || b.name, "pt-BR"),
  );
  const selected = accounts.find((a) => a.id === sp.cartao) ?? accounts[0] ?? null;

  // Sem ?month, a fatura próxima ou fechada (a seguinte, se essa já foi marcada como paga).
  const hasMonth = !!sp.month && /^\d{4}-\d{2}$/.test(sp.month);
  const month = hasMonth || !selected ? parseMonth(sp.month) : await defaultBillMonth(selected, today);
  const mk = monthKey(month);
  const abaQ = aba === "cartoes" ? "&aba=cartoes" : "";
  /** month: null = sem mês (abre a fatura padrão daquele cartão). */
  // Filtro da lista por pessoa: id de Person ou "sem-dono".
  const pessoa = sp.pessoa === "sem-dono" || people.some((p) => p.id === sp.pessoa) ? sp.pessoa! : null;
  const pessoaQ = pessoa ? `&pessoa=${pessoa}` : "";
  const href = (q: { month?: string | null; cartao?: string; aba?: string; pessoa?: string | null }) => {
    const m = q.month === undefined ? mk : q.month;
    const c = q.cartao ?? selected?.id;
    const a = q.aba ?? aba;
    const p = q.pessoa === undefined ? pessoa : q.pessoa;
    const params = [m && `month=${m}`, c && `cartao=${c}`, a === "cartoes" && "aba=cartoes", p && `pessoa=${p}`].filter(Boolean).join("&");
    return `/compras/fatura?${params}`;
  };

  const header = (shareText?: { text: string; hiddenText: string }) => (
    <header className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
      <span className="size-11" aria-hidden />
      <h1 className="text-center text-[17px] font-semibold tracking-tight">Fatura</h1>
      {shareText ? (
        <ShareBillButton title={`Fatura de ${monthLabel(month)}`} text={shareText.text} hiddenText={shareText.hiddenText} />
      ) : (
        <span className="size-11" aria-hidden />
      )}
    </header>
  );

  if (!selected) {
    return (
      <div className="space-y-6">
        {header()}
        <EmptyState
          icon={CardIcon}
          action={<Link href="/configuracoes?aba=bancos" className="btn-primary w-full">Conectar cartão</Link>}
        >
          Conecte o seu cartão pelo MeuPluggy para ver as faturas.
        </EmptyState>
      </div>
    );
  }

  // ---------- Dados ----------
  // Valores de todos os cartões no mês (aba Cartões); gráfico e compras só do cartão escolhido.
  const range = { gte: month, lt: addMonths(month, 1) };
  const [cards, marks, series, txs] = await Promise.all([
    Promise.all(accounts.map((acc) => getBillAmounts(acc.id, month, me?.id ?? null).then((amounts) => ({ acc, amounts })))),
    prisma.billPaymentMark.findMany({ where: { accountId: { in: accounts.map((a) => a.id) }, competence: month } }),
    getBillSeries([selected.id], today),
    prisma.transaction.findMany({
      where: { competence: range, accountId: selected.id },
      include: {
        splits: { include: { person: true } },
        account: { select: { name: true, displayName: true, number: true } },
      },
      orderBy: [{ date: "desc" }, { description: "asc" }],
    }),
  ]);

  const perCard = cards.map(({ acc, amounts }) => {
    const paid = !!amounts.bill?.paidAt || marks.some((m) => m.accountId === acc.id);
    const dates = billDates(acc, month, amounts.bill?.dueDate);
    return {
      acc,
      amounts,
      dates,
      status: billStatus({ paid, hasBill: amounts.closed, competence: month, open: openCompetence(acc, today), closeDate: dates.close, today }),
      color: acc.color || (acc.item.primaryColor ? `#${acc.item.primaryColor}` : null),
      name: acc.displayName || acc.name,
      last: acc.number?.replace(/\D/g, "").slice(-4) || null,
    };
  });
  const current = perCard.find((c) => c.acc.id === selected.id)!;
  const status = current.status;
  const totalCents = current.amounts.totalCents;
  const myCents = current.amounts.myCents;

  // Detalhamento (compras não ignoradas)
  const counted = txs.filter((t) => !t.ignored);
  const sumOf = (xs: { amountCents: number }[]) => xs.reduce((s, x) => s + x.amountCents, 0);
  const fees = counted.filter((t) => t.type === "DEBIT" && isFee(t));
  const spent = counted.filter((t) => t.type === "DEBIT" && !isFee(t));
  const refunds = counted.filter((t) => t.type === "CREDIT" && !isBillPayment(t));

  // Gráfico: garante o mês selecionado mesmo sem compras.
  const points = series.some((p) => p.month === mk) ? series : [...series, { month: mk, cents: totalCents }].sort((a, b) => a.month.localeCompare(b.month));
  const bars: Bar[] = points.map((p) => {
    const d = parseMonth(p.month);
    return {
      month: p.month,
      cents: p.month === mk ? totalCents : p.cents,
      href: href({ month: p.month }),
      short: barLabel(d),
      label: `Fatura de ${monthLabel(d)}: ${formatBRL(p.month === mk ? totalCents : p.cents)}`,
      selected: p.month === mk,
    };
  });

  // Quanto cada pessoa tem nesta fatura (estornos já descontados) e o que está sem dono.
  const unassignedTxs = txs.filter((t) => t.type === "DEBIT" && !t.ignored && t.splits.length === 0);
  const personFilters = [
    ...people
      .map((p) => ({ id: p.id, name: p.name, color: p.color as string | null, cents: current.amounts.perPerson.get(p.id) ?? 0 }))
      .filter((f) => f.cents > 0 || f.id === pessoa),
    ...(unassignedTxs.length || pessoa === "sem-dono"
      ? [{ id: "sem-dono", name: "Sem dono", color: null, cents: unassignedTxs.reduce((s, t) => s + t.amountCents, 0) }]
      : []),
  ];
  const activeFilter = personFilters.find((f) => f.id === pessoa) ?? null;
  const listed = !pessoa
    ? txs
    : pessoa === "sem-dono"
      ? unassignedTxs
      : txs.filter((t) => t.type === "DEBIT" && t.splits.some((s) => s.personId === pessoa));
  const shareOf = (t: (typeof txs)[number]) => t.splits.find((s) => s.personId === pessoa)?.amountCents ?? null;

  const canSelect = people.length > 0 && listed.some((t) => t.type === "DEBIT");
  const ownerName = (t: (typeof txs)[number]) => t.splits.map((s) => s.person.name).join(" e ");
  const cardName = (t: (typeof txs)[number]) => t.account.displayName || t.account.name;

  const csvRows: CsvRow[] = txs.map((t) => ({
    date: csvDate.format(t.date),
    description: t.merchantName ?? t.description,
    category: t.type === "CREDIT" ? "Pagamento ou estorno" : categoryOf(t),
    card: cardName(t),
    installment: t.totalInstallments && t.totalInstallments > 1 ? `${t.installmentNumber}/${t.totalInstallments}` : "",
    owners: ownerName(t),
    cents: t.type === "CREDIT" ? t.amountCents : -t.amountCents,
  }));

  const scopeInputs = (
    <>
      <input type="hidden" name="month" value={mk} />
      <input type="hidden" name="accountIds" value={selected.id} />
    </>
  );
  const payForm =
    status === "future" ? undefined : status === "paid" ? (
      <form action={unmarkBillPaidAction} className="contents">
        {scopeInputs}
        <SubmitButton variant="secondary" className="min-h-13 w-full whitespace-nowrap rounded-[10px] px-4 text-[15px]">
          <Undo2 className="size-[18px]" strokeWidth={1.75} aria-hidden />
          Desmarcar paga
        </SubmitButton>
      </form>
    ) : (
      <form action={markBillPaidAction} className="contents">
        {scopeInputs}
        <SubmitButton className="w-full whitespace-nowrap px-4 shadow-[0_10px_24px_-14px_rgb(4_61_32/0.6)]">
          <CircleCheck className="size-[18px]" strokeWidth={1.75} aria-hidden />
          Marcar como paga
        </SubmitButton>
      </form>
    );

  const St = STATUS[status];

  return (
    <div className="space-y-6">
      {header({
        text: `Fatura de ${monthLabel(month)} (${current.name}): ${formatBRL(totalCents)}`,
        hiddenText: `Fatura de ${monthLabel(month)} (${current.name})`,
      })}

      <datalist id="categories">
        {categories.map((c) => <option key={c} value={c} />)}
      </datalist>

      {/* Filtros + gráfico */}
      <BillChartSection
        toolbar={<MonthPicker month={month} basePath="/compras/fatura" extra={`&cartao=${selected.id}${abaQ}${pessoaQ}`} />}
        between={
          accounts.length > 1 ? (
            <nav className="tabs" aria-label="Filtrar por cartão">
              {accounts.map((a) => {
                const color = a.color || (a.item.primaryColor ? `#${a.item.primaryColor}` : null);
                const last = a.number?.replace(/\D/g, "").slice(-4);
                return (
                  <Link
                    key={a.id}
                    href={href({ cartao: a.id, month: null })}
                    scroll={false}
                    aria-current={a.id === selected.id ? "true" : undefined}
                    className="tab"
                  >
                    <span className="size-2 rounded-sm" style={{ backgroundColor: color ?? "var(--color-brand)" }} aria-hidden />
                    {a.displayName || a.name}
                    {last && ` ${last}`}
                  </Link>
                );
              })}
            </nav>
          ) : null
        }
        bars={bars}
      />

      {/* Resumo */}
      <section aria-labelledby="bill-total" className="space-y-3">
        <p className={`inline-flex items-center gap-1.5 text-[13px] font-medium ${St.className}`}>
          <St.icon className="size-4" strokeWidth={1.75} aria-hidden />
          {St.label}
        </p>
        <p id="bill-total" className="text-[40px] font-semibold leading-none tracking-tight">
          <span className="sr-only">Total da fatura de {monthLabel(month)}: </span>
          <Money cents={totalCents} sensitive />
        </p>
        <div className="space-y-1 text-[13px] text-ink-2">
          {current.dates.due && <p>Vencimento · {longDate.format(current.dates.due)}</p>}
          {current.dates.close && <p>Fechamento · {longDate.format(current.dates.close)}</p>}
          {me && (
            <p>
              Sua parte · <Money cents={myCents} sensitive centsClassName="" />
            </p>
          )}
        </div>
      </section>

      {/* Abas */}
      <nav className="tabs" aria-label="Visão da fatura">
        <Link href={href({ aba: "tudo" })} scroll={false} aria-current={aba === "tudo" ? "page" : undefined} className="tab">
          Tudo
        </Link>
        <Link href={href({ aba: "cartoes" })} scroll={false} aria-current={aba === "cartoes" ? "page" : undefined} className="tab">
          Cartões
        </Link>
      </nav>

      {aba === "cartoes" ? (
        <ul className="panel divide-y divide-line-soft overflow-hidden">
          {perCard.map((c) => {
            const S = STATUS[c.status];
            return (
              <li key={c.acc.id}>
                <Link href={href({ cartao: c.acc.id, aba: "tudo" })} scroll={false} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-paper">
                  <span className="size-3 shrink-0 rounded-sm" style={{ backgroundColor: c.color ?? "var(--color-brand)" }} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-medium">
                      {c.name}
                      {c.last && <span className="num font-normal text-ink-3"> •••• {c.last}</span>}
                    </div>
                    <div className={`mt-0.5 flex items-center gap-1 text-[13px] ${S.className}`}>
                      <S.icon className="size-3.5" strokeWidth={1.75} aria-hidden />
                      {S.label}
                      {c.dates.due && <span className="text-ink-2"> · vence {shortDate(c.dates.due)}</span>}
                    </div>
                  </div>
                  <span className="shrink-0 text-[15px] font-medium">
                    <Money cents={c.amounts.totalCents} sensitive centsClassName="" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <>
          {/* Detalhamento */}
          <ul className="panel divide-y divide-line-soft overflow-hidden" aria-label="Detalhamento da fatura">
            <DetailRow label="Gasto do mês" className="text-ink">
              <Money cents={sumOf(spent)} sensitive centsClassName="" />
            </DetailRow>
            <DetailRow label="Estornos e descontos" className="text-ok">
              <Money cents={sumOf(refunds)} sign="-" sensitive centsClassName="" />
            </DetailRow>
            <DetailRow label="Juros e encargos" className="text-warn">
              <Money cents={sumOf(fees)} sensitive centsClassName="" />
            </DetailRow>
          </ul>

          <BillActions payForm={payForm} rows={csvRows} filename={`fatura-${mk}-${current.last ?? "cartao"}.csv`} />

          {/* Compras */}
          <section>
            <SectionTitle
              menu={[
                { label: "Ver todas as compras", href: `/compras?month=${mk}` },
                { label: "Compras sem dono", href: `/compras?month=${mk}&filtro=pendentes` },
                { label: "Regras automáticas", href: "/configuracoes?aba=regras" },
              ]}
            >
              Compras desta fatura
            </SectionTitle>

            {personFilters.length > 0 && (
              <div className="mb-3 space-y-3">
                <nav className="tabs" aria-label="Filtrar por pessoa">
                  <Link href={href({ pessoa: null })} scroll={false} aria-current={!pessoa ? "true" : undefined} className="tab">
                    Todas
                  </Link>
                  {personFilters.map((f) => (
                    <Link
                      key={f.id}
                      href={href({ pessoa: f.id })}
                      scroll={false}
                      aria-current={f.id === pessoa ? "true" : undefined}
                      className="tab inline-flex items-center gap-1.5"
                    >
                      {f.color && <PersonDot color={f.color} />}
                      {f.name}
                      <span className="text-ink-3">
                        <Money cents={f.cents} sensitive centsClassName="" />
                      </span>
                    </Link>
                  ))}
                </nav>
                {activeFilter && (
                  <div className="panel flex items-center justify-between gap-3 px-4 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] text-ink-2">
                        {activeFilter.id === "sem-dono" ? "Sem dono nesta fatura" : `Parte de ${activeFilter.name} nesta fatura`}
                      </p>
                      <p className="text-xs text-ink-3">
                        {listed.length} {listed.length === 1 ? "compra" : "compras"}
                        {activeFilter.id !== "sem-dono" && " · estornos já descontados"}
                      </p>
                    </div>
                    <p className="shrink-0 text-xl font-semibold tracking-tight">
                      <Money cents={activeFilter.cents} sensitive />
                    </p>
                  </div>
                )}
              </div>
            )}

            {people.length === 0 && txs.length > 0 && (
              <div className="mb-3">
                <Notice action={<Link href="/configuracoes?aba=pessoas" className="btn-sm">Cadastrar</Link>}>
                  Para dizer de quem é cada compra, cadastre antes as pessoas que usam o cartão.
                </Notice>
              </div>
            )}

            {listed.length === 0 ? (
              <EmptyState icon={Receipt}>{pessoa ? "Nenhuma compra desta pessoa nesta fatura" : "Nenhuma compra nesta fatura"}</EmptyState>
            ) : (
              <div className="panel overflow-hidden">
                {canSelect && (
                  <div className="px-4 pb-1 pt-4">
                    <SelectAll />
                  </div>
                )}
                <ul className="divide-y divide-line-soft">
                  {listed.map((t) => {
                    const isCredit = t.type === "CREDIT";
                    const share = pessoa && t.splits.length > 1 ? shareOf(t) : null;
                    const name = t.merchantName ?? t.description;
                    const category = isCredit ? "Pagamento ou estorno" : categoryOf(t);
                    const unassigned = !isCredit && !t.splits.length && !t.ignored;
                    const installment = t.totalInstallments && t.totalInstallments > 1 ? `${t.installmentNumber}/${t.totalInstallments}` : null;
                    return (
                      <li
                        key={t.id}
                        className={`flex items-center gap-3 px-4 has-[.bulk-box:checked]:bg-accent-soft/70 ${t.ignored ? "opacity-55" : ""}`}
                      >
                        {canSelect && (isCredit ? <span aria-hidden className="w-[18px] shrink-0" /> : <SelectBox txId={t.id} label={name} />)}
                        <TxSheetRow
                          title={name}
                          summary={
                            <>
                              <TxTile category={category} isCredit={isCredit} />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-baseline gap-1.5">
                                  <span className="truncate text-[15px] font-medium">{name}</span>
                                  {installment && <span className="num shrink-0 text-xs text-ink-3">{installment}</span>}
                                </div>
                                <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] text-ink-2">
                                  <span className="truncate">
                                    {category}
                                    {t.splits.length > 0 && " · "}
                                  </span>
                                  {t.splits.map((s, i) => (
                                    <span key={s.id} className="inline-flex shrink-0 items-center gap-1">
                                      <PersonDot color={s.person.color} />
                                      {s.person.name}
                                      {i < t.splits.length - 1 && ","}
                                    </span>
                                  ))}
                                </div>
                                {unassigned && <span className="mt-0.5 block text-[13px] font-medium text-brand">Dizer de quem é</span>}
                                {t.ignored && <span className="mt-0.5 block text-xs text-ink-3">Não conta nos limites</span>}
                              </div>
                              <TxAmount
                                cents={t.amountCents}
                                isCredit={isCredit}
                                date={t.date}
                                extra={
                                  share != null && (
                                    <div className="mt-0.5 text-xs text-ink-2">
                                      parte <Money cents={share} sensitive centsClassName="" />
                                    </div>
                                  )
                                }
                              />
                            </>
                          }
                          detail={
                            <TxDetail
                              tx={t}
                              name={name}
                              category={category}
                              installment={installment}
                              card={cardName(t)}
                              people={people}
                            />
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        </>
      )}

      {people.length > 0 && <BulkAssignBar people={people} />}
    </div>
  );
}

function DetailRow({ label, className, children }: { label: string; className: string; children: React.ReactNode }) {
  return (
    <li className="flex min-h-11 items-center justify-between gap-3 px-4 py-3 text-sm">
      <span className="text-ink-2">{label}</span>
      <span className={`num font-medium ${className}`}>{children}</span>
    </li>
  );
}

type DetailTx = {
  id: string;
  type: string;
  date: Date;
  amountCents: number;
  ignored: boolean;
  categoryOverride: string | null;
  splits: { id: string; personId: string; amountCents: number; person: { name: string; color: string } }[];
};

/** Detalhe da compra na folha: atribuir, dividir, desfazer, não contar e categoria (mesmas ações de Compras). */
function TxDetail({
  tx,
  name,
  category,
  installment,
  card,
  people,
}: {
  tx: DetailTx;
  name: string;
  category: string;
  installment: string | null;
  card: string;
  people: { id: string; name: string; color: string }[];
}) {
  const isCredit = tx.type === "CREDIT";
  return (
    <>
      <div className="flex items-start gap-3 pr-10">
        <TxTile category={category} isCredit={isCredit} />
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold leading-snug tracking-tight">{name}</h2>
          <p className="mt-0.5 text-[13px] text-ink-2">
            {fullDate.format(tx.date)} · {card}
            {installment && ` · parcela ${installment}`}
          </p>
        </div>
      </div>

      <p className={`text-[28px] font-semibold leading-none tracking-tight ${isCredit ? "text-ok" : ""}`}>
        <Money cents={tx.amountCents} sign={isCredit ? "+" : "-"} sensitive />
      </p>

      {tx.splits.length > 0 && (
        <ul className="space-y-1 text-[13px] text-ink-2">
          {tx.splits.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5">
                <PersonDot color={s.person.color} /> {s.person.name}
              </span>
              <span className="num">{formatBRL(s.amountCents)}</span>
            </li>
          ))}
        </ul>
      )}

      {isCredit ? (
        <p className="text-[13px] text-ink-2">Pagamentos e estornos não precisam de dono.</p>
      ) : (
        <>
          <form action={setCategoryAction} className="space-y-1.5">
            <input type="hidden" name="txId" value={tx.id} />
            <label className="label" htmlFor={`sheet-cat-${tx.id}`}>Categoria</label>
            <div className="flex gap-2">
              <input
                id={`sheet-cat-${tx.id}`}
                name="category"
                list="categories"
                defaultValue={tx.categoryOverride ?? ""}
                placeholder={category}
                autoComplete="off"
                enterKeyHint="done"
                className="field"
              />
              <button className="btn min-h-12 shrink-0">Salvar</button>
            </div>
          </form>

          {people.length > 0 ? (
            <form action={assignAction} className="space-y-2">
              <input type="hidden" name="txId" value={tx.id} />
              <p className="label mb-0">De quem é</p>
              <div className="flex flex-wrap gap-2">
                {people.map((p) => {
                  const owner = tx.splits.length === 1 && tx.splits[0].personId === p.id;
                  return (
                    <button
                      key={p.id}
                      name="personId"
                      value={p.id}
                      aria-pressed={owner}
                      className={`btn min-h-11 ${owner ? "border-brand bg-brand text-white hover:border-brand" : ""}`}
                    >
                      <PersonDot color={p.color} /> {p.name}
                    </button>
                  );
                })}
              </div>
              <label className="flex min-h-10 items-center gap-2 text-[13px] text-ink-2">
                <input type="checkbox" name="remember" className="size-4 accent-[var(--color-brand)]" />
                Lembrar para as próximas compras iguais
              </label>
            </form>
          ) : (
            <Notice action={<Link href="/configuracoes?aba=pessoas" className="btn-sm">Cadastrar</Link>}>
              Cadastre as pessoas que usam o cartão para dizer de quem é esta compra.
            </Notice>
          )}

          <div className="grid grid-cols-2 gap-2">
            {people.length > 1 && (
              <form action={splitEquallyAction}>
                <input type="hidden" name="txId" value={tx.id} />
                <button className="btn min-h-11 w-full">Dividir igualmente</button>
              </form>
            )}
            {tx.splits.length > 0 && (
              <form action={unassignAction}>
                <input type="hidden" name="txId" value={tx.id} />
                <button className="btn min-h-11 w-full">Desfazer</button>
              </form>
            )}
            <form action={toggleIgnoreAction}>
              <input type="hidden" name="txId" value={tx.id} />
              <button className="btn min-h-11 w-full">{tx.ignored ? "Voltar a contar" : "Não contar"}</button>
            </form>
          </div>
        </>
      )}
    </>
  );
}
