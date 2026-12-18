import Link from "next/link";
import { formatBRL, monthKey, shortDate } from "@/lib/money";
import { categoryOf } from "@/lib/reports";
import { daysUntil, getHomeCards, getRecentTransactions } from "@/lib/home";
import { CreditCard } from "@/components/credit-card";
import { PersonDot } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ cartao?: string }> }) {
  const { cards, me } = await getHomeCards();
  const requested = (await searchParams).cartao;
  const selectedId = cards.some((c) => c.id === requested) ? requested! : null;
  const txs = await getRecentTransactions(selectedId);

  const featured = cards[0];
  const myTotal = cards.reduce((sum, c) => sum + c.myCents, 0);
  const cardHref = (id: string | null) => (id && id !== selectedId ? `/?cartao=${id}` : "/");

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Olá{me ? `, ${me.name}` : ""}</h1>
            {cards.length > 0 && (
              <p className="text-sm text-zinc-500">
                Seu gasto nas faturas da vez: <strong className="tabular-nums text-zinc-900">{formatBRL(myTotal)}</strong>
              </p>
            )}
          </div>
          {!me && cards.length > 0 && (
            <Link href="/configuracoes" className="text-xs text-amber-700 underline">
              Marque quem é você para ver seu gasto
            </Link>
          )}
        </div>

        {cards.length === 0 ? (
          <div className="card text-sm">
            Nenhum cartão ainda. Adicione a conexão do MeuPluggy em{" "}
            <Link className="underline" href="/configuracoes">Configurações</Link> e sincronize.
          </div>
        ) : (
          <div className="-mx-4 flex snap-x snap-mandatory items-center gap-4 overflow-x-auto px-4 pb-4 pt-1 [scrollbar-width:none]">
            {cards.map((c, i) => (
              <CreditCard
                key={c.id}
                card={c}
                index={i}
                featured={c.id === featured.id}
                selected={c.id === selectedId}
                href={cardHref(c.id)}
                daysToClose={c.nextClose ? daysUntil(c.nextClose) : null}
                daysToDue={c.nextDue ? daysUntil(c.nextDue) : null}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Transações recentes</h2>
          {cards.length > 1 && (
            <nav className="flex flex-wrap gap-1" aria-label="Filtrar por cartão">
              <FilterChip href="/" active={!selectedId} label="Todos" />
              {cards.map((c) => (
                <FilterChip
                  key={c.id}
                  href={`/?cartao=${c.id}`}
                  active={c.id === selectedId}
                  label={c.lastDigits ? `${c.name} •${c.lastDigits}` : c.name}
                />
              ))}
            </nav>
          )}
        </div>

        <div className="card divide-y divide-zinc-100 py-2">
          {txs.length === 0 && <div className="py-3 text-sm text-zinc-500">Nenhuma transação ainda.</div>}
          {txs.map((t) => {
            const isCredit = t.type === "CREDIT";
            const mine = me ? t.splits.find((s) => s.personId === me.id) : undefined;
            return (
              <div key={t.id} className={`flex items-center gap-3 py-3 ${t.ignored ? "opacity-50" : ""}`}>
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-sm font-semibold text-zinc-600">
                  {(t.merchantName ?? t.description).trim().charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="truncate font-medium">{t.merchantName ?? t.description}</span>
                    {t.totalInstallments && t.totalInstallments > 1 && (
                      <span className="shrink-0 text-xs text-zinc-500">{t.installmentNumber}/{t.totalInstallments}</span>
                    )}
                    {t.status === "PENDING" && <span className="shrink-0 rounded bg-zinc-100 px-1.5 text-xs text-zinc-600">pendente</span>}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-zinc-500">
                    <span className="tabular-nums">{shortDate(t.date)}</span>
                    {!selectedId && <span>· {t.account.name}</span>}
                    {!isCredit && <span>· {categoryOf(t)}</span>}
                    {t.splits.map((s) => (
                      <span key={s.id} className="inline-flex items-center gap-1">
                        <PersonDot color={s.person.color} /> {s.person.name}
                      </span>
                    ))}
                    {!isCredit && !t.splits.length && !t.ignored && (
                      <Link href={`/compras?month=${monthKey(t.competence)}&filtro=pendentes`} className="text-amber-700 underline">
                        a classificar
                      </Link>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <div className={`font-semibold tabular-nums ${isCredit ? "text-emerald-600" : ""}`}>
                    {isCredit ? "+" : "−"}{formatBRL(t.amountCents)}
                  </div>
                  {mine && t.splits.length > 1 && (
                    <div className="text-xs text-zinc-500 tabular-nums">meu: {formatBRL(mine.amountCents)}</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {txs.length > 0 && (
          <div className="text-center">
            <Link href="/compras" className="text-sm text-zinc-600 underline hover:text-zinc-900">Ver todas as compras</Link>
          </div>
        )}
      </section>
    </div>
  );
}

function FilterChip({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      scroll={false}
      className={`rounded-full border px-3 py-1 text-sm ${
        active ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white hover:border-zinc-400"
      }`}
    >
      {label}
    </Link>
  );
}
