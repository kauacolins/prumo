import Link from "next/link";
import { Bell, BellRing, CreditCard as CardIcon, Gauge, ListChecks, Receipt, RefreshCw, type LucideIcon } from "lucide-react";
import { formatBRL, monthKey, monthLabel, monthStart } from "@/lib/money";
import { categoryOf, getMonthSummary, ratio } from "@/lib/reports";
import { daysUntil, getHomeCards, getRecentTransactions } from "@/lib/home";
import { CreditCard } from "@/components/credit-card";
import { BulkAssignBar, SelectAll, SelectBox } from "@/components/bulk-assign";
import { Dismissible, HideValuesToggle } from "@/components/home-client";
import { TxAmount, TxTile } from "@/components/tx";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { EmptyState, Money, ProgressBar, SectionTitle, StatusTag, statusOf } from "@/components/ui";
import { syncNowAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ cartao?: string }> }) {
  const [{ cards, me }, session] = await Promise.all([getHomeCards(), auth()]);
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
  const hasAlerts = summary.perPerson.some((p) => [p.total, ...p.categoryLines].some((l) => ratio(l) >= 0.8));

  const myTotal = cards.reduce((s, c) => s + c.myCents, 0);
  const billsTotal = cards.reduce((s, c) => s + c.billTotalCents, 0);
  const month = monthLabel(competence).replace(/ de \d{4}$/, "");
  const mk = monthKey(competence);
  const pendingHref = `/compras?month=${mk}&filtro=pendentes`;
  const cardHref = (id: string) => (id !== selectedId ? `/?cartao=${id}` : "/");
  const firstName = (me?.name ?? session?.user?.name ?? "").trim().split(/\s+/)[0];

  return (
    <div className="space-y-8">
      {/* Header: saudação + botão circular */}
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-[23px] font-semibold tracking-tight">{firstName ? `Oi, ${firstName}` : "Oi!"}</h1>
          <p className="mt-0.5 text-[13px] text-ink-2 first-letter:uppercase">{monthLabel(competence)}</p>
        </div>
        <Link
          href="/limites"
          className={`icon-btn ${hasAlerts ? "text-over" : ""}`}
          aria-label={hasAlerts ? "Avisos de limite: alguém está perto ou passou do limite" : "Avisos de limite"}
        >
          {hasAlerts ? <BellRing className="size-5" strokeWidth={1.6} aria-hidden /> : <Bell className="size-5" strokeWidth={1.6} aria-hidden />}
        </Link>
      </header>

      {cards.length === 0 ? (
        <EmptyState
          icon={CardIcon}
          action={<Link href="/configuracoes?aba=bancos" className="btn-primary w-full">Conectar cartão</Link>}
        >
          Conecte o seu cartão pelo MeuPluggy para começar a acompanhar a fatura.
        </EmptyState>
      ) : (
        <>
          {/* Total do mês */}
          <section aria-labelledby="total-title">
            <div className="flex items-center gap-1">
              <p id="total-title" className="text-[13px] text-ink-2">
                {me ? `Sua parte nas faturas de ${month}` : `Faturas de ${month}`}
              </p>
              <HideValuesToggle className="-my-2 size-8" />
            </div>
            <div className="mt-1 text-[34px] font-semibold leading-none tracking-tight">
              <Money cents={me ? myTotal : billsTotal} sensitive />
            </div>
            {me && (
              <p className="mt-2 text-[13px] text-ink-2">
                de <Money cents={billsTotal} sensitive centsClassName="" /> no total dos cartões
              </p>
            )}
          </section>

          {/* Carrossel de cartões: o próximo aparece cortado na borda */}
          <section
            aria-label="Cartões"
            className="no-scrollbar -mx-5 -mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 pb-4 pt-3"
          >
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
            <span aria-hidden className="w-2 shrink-0" />
          </section>

          {/* Ações rápidas */}
          <nav aria-label="Ações rápidas" className="grid grid-cols-4 gap-2">
            <QuickAction label="Sincronizar" icon={RefreshCw} form={syncNowAction} />
            <QuickAction
              label="Classificar"
              icon={ListChecks}
              href={pendingHref}
              note={summary.unassignedCount > 0 ? `${summary.unassignedCount} sem dono` : undefined}
            />
            <QuickAction label="Compras" icon={Receipt} href={`/compras?month=${mk}`} />
            <QuickAction label="Limites" icon={Gauge} href={`/limites?month=${mk}`} />
          </nav>

          <HomeBanner
            month={month}
            mk={mk}
            hasPeople={people.length > 0}
            hasMe={!!me}
            hasLimit={!!mine?.total.limitCents}
          />

          {me && mine?.total.limitCents ? (
            <LimitCard month={month} spentCents={mine.total.spentCents} limitCents={mine.total.limitCents} />
          ) : null}
        </>
      )}

      {/* Últimas compras */}
      <section>
        <SectionTitle
          menu={[
            { label: "Ver todas as compras", href: `/compras?month=${mk}` },
            { label: "Compras sem dono", href: pendingHref },
            { label: "Regras automáticas", href: "/configuracoes?aba=regras" },
          ]}
        >
          Últimas compras
        </SectionTitle>

        {cards.length > 1 && (
          <nav className="tabs mb-3" aria-label="Filtrar por cartão">
            <Link href="/" scroll={false} aria-current={!selectedId ? "true" : undefined} className="tab">
              Todos
            </Link>
            {cards.map((c) => (
              <Link
                key={c.id}
                href={`/?cartao=${c.id}`}
                scroll={false}
                aria-current={c.id === selectedId ? "true" : undefined}
                className="tab"
              >
                <span className="size-2 rounded-sm" style={{ backgroundColor: c.color ?? "#043d20" }} aria-hidden />
                {c.lastDigits ? `${c.name} ${c.lastDigits}` : c.name}
              </Link>
            ))}
          </nav>
        )}

        {txs.length === 0 ? (
          <EmptyState icon={Receipt}>As compras aparecem aqui depois da primeira sincronização.</EmptyState>
        ) : (
          <div className="panel overflow-hidden">
            {canSelect && (
              <div className="px-4 pb-1 pt-4">
                <SelectAll />
              </div>
            )}
            <ul>
              {txs.map((t) => {
                const isCredit = t.type === "CREDIT";
                const myPart = me ? t.splits.find((s) => s.personId === me.id) : undefined;
                const name = t.merchantName ?? t.description;
                const category = isCredit ? "Pagamento ou estorno" : categoryOf(t);
                const unassigned = !isCredit && !t.splits.length && !t.ignored;
                const owners = t.splits.map((s) => s.person.name).join(" e ");
                return (
                  <li
                    key={t.id}
                    className={`flex items-center gap-3 px-4 py-3 has-[.bulk-box:checked]:bg-accent-soft/70 ${t.ignored ? "opacity-50" : ""}`}
                  >
                    {canSelect && (isCredit ? <span aria-hidden className="w-[18px] shrink-0" /> : <SelectBox txId={t.id} label={name} />)}
                    <TxTile category={category} isCredit={isCredit} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="truncate text-[15px] font-medium">{name}</span>
                        {t.totalInstallments && t.totalInstallments > 1 && (
                          <span className="num shrink-0 text-xs text-ink-3">
                            {t.installmentNumber}/{t.totalInstallments}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-[13px] text-ink-2">
                        {[
                          category,
                          owners || null,
                          !selectedId && cards.length > 1 ? t.account.name : null,
                          t.status === "PENDING" ? "pendente" : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                      {unassigned && (
                        <Link href={pendingHref} className="mt-0.5 inline-block text-[13px] font-medium text-brand">
                          Dizer de quem é
                        </Link>
                      )}
                    </div>
                    <TxAmount
                      cents={t.amountCents}
                      isCredit={isCredit}
                      date={t.date}
                      extra={
                        myPart && t.splits.length > 1 ? (
                          <div className="num text-[11px] text-ink-2">sua parte {formatBRL(myPart.amountCents)}</div>
                        ) : null
                      }
                    />
                  </li>
                );
              })}
            </ul>
            <Link href={`/compras?month=${mk}`} className="block border-t border-line-soft py-3.5 text-center text-sm font-medium text-brand">
              Ver todas as compras
            </Link>
          </div>
        )}
      </section>

      {people.length > 0 && <BulkAssignBar people={people} />}
    </div>
  );
}

function QuickAction({
  label,
  icon: Icon,
  href,
  form,
  note,
}: {
  label: string;
  icon: LucideIcon;
  href?: string;
  form?: () => Promise<void>;
  /** Linha pequena embaixo do rótulo (ex.: "4 sem dono"), em texto, sem badge. */
  note?: string;
}) {
  const body = (
    <>
      <span className="flex size-12 items-center justify-center rounded-xl bg-muted text-ink transition-colors group-hover:bg-line">
        <Icon className="size-5" strokeWidth={1.6} aria-hidden />
      </span>
      <span className="text-center text-xs leading-tight text-ink-2">
        {label}
        {note && <span className="block text-[11px] font-medium text-brand">{note}</span>}
      </span>
    </>
  );
  const cls = "group flex flex-col items-center gap-2";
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

/** Banner branco com 2 linhas, botão pílula escuro, ilustração e "X". Mostra só o passo mais útil agora. */
function HomeBanner({
  month,
  mk,
  hasPeople,
  hasMe,
  hasLimit,
}: {
  month: string;
  mk: string;
  hasPeople: boolean;
  hasMe: boolean;
  hasLimit: boolean;
}) {
  const banner = !hasPeople
    ? { id: "pessoas", title: "Quem usa o cartão?", text: "Cadastre as pessoas para dividir as compras.", cta: "Cadastrar", href: "/configuracoes?aba=pessoas" }
    : !hasMe
      ? { id: "eu", title: "Qual dessas pessoas é você?", text: "Marque para ver só a sua parte aqui.", cta: "Marcar", href: "/configuracoes?aba=pessoas" }
      : !hasLimit
        ? { id: `limite-${mk}`, title: `Defina um limite para ${month}`, text: "O Prumo avisa quando você chegar perto.", cta: "Definir limite", href: "/configuracoes?aba=limites" }
        : null;
  if (!banner) return null;
  return (
    <Dismissible id={banner.id}>
      <div className="panel flex items-center gap-4 overflow-hidden p-5 pr-4">
        <div className="min-w-0 flex-1">
          <p className="pr-6 text-[15px] font-medium leading-snug">{banner.title}</p>
          <p className="mt-1 text-[13px] leading-snug text-ink-2">{banner.text}</p>
          <Link href={banner.href} className="btn-sm mt-4">
            {banner.cta}
          </Link>
        </div>
        <BannerArt />
      </div>
    </Dismissible>
  );
}

function BannerArt() {
  return (
    <svg viewBox="0 0 96 96" className="mt-4 size-20 shrink-0" aria-hidden>
      <circle cx="52" cy="50" r="40" fill="var(--color-accent-soft)" />
      <rect x="18" y="34" width="56" height="36" rx="8" fill="var(--color-brand)" />
      <rect x="18" y="42" width="56" height="7" fill="var(--color-brand-2)" />
      <rect x="25" y="57" width="16" height="4" rx="2" fill="#ffffff" opacity="0.7" />
      <circle cx="72" cy="66" r="14" fill="#ffffff" />
      <circle cx="72" cy="66" r="10.5" fill="none" stroke="var(--color-brand)" strokeWidth="2.5" />
      <path d="M67.5 66.5l3 3 6-6.5" fill="none" stroke="var(--color-brand)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Seu limite do mês: card branco com régua de status. */
function LimitCard({ month, spentCents, limitCents }: { month: string; spentCents: number; limitCents: number }) {
  const r = spentCents / limitCents;
  const status = statusOf(r);
  const left = limitCents - spentCents;
  return (
    <Link href="/limites" className="panel block p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] text-ink-2">Seu limite de {month}</p>
          <p className="mt-1 text-xl font-semibold tracking-tight">
            {left >= 0 ? "Sobram " : "Passou "}
            <Money cents={Math.abs(left)} sensitive />
          </p>
        </div>
        <StatusTag status={status} />
      </div>
      <ProgressBar spentCents={spentCents} limitCents={limitCents} label={`Seu limite de ${month}`} />
      <div className="flex justify-between text-xs text-ink-3">
        <span>
          <Money cents={spentCents} sensitive centsClassName="" /> de <Money cents={limitCents} sensitive centsClassName="" />
        </span>
        <span className="num">{Math.round(r * 100)}%</span>
      </div>
    </Link>
  );
}
