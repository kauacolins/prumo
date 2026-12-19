import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { addMonths, formatBRL, monthKey, parseMonth, shortDate } from "@/lib/money";
import { categoryOf, listCategories } from "@/lib/reports";
import { BulkAssignBar, SelectAll, SelectBox } from "@/components/bulk-assign";
import { EmptyState, MonthPicker, PageTitle, PersonDot, PersonTag } from "@/components/ui";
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
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`rounded-full px-3.5 py-1.5 text-sm transition-colors ${active ? "bg-ink text-surface" : "text-ink-2 hover:text-ink"}`}
      >
        {label}
      </Link>
    );
  };
  const expenses = txs.filter((t) => t.type === "DEBIT" && !t.ignored);
  const totalCents = expenses.reduce((sum, t) => sum + t.amountCents, 0);

  return (
    <div className="space-y-6">
      <PageTitle aside={<MonthPicker month={month} basePath="/compras" extra={onlyPending ? "&filtro=pendentes" : ""} />}>
        Compras
      </PageTitle>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-full border border-line bg-surface p-1">
          {tab(null, "Todas")}
          {tab("pendentes", "Sem dono")}
        </div>
        <p className="num text-sm text-ink-2">
          {expenses.length} {expenses.length === 1 ? "compra" : "compras"}, {formatBRL(totalCents)}
        </p>
      </div>

      {people.length === 0 && (
        <EmptyState action={<Link href="/configuracoes" className="btn-primary">Cadastrar pessoas</Link>}>
          Para dizer de quem é cada compra, cadastre antes as pessoas que usam o cartão.
        </EmptyState>
      )}

      <datalist id="categories">
        {categories.map((c) => <option key={c} value={c} />)}
      </datalist>

      {txs.length === 0 ? (
        <EmptyState>
          {onlyPending ? "Tudo classificado neste mês." : "Nenhuma compra nesta fatura."}
        </EmptyState>
      ) : (
        <div className="panel">
        {people.length > 0 && txs.some((t) => t.type === "DEBIT") && (
          <div className="border-b border-line-soft px-4 py-3">
            <SelectAll />
          </div>
        )}
        <ul className="divide-y divide-line-soft">
          {txs.map((t) => {
            const isCredit = t.type === "CREDIT";
            const card = t.cardNumber?.replace(/\D/g, "").slice(-4);
            return (
              <li
                key={t.id}
                className={`space-y-3 px-4 py-4 last:rounded-b-3xl has-[.bulk-box:checked]:bg-accent-soft/60 ${t.ignored ? "opacity-55" : ""}`}
              >
                <div className="flex items-start justify-between gap-3">
                  {!isCredit && people.length > 0 && <SelectBox txId={t.id} label={t.description} />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="truncate font-medium">{t.description}</span>
                      {t.totalInstallments && t.totalInstallments > 1 && (
                        <span className="num shrink-0 text-xs text-ink-2">
                          {t.installmentNumber} de {t.totalInstallments}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
                      <span className="num">{shortDate(t.date)}</span>
                      {card && <span className="num">cartão {card}</span>}
                      {t.status === "PENDING" && <span className="text-ink-3">Pendente</span>}
                      {t.ignored && <span className="text-ink-3">Não conta nos limites</span>}
                      {t.splits.map((s) => (
                        <span key={s.id} className="inline-flex items-center gap-1">
                          <PersonTag name={s.person.name} color={s.person.color} />
                          {t.splits.length > 1 && <span className="num">{formatBRL(s.amountCents)}</span>}
                        </span>
                      ))}
                      {t.assignment === "RULE" && <span className="text-ink-3">por regra</span>}
                    </div>
                  </div>
                  <span className={`num shrink-0 font-medium ${isCredit ? "text-ok" : ""}`}>
                    {isCredit ? "+" : ""}
                    {formatBRL(t.amountCents)}
                  </span>
                </div>

                {!isCredit && (
                  <div className={people.length > 0 ? "pl-[30px]" : ""}>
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
                        className="input w-40 py-1 text-xs"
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
                                className={`btn py-1 text-xs ${owner ? "border-ink bg-ink text-surface hover:border-ink" : ""}`}
                              >
                                <PersonDot color={p.color} /> {p.name}
                              </button>
                            );
                          })}
                          <label className="flex items-center gap-1 text-xs text-ink-2" title="Cria uma regra para as próximas compras iguais">
                            <input type="checkbox" name="remember" className="accent-[var(--color-accent)]" /> Lembrar
                          </label>
                        </form>
                        {people.length > 1 && (
                          <form action={splitEquallyAction}>
                            <input type="hidden" name="txId" value={t.id} />
                            <button className="btn py-1 text-xs">Dividir</button>
                          </form>
                        )}
                      </>
                    )}

                    <div className="ml-auto flex items-center gap-3 text-xs">
                      {t.splits.length > 0 && (
                        <form action={unassignAction}>
                          <input type="hidden" name="txId" value={t.id} />
                          <button className="text-ink-2 link">Desfazer</button>
                        </form>
                      )}
                      <form action={toggleIgnoreAction}>
                        <input type="hidden" name="txId" value={t.id} />
                        <button className="text-ink-2 link">{t.ignored ? "Voltar a contar" : "Não contar"}</button>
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
      <summary className="cursor-pointer list-none text-xs text-ink-2 link [&::-webkit-details-marker]:hidden">
        <span className="group-open:hidden">Alterar</span>
        <span className="hidden group-open:inline">Fechar</span>
      </summary>
      <div className="mt-3">{row}</div>
    </details>
  );
}
