import Link from "next/link";
import { formatBRL, monthKey, monthLabel, monthStart, shortDate } from "@/lib/money";
import { categoryOf, getMonthSummary } from "@/lib/reports";
import { daysUntil, getHomeCards, getRecentTransactions } from "@/lib/home";
import { CreditCard } from "@/components/credit-card";
import { EmptyState, PersonTag, PlumbMeter, SectionTitle, StatusTag, statusOf } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ cartao?: string }> }) {
  const { cards, me } = await getHomeCards();
  const requested = (await searchParams).cartao;
  const selectedId = cards.some((c) => c.id === requested) ? requested! : null;

  // A fatura "da vez" é a do cartão que fecha/vence primeiro.
  const competence = cards[0]?.competence ?? monthStart(new Date());
  const [txs, summary] = await Promise.all([getRecentTransactions(selectedId), getMonthSummary(competence)]);
  const mine = me ? summary.perPerson.find((p) => p.person.id === me.id) : undefined;

  const cardHref = (id: string) => (id !== selectedId ? `/?cartao=${id}` : "/");

  return (
    <div className="space-y-10">
      <Hero
        meName={me?.name ?? null}
        competence={competence}
        spentCents={mine?.total.spentCents ?? 0}
        limitCents={mine?.total.limitCents ?? null}
        hasCards={cards.length > 0}
        unassignedCount={summary.unassignedCount}
      />

      {cards.length > 0 && (
        <section aria-label="Cartões">
          <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
            {cards.map((c, i) => (
              <CreditCard
                key={c.id}
                card={c}
                index={i}
                selected={c.id === selectedId}
                href={cardHref(c.id)}
                daysToClose={c.nextClose ? daysUntil(c.nextClose) : null}
                daysToDue={c.nextDue ? daysUntil(c.nextDue) : null}
                showMine={!!me}
              />
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionTitle
          aside={
            cards.length > 1 && (
              <nav className="flex flex-wrap gap-1" aria-label="Filtrar por cartão">
                <FilterChip href="/" active={!selectedId} label="Todos" />
                {cards.map((c) => (
                  <FilterChip key={c.id} href={`/?cartao=${c.id}`} active={c.id === selectedId} label={c.lastDigits ? `${c.name} ${c.lastDigits}` : c.name} />
                ))}
              </nav>
            )
          }
        >
          Últimas compras
        </SectionTitle>

        {txs.length === 0 ? (
          <EmptyState>As compras aparecem aqui depois da primeira sincronização.</EmptyState>
        ) : (
          <ul className="panel divide-y divide-line-soft px-4">
            {txs.map((t) => {
              const isCredit = t.type === "CREDIT";
              const myPart = me ? t.splits.find((s) => s.personId === me.id) : undefined;
              const name = t.merchantName ?? t.description;
              const unassigned = !isCredit && !t.splits.length && !t.ignored;
              return (
                <li key={t.id} className={`flex items-start gap-3 py-3.5 ${t.ignored ? "opacity-50" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="truncate font-medium">{name}</span>
                      {t.totalInstallments && t.totalInstallments > 1 && (
                        <span className="num shrink-0 text-xs text-ink-2">
                          {t.installmentNumber} de {t.totalInstallments}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
                      <span className="num">{shortDate(t.date)}</span>
                      {!isCredit && <span>{categoryOf(t)}</span>}
                      {!selectedId && cards.length > 1 && <span className="text-ink-3">{t.account.name}</span>}
                      {t.status === "PENDING" && <span className="text-ink-3">Pendente</span>}
                      {t.splits.map((s) => (
                        <PersonTag key={s.id} name={s.person.name} color={s.person.color} />
                      ))}
                      {unassigned && (
                        <Link href={`/compras?month=${monthKey(t.competence)}&filtro=pendentes`} className="font-medium text-brass link">
                          Dizer de quem é
                        </Link>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`num font-medium ${isCredit ? "text-ok" : ""}`}>
                      {isCredit ? "+" : ""}
                      {formatBRL(t.amountCents)}
                    </div>
                    {myPart && t.splits.length > 1 && (
                      <div className="num text-xs text-ink-2">sua parte {formatBRL(myPart.amountCents)}</div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {txs.length > 0 && (
          <div className="mt-3 text-center">
            <Link href="/compras" className="text-sm text-ink-2 link">Ver todas as compras</Link>
          </div>
        )}
      </section>
    </div>
  );
}

function Hero({
  meName,
  competence,
  spentCents,
  limitCents,
  hasCards,
  unassignedCount,
}: {
  meName: string | null;
  competence: Date;
  spentCents: number;
  limitCents: number | null;
  hasCards: boolean;
  unassignedCount: number;
}) {
  const month = monthLabel(competence).replace(/ de \d{4}$/, "");

  if (!hasCards) {
    return (
      <EmptyState action={<Link href="/configuracoes" className="btn-primary">Conectar cartão</Link>}>
        Conecte o seu cartão pelo MeuPluggy para começar a acompanhar a fatura.
      </EmptyState>
    );
  }
  if (!meName) {
    return (
      <EmptyState action={<Link href="/configuracoes" className="btn-primary">Ir para Ajustes</Link>}>
        Cadastre quem usa o cartão e marque qual pessoa é você. Assim o Prumo separa a sua parte da fatura.
      </EmptyState>
    );
  }

  const left = limitCents != null ? limitCents - spentCents : null;
  const status = limitCents ? statusOf(spentCents / limitCents) : null;

  return (
    <section aria-labelledby="hero-title" className="space-y-4">
      <p id="hero-title" className="text-sm text-ink-2">
        {meName}, na fatura de {month}
      </p>

      {limitCents && left != null ? (
        <>
          <div>
            <div className={`num font-display text-5xl font-semibold tracking-tight sm:text-6xl ${left < 0 ? "text-over" : ""}`}>
              {formatBRL(Math.abs(left))}
            </div>
            <p className="mt-1 text-ink-2">
              {left >= 0 ? "ainda cabem no seu limite" : "acima do seu limite"}
            </p>
          </div>
          <div className="panel px-4 pb-3 pt-4">
            <PlumbMeter spentCents={spentCents} limitCents={limitCents} label={`Seu limite de ${month}`} />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="num">
                {formatBRL(spentCents)} <span className="text-ink-3">gastos de {formatBRL(limitCents)}</span>
              </span>
              {status && <StatusTag status={status} />}
            </div>
          </div>
        </>
      ) : (
        <div>
          <div className="num font-display text-5xl font-semibold tracking-tight sm:text-6xl">{formatBRL(spentCents)}</div>
          <p className="mt-1 text-ink-2">
            é a sua parte até agora.{" "}
            <Link href="/configuracoes" className="font-medium text-ink link">Definir um limite</Link>
          </p>
        </div>
      )}

      {unassignedCount > 0 && (
        <Link
          href={`/compras?month=${monthKey(competence)}&filtro=pendentes`}
          className="flex items-center justify-between gap-3 rounded-xl border border-brass/40 bg-brass-soft/60 px-4 py-3 text-sm hover:border-brass"
        >
          <span>
            {unassignedCount === 1 ? "1 compra ainda não tem dono" : `${unassignedCount} compras ainda não têm dono`}
          </span>
          <span className="font-medium">Classificar</span>
        </Link>
      )}
    </section>
  );
}

function FilterChip({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={`rounded-full border px-3 py-1 text-sm transition-colors ${
        active ? "border-ink bg-ink text-surface" : "border-line bg-surface text-ink-2 hover:border-ink-3 hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );
}
