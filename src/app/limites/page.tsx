import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatBRL, monthKey, parseMonth } from "@/lib/money";
import { getMonthSummary, ratio } from "@/lib/reports";
import { EmptyState, LimitLine, MonthPicker, PageTitle, PersonDot, StatusTag, statusOf } from "@/components/ui";
import { syncNowAction } from "../actions";

export const dynamic = "force-dynamic";

const DAY = 24 * 60 * 60 * 1000;
const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function Limites({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const month = parseMonth((await searchParams).month);
  const [summary, items] = await Promise.all([
    getMonthSummary(month),
    prisma.pluggyItem.findMany({ orderBy: { createdAt: "asc" } }),
  ]);

  const alerts = summary.perPerson.flatMap((p) =>
    [p.total, ...p.categoryLines].filter((l) => ratio(l) >= 0.8).map((l) => ({ person: p.person, line: l })),
  );

  return (
    <div className="space-y-8">
      <PageTitle aside={<MonthPicker month={month} basePath="/limites" />}>Limites</PageTitle>

      {summary.perPerson.length === 0 && (
        <EmptyState action={<Link href="/configuracoes" className="btn-primary">Ir para Ajustes</Link>}>
          Cadastre quem usa o cartão e defina um limite por mês para cada pessoa.
        </EmptyState>
      )}

      {alerts.length > 0 && (
        <ul className="space-y-2" aria-label="Alertas de limite">
          {alerts.map(({ person, line }, i) => (
            <li key={i} className="panel flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <span className="flex items-center gap-2">
                <PersonDot color={person.color} />
                <span>
                  <strong className="font-medium">{person.name}</strong>, {line.category ?? "limite do mês"}
                </span>
              </span>
              <StatusTag status={statusOf(ratio(line))}>
                {Math.round(ratio(line) * 100)}% de {formatBRL(line.limitCents ?? 0)}
              </StatusTag>
            </li>
          ))}
        </ul>
      )}

      {/* Quanto cada um deve no mês */}
      <section className="panel grid grid-cols-2 divide-line-soft sm:flex sm:divide-x">
        <Figure label="Total do cartão" value={formatBRL(summary.totalCents)} />
        {summary.perPerson.map((p) => (
          <Figure key={p.person.id} label={p.person.name} value={formatBRL(p.total.spentCents)} color={p.person.color} />
        ))}
        {summary.unassignedCount > 0 && (
          <Link href={`/compras?month=${monthKey(month)}&filtro=pendentes`} className="block flex-1 px-4 py-3.5 hover:bg-accent-soft/40">
            <div className="text-xs text-ink-2">Sem dono ({summary.unassignedCount})</div>
            <div className="num font-display text-xl font-semibold text-accent">{formatBRL(summary.unassignedCents)}</div>
          </Link>
        )}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {summary.perPerson.map((p) => (
          <section key={p.person.id} className="panel space-y-5 p-5" aria-label={`Limites de ${p.person.name}`}>
            <h2 className="flex items-center gap-2 font-semibold">
              <PersonDot color={p.person.color} /> {p.person.name}
            </h2>
            <LimitLine label="Limite do mês" spentCents={p.total.spentCents} limitCents={p.total.limitCents} size="lg" />
            {p.categoryLines.length > 0 && (
              <div className="space-y-4 border-t border-line-soft pt-4">
                {p.categoryLines.map((l) => (
                  <LimitLine key={l.id} label={l.category!} spentCents={l.spentCents} limitCents={l.limitCents} />
                ))}
              </div>
            )}
            {p.topCategories.length > 0 && (
              <div className="border-t border-line-soft pt-4 text-sm">
                <h3 className="mb-2 text-ink-2">Onde mais gastou</h3>
                <ul className="space-y-1">
                  {p.topCategories.map(([cat, cents]) => (
                    <li key={cat} className="flex justify-between gap-3">
                      <span>{cat}</span>
                      <span className="num">{formatBRL(cents)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        ))}
      </div>

      <SyncStatus items={items} />
    </div>
  );
}

function Figure({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex-1 px-4 py-3.5">
      <div className="flex items-center gap-1.5 text-xs text-ink-2">
        {color && <PersonDot color={color} />}
        {label}
      </div>
      <div className="num font-display text-xl font-semibold">{value}</div>
    </div>
  );
}

function SyncStatus({ items }: { items: Awaited<ReturnType<typeof prisma.pluggyItem.findMany>> }) {
  return (
    <section className="flex flex-wrap items-start justify-between gap-3 border-t border-line pt-5 text-xs text-ink-2">
      <div className="space-y-1.5">
        {items.length === 0 && <p>Nenhuma conexão com o banco ainda.</p>}
        {items.map((it) => {
          const expiresSoon = it.consentExpiresAt && it.consentExpiresAt.getTime() - Date.now() < 30 * DAY;
          const problem = it.lastSyncError || it.status === "LOGIN_ERROR" || it.status === "OUTDATED";
          return (
            <div key={it.id}>
              <p>
                <span className="font-medium text-ink">{it.connectorName ?? "Conexão"}</span>{" "}
                {it.lastSyncAt ? `atualizado em ${dateTime.format(it.lastSyncAt)}` : "ainda não sincronizado"}
              </p>
              {problem && (
                <p className="text-over">
                  A última sincronização falhou{it.errorCode ? ` (${it.errorCode})` : ""}. Tente de novo; se continuar, reconecte no MeuPluggy.
                </p>
              )}
              {expiresSoon && (
                <p className="text-warn">
                  A autorização do banco vence em {dateTime.format(it.consentExpiresAt!)}. Renove no Pluggy Dashboard.
                </p>
              )}
            </div>
          );
        })}
        <p className="text-ink-3">O banco envia novidades uma vez por dia.</p>
      </div>
      <form action={syncNowAction}>
        <button className="btn">Sincronizar agora</button>
      </form>
    </section>
  );
}
