import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatBRL, monthKey, parseMonth } from "@/lib/money";
import { getMonthSummary, ratio } from "@/lib/reports";
import { BudgetBar, MonthPicker, PersonDot } from "@/components/ui";
import { syncNowAction } from "../actions";

export const dynamic = "force-dynamic";

const DAY = 24 * 60 * 60 * 1000;
const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const month = parseMonth((await searchParams).month);
  const [summary, items] = await Promise.all([
    getMonthSummary(month),
    prisma.pluggyItem.findMany({ orderBy: { createdAt: "asc" } }),
  ]);

  const alerts = summary.perPerson.flatMap((p) =>
    [p.total, ...p.categoryLines]
      .filter((l) => ratio(l) >= 0.8)
      .map((l) => ({ person: p.person, line: l })),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <MonthPicker month={month} basePath="/limites" />
        <form action={syncNowAction}>
          <button className="btn">Sincronizar agora</button>
        </form>
      </div>

      <ItemsStatus items={items} />

      {summary.perPerson.length === 0 && (
        <div className="card text-sm">
          Comece em <Link className="underline" href="/configuracoes">Configurações</Link>: cadastre você e quem divide
          o cartão, defina os limites e adicione o itemId do MeuPluggy.
        </div>
      )}

      {alerts.length > 0 && (
        <div className="card border-amber-300 bg-amber-50 space-y-1 text-sm">
          {alerts.map(({ person, line }, i) => (
            <div key={i}>
              {ratio(line) > 1 ? "🔴" : "🟠"} <strong>{person.name}</strong> — {line.category ?? "limite total"}:{" "}
              {Math.round(ratio(line) * 100)}% ({formatBRL(line.spentCents)} de {formatBRL(line.limitCents ?? 0)})
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Total do cartão no mês" value={formatBRL(summary.totalCents)} />
        {summary.perPerson.map((p) => (
          <Stat key={p.person.id} label={`Fatura de ${p.person.name}`} value={formatBRL(p.total.spentCents)} color={p.person.color} />
        ))}
        {summary.unassignedCount > 0 && (
          <Link href={`/compras?month=${monthKey(month)}&filtro=pendentes`} className="card hover:border-zinc-400">
            <div className="text-sm text-zinc-500">A classificar</div>
            <div className="text-2xl font-semibold tabular-nums">{formatBRL(summary.unassignedCents)}</div>
            <div className="text-xs text-zinc-500">{summary.unassignedCount} compras · clique para classificar</div>
          </Link>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {summary.perPerson.map((p) => (
          <section key={p.person.id} className="card space-y-4">
            <h2 className="flex items-center gap-2 font-semibold">
              <PersonDot color={p.person.color} /> {p.person.name}
            </h2>
            <BudgetBar label="Total do mês" spentCents={p.total.spentCents} limitCents={p.total.limitCents} />
            {p.categoryLines.map((l) => (
              <BudgetBar key={l.id} label={l.category!} spentCents={l.spentCents} limitCents={l.limitCents} />
            ))}
            {p.topCategories.length > 0 && (
              <div className="border-t border-zinc-100 pt-3 text-sm">
                <div className="mb-1 text-zinc-500">Onde mais gastou</div>
                {p.topCategories.map(([cat, cents]) => (
                  <div key={cat} className="flex justify-between">
                    <span>{cat}</span>
                    <span className="tabular-nums">{formatBRL(cents)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="card">
      <div className="flex items-center gap-2 text-sm text-zinc-500">
        {color && <PersonDot color={color} />} {label}
      </div>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function ItemsStatus({ items }: { items: Awaited<ReturnType<typeof prisma.pluggyItem.findMany>> }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-3 text-xs text-zinc-600">
      {items.map((it) => {
        const expiresSoon = it.consentExpiresAt && it.consentExpiresAt.getTime() - Date.now() < 30 * DAY;
        const problem = it.lastSyncError || it.status === "LOGIN_ERROR" || it.status === "OUTDATED";
        return (
          <div key={it.id} className={`rounded-md border px-2.5 py-1.5 ${problem ? "border-red-300 bg-red-50" : "border-zinc-200 bg-white"}`}>
            <strong>{it.connectorName ?? "Conexão"}</strong> · {it.status ?? "?"}
            {it.lastSyncAt && <> · sincronizado {dateTime.format(it.lastSyncAt)}</>}
            {it.errorCode && <> · erro {it.errorCode}</>}
            {expiresSoon && <> · ⚠ autorização vence {dateTime.format(it.consentExpiresAt!)}</>}
            {it.lastSyncError && <div className="text-red-700">{it.lastSyncError.slice(0, 160)}</div>}
          </div>
        );
      })}
    </div>
  );
}
