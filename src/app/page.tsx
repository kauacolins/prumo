import Link from "next/link";
import { formatBRL, monthKey, monthLabel, monthStart, shortDate } from "@/lib/money";
import { categoryOf, getMonthSummary } from "@/lib/reports";
import { daysUntil, getHomeCards, getRecentTransactions } from "@/lib/home";
import { CreditCard } from "@/components/credit-card";
import { LogoIcon } from "@/components/logo";
import { BulkAssignBar, SelectAll, SelectBox } from "@/components/bulk-assign";
import { prisma } from "@/lib/prisma";
import { EmptyState, PersonTag, SectionTitle, statusOf } from "@/components/ui";
import { syncNowAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ cartao?: string }> }) {
  const { cards, me } = await getHomeCards();
  const requested = (await searchParams).cartao;
  const selectedId = cards.some((c) => c.id === requested) ? requested! : null;

  // A fatura "da vez" é a do cartão que fecha/vence primeiro.
  const competence = cards[0]?.competence ?? monthStart(new Date());
  const [txs, summary, people] = await Promise.all([
    getRecentTransactions(selectedId),
    getMonthSummary(competence),
    prisma.person.findMany({ orderBy: [{ isMe: "desc" }, { createdAt: "asc" }] }),
  ]);
  const canSelect = people.length > 0 && txs.some((t) => t.type === "DEBIT");
  const mine = me ? summary.perPerson.find((p) => p.person.id === me.id) : undefined;

  const myTotal = cards.reduce((s, c) => s + c.myCents, 0);
  const billsTotal = cards.reduce((s, c) => s + c.billTotalCents, 0);
  const month = monthLabel(competence).replace(/ de \d{4}$/, "");
  const pendingHref = `/compras?month=${monthKey(competence)}&filtro=pendentes`;
  const cardHref = (id: string) => (id !== selectedId ? `/?cartao=${id}` : "/");

  return (
    <div className="space-y-7">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <LogoIcon className="size-9 rounded-xl" />
          <h1 className="text-2xl font-bold tracking-tight">Início</h1>
        </div>
        <div className="flex items-center gap-2">
          <form action={syncNowAction}>
            <button className="flex size-10 items-center justify-center rounded-full border border-line bg-surface text-ink-2 hover:text-ink" aria-label="Sincronizar agora" title="Sincronizar agora">
              <Icon d="M20 11a8 8 0 0 0-14.9-3.9M4 5v4h4M4 13a8 8 0 0 0 14.9 3.9M20 19v-4h-4" />
            </button>
          </form>
          <Link
            href="/configuracoes"
            aria-label="Ajustes"
            className="flex size-10 items-center justify-center rounded-full border border-line bg-surface text-sm font-bold"
            style={me ? { color: me.color } : undefined}
          >
            {me ? me.name.charAt(0).toUpperCase() : <Icon d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0" />}
          </Link>
        </div>
      </header>

      {cards.length === 0 ? (
        <EmptyState action={<Link href="/configuracoes" className="btn-primary">Conectar cartão</Link>}>
          Conecte o seu cartão pelo MeuPluggy para começar a acompanhar a fatura.
        </EmptyState>
      ) : (
        <>
          <section aria-labelledby="total-title">
            <p id="total-title" className="text-sm font-medium text-ink-2">
              {me ? `Sua parte nas faturas de ${month}` : `Faturas de ${month}`}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="num text-[2.6rem] font-extrabold leading-none tracking-tight">
                {formatBRL(me ? myTotal : billsTotal)}
              </span>
              {me && <span className="pill num bg-accent-soft text-accent-strong">Total {formatBRL(billsTotal)}</span>}
            </div>
            {!me && (
              <p className="mt-2 text-sm text-ink-2">
                <Link href="/configuracoes" className="font-medium text-accent link">Marque quem é você</Link> para ver só a sua parte.
              </p>
            )}
          </section>

          <section aria-label="Cartões" className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 pb-6 pt-1 -mb-3 [scrollbar-width:none]">
            {cards.map((c) => (
              <CreditCard
                key={c.id}
                card={c}
                selected={c.id === selectedId}
                href={cardHref(c.id)}
                daysToClose={c.nextClose ? daysUntil(c.nextClose) : null}
                daysToDue={c.nextDue ? daysUntil(c.nextDue) : null}
                showMine={!!me}
              />
            ))}
          </section>

          <nav aria-label="Ações rápidas" className="grid grid-cols-4 gap-2">
            <QuickAction label="Sincronizar" form={syncNowAction} d="M20 11a8 8 0 0 0-14.9-3.9M4 5v4h4M4 13a8 8 0 0 0 14.9 3.9M20 19v-4h-4" />
            <QuickAction label="Classificar" href={pendingHref} badge={summary.unassignedCount} d="M4 7h10M4 12h7M4 17h5M15 15l2.5 2.5L22 13" />
            <QuickAction label="Compras" href="/compras" d="M3 6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5zM3 10h18M7 15h4" />
            <QuickAction label="Limites" href="/limites" d="M12 21a9 9 0 1 1 9-9M12 12l4-4" />
          </nav>

          {me && <LimitBanner month={month} spentCents={mine?.total.spentCents ?? 0} limitCents={mine?.total.limitCents ?? null} />}
        </>
      )}

      <section>
        <SectionTitle aside={<Link href="/compras" className="text-sm font-semibold text-accent">Ver todas</Link>}>
          Últimas compras
        </SectionTitle>

        {cards.length > 1 && (
          <nav className="-mx-5 mb-3 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]" aria-label="Filtrar por cartão">
            <FilterChip href="/" active={!selectedId} label="Todos" />
            {cards.map((c) => (
              <FilterChip key={c.id} href={`/?cartao=${c.id}`} active={c.id === selectedId} label={c.lastDigits ? `${c.name} ${c.lastDigits}` : c.name} color={c.color} />
            ))}
          </nav>
        )}

        {txs.length === 0 ? (
          <EmptyState>As compras aparecem aqui depois da primeira sincronização.</EmptyState>
        ) : (
          <div className="panel">
          {canSelect && (
            <div className="border-b border-line-soft px-4 py-3">
              <SelectAll />
            </div>
          )}
          <ul className="divide-y divide-line-soft">
            {txs.map((t) => {
              const isCredit = t.type === "CREDIT";
              const myPart = me ? t.splits.find((s) => s.personId === me.id) : undefined;
              const name = t.merchantName ?? t.description;
              const unassigned = !isCredit && !t.splits.length && !t.ignored;
              return (
                <li
                  key={t.id}
                  className={`flex items-center gap-3 px-4 py-3.5 last:rounded-b-3xl has-[.bulk-box:checked]:bg-accent-soft/60 ${t.ignored ? "opacity-50" : ""}`}
                >
                  {canSelect && (isCredit ? <span aria-hidden className="w-[18px] shrink-0" /> : <SelectBox txId={t.id} label={name} />)}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="truncate font-semibold">{name}</span>
                      {t.totalInstallments && t.totalInstallments > 1 && (
                        <span className="num shrink-0 text-xs text-ink-3">
                          {t.installmentNumber}/{t.totalInstallments}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-2">
                      <span className="num">{shortDate(t.date)}</span>
                      {!isCredit && <span>{categoryOf(t)}</span>}
                      {!selectedId && cards.length > 1 && <span className="text-ink-3">{t.account.name}</span>}
                      {t.status === "PENDING" && <span className="text-ink-3">Pendente</span>}
                      {t.splits.map((s) => (
                        <PersonTag key={s.id} name={s.person.name} color={s.person.color} />
                      ))}
                      {unassigned && (
                        <Link href={`/compras?month=${monthKey(t.competence)}&filtro=pendentes`} className="font-semibold text-accent">
                          Dizer de quem é
                        </Link>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`num font-semibold ${isCredit ? "text-ok" : ""}`}>
                      {isCredit ? "+" : "−"}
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
          </div>
        )}
      </section>

      {people.length > 0 && <BulkAssignBar people={people} />}
    </div>
  );
}

function Icon({ d, className = "size-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

function QuickAction({
  label,
  d,
  href,
  form,
  badge,
}: {
  label: string;
  d: string;
  href?: string;
  form?: () => Promise<void>;
  badge?: number;
}) {
  const circle = (
    <span className="action-circle relative">
      <Icon d={d} className="size-6" />
      {!!badge && (
        <span className="num absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-over px-1 text-[11px] font-bold text-white ring-2 ring-paper">
          {badge}
        </span>
      )}
    </span>
  );
  const body = (
    <>
      {circle}
      <span className="text-xs font-medium text-ink">{label}</span>
    </>
  );
  const cls = "flex flex-col items-center gap-2";
  if (form) {
    return (
      <form action={form} className="contents">
        <button className={cls}>{body}</button>
      </form>
    );
  }
  return (
    <Link href={href!} className={cls}>
      {body}
    </Link>
  );
}

/** Faixa de destaque (verde da marca) com o seu limite do mês. Sem limite, convida a definir um. */
function LimitBanner({ month, spentCents, limitCents }: { month: string; spentCents: number; limitCents: number | null }) {
  if (!limitCents) {
    return (
      <Link href="/configuracoes" className="relative flex items-center justify-between gap-4 overflow-hidden rounded-3xl bg-accent p-5 text-white">
        <div className="relative">
          <div className="font-semibold">Defina um limite para {month}</div>
          <div className="mt-0.5 text-sm text-white/80">O Prumo avisa quando você chegar perto.</div>
          <span className="mt-3 inline-block rounded-full bg-white px-3 py-1 text-xs font-bold text-accent-strong">Definir limite</span>
        </div>
        <Coin />
      </Link>
    );
  }
  const ratio = spentCents / limitCents;
  const status = statusOf(ratio);
  const left = limitCents - spentCents;
  const bar = status === "over" ? "bg-[#ffb4a8]" : status === "warn" ? "bg-[#ffd27a]" : "bg-white";
  return (
    <Link href="/limites" className="relative block overflow-hidden rounded-3xl bg-accent p-5 text-white">
      <div className="relative flex items-start justify-between gap-4">
        <div>
          <div className="text-sm text-white/80">Seu limite de {month}</div>
          <div className="num mt-0.5 text-xl font-bold">
            {left >= 0 ? `Sobram ${formatBRL(left)}` : `Passou ${formatBRL(-left)}`}
          </div>
        </div>
        <span className="num rounded-full bg-white px-3 py-1 text-xs font-bold text-accent-strong">{Math.round(ratio * 100)}%</span>
      </div>
      <div className="relative mt-4 h-2 overflow-hidden rounded-full bg-white/25">
        <div className={`h-full rounded-full ${bar}`} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
      </div>
      <div className="num relative mt-2 text-xs text-white/80">
        {formatBRL(spentCents)} de {formatBRL(limitCents)}
      </div>
    </Link>
  );
}

function Coin() {
  return (
    <span className="relative flex size-16 shrink-0 items-center justify-center rounded-full bg-white/20 text-2xl font-bold" aria-hidden>
      R$
    </span>
  );
}

function FilterChip({ href, active, label, color }: { href: string; active: boolean; label: string; color?: string | null }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
        active ? "bg-ink text-white" : "bg-surface text-ink-2 hover:text-ink"
      }`}
    >
      {color !== undefined && <span className="size-2.5 rounded-full" style={{ backgroundColor: color ?? "#141417" }} />}
      {label}
    </Link>
  );
}
