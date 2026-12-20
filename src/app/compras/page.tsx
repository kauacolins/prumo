import Link from "next/link";
import { ChevronRight, CircleCheck, Receipt } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { addMonths, formatBRL, monthKey, parseMonth } from "@/lib/money";
import { categoryOf, listCategories } from "@/lib/reports";
import { BulkAssignBar, SelectAll, SelectBox } from "@/components/bulk-assign";
import { TxAmount, TxTile } from "@/components/tx";
import { EmptyState, Money, MonthPicker, Notice, PageTitle, PersonDot } from "@/components/ui";
import {
  assignAction,
  setCategoryAction,
  splitEquallyAction,
  toggleIgnoreAction,
  unassignAction,
} from "../actions";

export const dynamic = "force-dynamic";

export default async function Compras({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; filtro?: string }>;
}) {
  const sp = await searchParams;
  const month = parseMonth(sp.month);
  const onlyPending = sp.filtro === "pendentes";

  const [txs, people, categories] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        competence: { gte: month, lt: addMonths(month, 1) },
        account: { type: "CREDIT" },
        ...(onlyPending ? { assignment: "NONE", type: "DEBIT", ignored: false } : {}),
      },
      include: { splits: { include: { person: true } }, account: { select: { name: true } } },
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
  const expenses = txs.filter((t) => t.type === "DEBIT" && !t.ignored);
  const totalCents = expenses.reduce((sum, t) => sum + t.amountCents, 0);

  return (
    <div className="space-y-6">
      <PageTitle
        subtitle={
          <>
            {expenses.length} {expenses.length === 1 ? "compra" : "compras"} · <Money cents={totalCents} sensitive centsClassName="" />
          </>
        }
        aside={<MonthPicker month={month} basePath="/compras" extra={onlyPending ? "&filtro=pendentes" : ""} />}
      >
        Compras
      </PageTitle>

      <nav aria-label="Filtro" className="tabs">
        {tab(null, "Todas")}
        {tab("pendentes", "Sem dono")}
        <Link href="/compras/fatura" className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-brand">
          Ver fatura
          <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden />
        </Link>
      </nav>

      {people.length === 0 && (
        <Notice action={<Link href="/configuracoes?aba=pessoas" className="btn-sm">Cadastrar</Link>}>
          Para dizer de quem é cada compra, cadastre antes as pessoas que usam o cartão.
        </Notice>
      )}

      <datalist id="categories">
        {categories.map((c) => <option key={c} value={c} />)}
      </datalist>

      {txs.length === 0 ? (
        <EmptyState icon={onlyPending ? CircleCheck : Receipt}>
          {onlyPending ? "Tudo classificado neste mês." : "Nenhuma compra nesta fatura."}
        </EmptyState>
      ) : (
        <div className="panel overflow-hidden">
        {people.length > 0 && txs.some((t) => t.type === "DEBIT") && (
          <div className="px-4 pb-1 pt-4">
            <SelectAll />
          </div>
        )}
        <ul className="divide-y divide-line-soft">
          {txs.map((t) => {
            const isCredit = t.type === "CREDIT";
            const card = t.cardNumber?.replace(/\D/g, "").slice(-4);
            const category = isCredit ? "Pagamento ou estorno" : categoryOf(t);
            const canPick = !isCredit && people.length > 0;
            return (
              <li
                key={t.id}
                className={`space-y-3 px-4 py-3.5 has-[.bulk-box:checked]:bg-accent-soft/70 ${t.ignored ? "opacity-55" : ""}`}
              >
                <div className="flex items-center gap-3">
                  {canPick ? <SelectBox txId={t.id} label={t.description} /> : people.length > 0 && <span aria-hidden className="w-[18px] shrink-0" />}
                  <TxTile category={category} isCredit={isCredit} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="truncate text-[15px] font-medium">{t.description}</span>
                      {t.totalInstallments && t.totalInstallments > 1 && (
                        <span className="num shrink-0 text-xs text-ink-3">
                          {t.installmentNumber}/{t.totalInstallments}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-ink-2">
                      <span>{category}</span>
                      {card && <span className="num">· final {card}</span>}
                      {t.status === "PENDING" && <span className="text-ink-3">· pendente</span>}
                      {t.ignored && <span className="text-ink-3">· não conta nos limites</span>}
                    </div>
                    {t.splits.length > 0 && (
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-2">
                        {t.splits.map((s) => (
                          <span key={s.id} className="inline-flex items-center gap-1.5">
                            <PersonDot color={s.person.color} /> {s.person.name}
                            {t.splits.length > 1 && <span className="num text-ink-3">{formatBRL(s.amountCents)}</span>}
                          </span>
                        ))}
                        {t.assignment === "RULE" && <span className="text-xs text-ink-3">por regra</span>}
                      </div>
                    )}
                  </div>
                  <TxAmount cents={t.amountCents} isCredit={isCredit} date={t.date} />
                </div>

                {!isCredit && (
                  <div className={people.length > 0 ? "pl-[86px]" : "pl-14"}>
                  <Actions collapsed={t.splits.length > 0 || t.ignored}>
                    <form action={setCategoryAction}>
                      <input type="hidden" name="txId" value={t.id} />
                      <label className="sr-only" htmlFor={`cat-${t.id}`}>Categoria</label>
                      <input
                        id={`cat-${t.id}`}
                        name="category"
                        list="categories"
                        defaultValue={t.categoryOverride ?? ""}
                        placeholder={categoryOf(t)}
                        className="input h-9 w-40 bg-paper py-0 text-xs sm:text-xs"
                      />
                    </form>

                    {people.length > 0 && (
                      <>
                        <form action={assignAction} className="flex flex-wrap items-center gap-1.5">
                          <input type="hidden" name="txId" value={t.id} />
                          {people.map((p) => {
                            const owner = t.splits.length === 1 && t.splits[0].personId === p.id;
                            return (
                              <button
                                key={p.id}
                                name="personId"
                                value={p.id}
                                aria-pressed={owner}
                                className={`btn min-h-9 px-3 text-xs ${owner ? "border-brand bg-brand text-white hover:border-brand" : ""}`}
                              >
                                <PersonDot color={p.color} /> {p.name}
                              </button>
                            );
                          })}
                          <label className="flex items-center gap-1 text-xs text-ink-2" title="Cria uma regra para as próximas compras iguais">
                            <input type="checkbox" name="remember" className="size-4 accent-[var(--color-brand)]" /> Lembrar
                          </label>
                        </form>
                        {people.length > 1 && (
                          <form action={splitEquallyAction}>
                            <input type="hidden" name="txId" value={t.id} />
                            <button className="btn min-h-9 px-3 text-xs">Dividir</button>
                          </form>
                        )}
                      </>
                    )}

                    <div className="ml-auto flex items-center gap-3 text-xs">
                      {t.splits.length > 0 && (
                        <form action={unassignAction}>
                          <input type="hidden" name="txId" value={t.id} />
                          <button className="min-h-9 text-ink-2 link">Desfazer</button>
                        </form>
                      )}
                      <form action={toggleIgnoreAction}>
                        <input type="hidden" name="txId" value={t.id} />
                        <button className="min-h-9 text-ink-2 link">{t.ignored ? "Voltar a contar" : "Não contar"}</button>
                      </form>
                    </div>
                  </Actions>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        </div>
      )}

      {people.length > 0 && <BulkAssignBar people={people} />}
    </div>
  );
}

/** Compras já classificadas escondem as ações atrás de "Alterar" para a lista ficar leve. */
function Actions({ collapsed, children }: { collapsed: boolean; children: React.ReactNode }) {
  const row = <div className="flex flex-wrap items-center gap-2">{children}</div>;
  if (!collapsed) return row;
  return (
    <details className="group">
      <summary className="cursor-pointer list-none text-xs font-medium text-brand [&::-webkit-details-marker]:hidden">
        <span className="group-open:hidden">Alterar</span>
        <span className="hidden group-open:inline">Fechar</span>
      </summary>
      <div className="mt-3">{row}</div>
    </details>
  );
}
