import Link from "next/link";
import { CircleCheck, Receipt } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { DAY, isBillPayment, startOfToday } from "@/lib/bill";
import { addMonths, monthKey, parseMonth } from "@/lib/money";
import { categoryOf, listCategories } from "@/lib/reports";
import { TxSheetRow } from "@/components/bill-client";
import { BulkAssignBar, SelectableList, SelectBox } from "@/components/bulk-assign";
import { TxAmount, TxTile } from "@/components/tx";
import { TxDetail } from "@/components/tx-detail";
import { EmptyState, Money, MonthPicker, Notice, PageTitle, PersonDot } from "@/components/ui";

export const dynamic = "force-dynamic";

const dayFmt = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" });

function dayLabel(date: Date, today: Date) {
  const diff = Math.floor((date.getTime() - today.getTime()) / DAY);
  return diff === 0 ? "Hoje" : diff === -1 ? "Ontem" : dayFmt.format(date);
}

export default async function Compras({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; filtro?: string }>;
}) {
  const sp = await searchParams;
  const month = parseMonth(sp.month);
  const onlyPending = sp.filtro === "pendentes";
  const today = startOfToday();

  const [txs, people, categories] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        competence: { gte: month, lt: addMonths(month, 1) },
        account: { type: "CREDIT" },
        ...(onlyPending ? { assignment: "NONE", type: "DEBIT", ignored: false } : {}),
      },
      include: { splits: { include: { person: true } }, account: { select: { name: true, displayName: true } } },
      orderBy: [{ date: "desc" }, { description: "asc" }],
    }),
    prisma.person.findMany({ orderBy: [{ isMe: "desc" }, { createdAt: "asc" }] }),
    listCategories(),
  ]);

  const tab = (filtro: string | null, label: string) => {
    const active = (filtro === "pendentes") === onlyPending;
    const href = `/compras?month=${monthKey(month)}${filtro ? `&filtro=${filtro}` : ""}`;
    return (
      <Link href={href} scroll={false} aria-current={active ? "page" : undefined} className="tab">
        {label}
      </Link>
    );
  };
  const totalCents = txs.filter((t) => t.type === "DEBIT" && !t.ignored).reduce((sum, t) => sum + t.amountCents, 0);

  // Um card por dia: a data sai das linhas.
  const days: { label: string; txs: typeof txs }[] = [];
  for (const t of txs) {
    const label = dayLabel(t.date, today);
    const last = days.at(-1);
    if (last?.label === label) last.txs.push(t);
    else days.push({ label, txs: [t] });
  }

  return (
    <div className="space-y-5">
      <PageTitle
        subtitle={<Money cents={totalCents} sensitive centsClassName="" />}
        aside={<MonthPicker month={month} basePath="/compras" extra={onlyPending ? "&filtro=pendentes" : ""} />}
      >
        Compras
      </PageTitle>

      {people.length === 0 && (
        <Notice action={<Link href="/configuracoes?aba=pessoas" className="btn-sm">Cadastrar</Link>}>
          Cadastre quem usa o cartão para dizer de quem é cada compra.
        </Notice>
      )}

      <datalist id="categories">
        {categories.map((c) => <option key={c} value={c} />)}
      </datalist>

      {/* A chave desliga a seleção ao trocar de mês ou de aba. */}
      <SelectableList
        key={`${monthKey(month)}-${onlyPending}`}
        canSelect={people.length > 0 && txs.some((t) => t.type === "DEBIT")}
        tabs={
          <>
            {tab(null, "Todas")}
            {tab("pendentes", "Sem dono")}
          </>
        }
      >
        {txs.length === 0 && (
          <EmptyState icon={onlyPending ? CircleCheck : Receipt}>
            {onlyPending ? "Todas as compras deste mês têm dono." : "Nenhuma compra neste mês."}
          </EmptyState>
        )}
        {days.map((day) => (
          <section key={day.label} aria-label={day.label}>
            <h2 className="mb-2 text-[13px] font-medium text-ink-2">{day.label}</h2>
            <ul className="panel divide-y divide-line-soft overflow-hidden">
              {day.txs.map((t) => {
                const isCredit = t.type === "CREDIT";
                const name = t.merchantName ?? t.description;
                const category = isCredit ? "Pagamento ou estorno" : categoryOf(t);
                const installment = t.totalInstallments && t.totalInstallments > 1 ? `${t.installmentNumber}/${t.totalInstallments}` : null;
                const final = t.cardNumber?.replace(/\D/g, "").slice(-4);
                const notes = [t.status === "PENDING" && "Pendente no banco", t.assignment === "RULE" && "Dono definido por regra"].filter(Boolean);
                return (
                  <li
                    key={t.id}
                    className={`flex items-center gap-3 px-4 has-[.bulk-box:checked]:bg-accent-soft/70 ${t.ignored ? "opacity-55" : ""}`}
                  >
                    {!isCredit && people.length > 0 && (
                      <span className="hidden group-data-[selecting]/select:block">
                        <SelectBox txId={t.id} label={name} />
                      </span>
                    )}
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
                              {isCredit ? (
                                <span className="truncate">{isBillPayment(t) ? "Pagamento" : "Estorno"}</span>
                              ) : t.ignored ? (
                                <span className="truncate">Não conta nos limites</span>
                              ) : t.splits.length ? (
                                <>
                                  {t.splits.map((s) => <PersonDot key={s.id} color={s.person.color} />)}
                                  <span className="truncate">{t.splits.map((s) => s.person.name).join(" e ")}</span>
                                </>
                              ) : (
                                <span className="truncate font-medium text-brand">{people.length > 0 ? "Dizer de quem é" : category}</span>
                              )}
                            </div>
                          </div>
                          <TxAmount cents={t.amountCents} isCredit={isCredit} />
                        </>
                      }
                      detail={
                        <TxDetail
                          tx={t}
                          name={name}
                          category={category}
                          installment={installment}
                          card={`${t.account.displayName || t.account.name}${final ? ` final ${final}` : ""}`}
                          note={notes.join(" · ") || undefined}
                          people={people}
                        />
                      }
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </SelectableList>

      {people.length > 0 && <BulkAssignBar people={people} />}
    </div>
  );
}
