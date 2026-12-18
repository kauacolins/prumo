import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { addMonths, formatBRL, monthKey, parseMonth, shortDate } from "@/lib/money";
import { categoryOf, listCategories } from "@/lib/reports";
import { MonthPicker, PersonDot } from "@/components/ui";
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
      <Link href={href} className={`rounded-md px-3 py-1.5 text-sm ${active ? "bg-zinc-900 text-white" : "hover:bg-zinc-100"}`}>
        {label}
      </Link>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <MonthPicker month={month} basePath="/compras" />
        <div className="flex gap-1">
          {tab(null, "Todas")}
          {tab("pendentes", "A classificar")}
        </div>
      </div>

      {people.length === 0 && (
        <div className="card text-sm">
          Cadastre as pessoas em <Link className="underline" href="/configuracoes">Configurações</Link> para poder classificar.
        </div>
      )}

      <datalist id="categories">
        {categories.map((c) => <option key={c} value={c} />)}
      </datalist>

      <div className="card divide-y divide-zinc-100 p-0">
        {txs.length === 0 && <div className="p-5 text-sm text-zinc-500">Nenhuma compra neste mês.</div>}
        {txs.map((t) => {
          const isCredit = t.type === "CREDIT";
          return (
            <div key={t.id} className={`grid gap-3 p-4 md:grid-cols-[1fr_auto] ${t.ignored ? "opacity-50" : ""}`}>
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="text-xs text-zinc-500 tabular-nums">{shortDate(t.date)}</span>
                  <span className="truncate font-medium">{t.description}</span>
                  {t.totalInstallments && t.totalInstallments > 1 && (
                    <span className="text-xs text-zinc-500">{t.installmentNumber}/{t.totalInstallments}</span>
                  )}
                  {t.status === "PENDING" && <span className="rounded bg-zinc-100 px-1.5 text-xs text-zinc-600">pendente</span>}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                  <span>{t.account.name}</span>
                  {t.cardNumber && <span>cartão final {t.cardNumber.replace(/\D/g, "").slice(-4)}</span>}
                  {!isCredit && (
                    <form action={setCategoryAction} className="flex items-center gap-1">
                      <input type="hidden" name="txId" value={t.id} />
                      <input
                        name="category"
                        list="categories"
                        defaultValue={t.categoryOverride ?? ""}
                        placeholder={categoryOf(t)}
                        className="w-36 rounded border border-transparent bg-transparent px-1 hover:border-zinc-300 focus:border-zinc-400"
                      />
                    </form>
                  )}
                  {t.splits.map((s) => (
                    <span key={s.id} className="inline-flex items-center gap-1">
                      <PersonDot color={s.person.color} /> {s.person.name} {t.splits.length > 1 && formatBRL(s.amountCents)}
                    </span>
                  ))}
                  {t.assignment === "RULE" && <span className="text-zinc-400">(por regra)</span>}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <span className={`w-28 text-right font-semibold tabular-nums ${isCredit ? "text-emerald-600" : ""}`}>
                  {isCredit ? "+" : ""}{formatBRL(t.amountCents)}
                </span>
                {!isCredit && people.length > 0 && (
                  <>
                    <form action={assignAction} className="flex items-center gap-1">
                      <input type="hidden" name="txId" value={t.id} />
                      {people.map((p) => (
                        <button key={p.id} name="personId" value={p.id} className="btn gap-1" title={`É de ${p.name}`}>
                          <PersonDot color={p.color} /> {p.name}
                        </button>
                      ))}
                      <label className="ml-1 flex items-center gap-1 text-xs text-zinc-500" title="Cria uma regra para as próximas compras iguais">
                        <input type="checkbox" name="remember" /> lembrar
                      </label>
                    </form>
                    {people.length > 1 && (
                      <form action={splitEquallyAction}>
                        <input type="hidden" name="txId" value={t.id} />
                        <button className="btn" title="Dividir igualmente">÷</button>
                      </form>
                    )}
                    {t.splits.length > 0 && (
                      <form action={unassignAction}>
                        <input type="hidden" name="txId" value={t.id} />
                        <button className="btn" title="Voltar para a classificar">↺</button>
                      </form>
                    )}
                    <form action={toggleIgnoreAction}>
                      <input type="hidden" name="txId" value={t.id} />
                      <button className="btn" title={t.ignored ? "Voltar a contar" : "Não contar nos limites"}>
                        {t.ignored ? "Contar" : "Ignorar"}
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
