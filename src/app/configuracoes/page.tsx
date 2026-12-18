import { prisma } from "@/lib/prisma";
import { formatBRL } from "@/lib/money";
import { listCategories } from "@/lib/reports";
import { knownItemIds } from "@/lib/sync";
import { PersonDot } from "@/components/ui";
import { ChangePasswordForm } from "@/components/auth-forms";
import {
  addItemAction,
  createPersonAction,
  createRuleAction,
  deleteBudgetAction,
  deletePersonAction,
  deleteRuleAction,
  removeItemAction,
  saveBudgetAction,
} from "../actions";

export const dynamic = "force-dynamic";

export default async function Configuracoes() {
  const [people, rules, budgets, items, envItemIds, categories, cardNumbers] = await Promise.all([
    prisma.person.findMany({ orderBy: [{ isMe: "desc" }, { createdAt: "asc" }] }),
    prisma.assignmentRule.findMany({ include: { person: true }, orderBy: { createdAt: "asc" } }),
    prisma.budget.findMany({ include: { person: true }, orderBy: [{ personId: "asc" }, { category: "asc" }] }),
    prisma.pluggyItem.findMany({ include: { accounts: true }, orderBy: { createdAt: "asc" } }),
    knownItemIds(),
    listCategories(),
    prisma.transaction.findMany({
      where: { cardNumber: { not: null } },
      distinct: ["cardNumber"],
      select: { cardNumber: true },
    }),
  ]);
  const pendingItemIds = envItemIds.filter((id) => !items.some((i) => i.id === id));

  return (
    <div className="space-y-6">
      <datalist id="categories">
        {categories.map((c) => <option key={c} value={c} />)}
      </datalist>

      {/* ---------- Pessoas ---------- */}
      <section className="card space-y-3">
        <h2 className="font-semibold">Pessoas que usam o cartão</h2>
        <ul className="space-y-1 text-sm">
          {people.map((p) => (
            <li key={p.id} className="flex items-center justify-between">
              <span className="flex items-center gap-2"><PersonDot color={p.color} /> {p.name} {p.isMe && <span className="text-zinc-400">(você)</span>}</span>
              <form action={deletePersonAction}>
                <input type="hidden" name="id" value={p.id} />
                <button className="text-xs text-red-600 hover:underline">remover</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={createPersonAction} className="flex flex-wrap items-center gap-2">
          <input name="name" placeholder="Nome" className="input" required />
          <input name="color" type="color" defaultValue="#6366f1" className="h-8 w-10 rounded border border-zinc-300" />
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="isMe" /> sou eu</label>
          <button className="btn-primary">Adicionar</button>
        </form>
      </section>

      {/* ---------- Limites ---------- */}
      <section className="card space-y-3">
        <h2 className="font-semibold">Limites mensais</h2>
        <p className="text-sm text-zinc-500">Sem categoria = limite total da pessoa no mês. Vale para todo mês até você mudar.</p>
        <ul className="space-y-1 text-sm">
          {budgets.map((b) => (
            <li key={b.id} className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <PersonDot color={b.person.color} /> {b.person.name} · {b.category ?? "Total"} · <strong>{formatBRL(b.amountCents)}</strong>
              </span>
              <form action={deleteBudgetAction}>
                <input type="hidden" name="id" value={b.id} />
                <button className="text-xs text-red-600 hover:underline">remover</button>
              </form>
            </li>
          ))}
        </ul>
        {people.length > 0 && (
          <form action={saveBudgetAction} className="flex flex-wrap items-center gap-2">
            <PersonSelect people={people} />
            <input name="category" list="categories" placeholder="Categoria (vazio = total)" className="input" />
            <input name="amount" placeholder="R$ 1.500,00" className="input w-32" required />
            <button className="btn-primary">Salvar limite</button>
          </form>
        )}
      </section>

      {/* ---------- Regras ---------- */}
      <section className="card space-y-3">
        <h2 className="font-semibold">Regras automáticas</h2>
        <p className="text-sm text-zinc-500">
          Classificam sozinhas as compras novas. Final do cartão tem prioridade (ex.: cartão adicional = outra pessoa).
          {cardNumbers.length > 0 && (
            <> Finais vistos nas suas compras: {cardNumbers.map((c) => c.cardNumber!.replace(/\D/g, "").slice(-4)).join(", ")}.</>
          )}
        </p>
        <ul className="space-y-1 text-sm">
          {rules.map((r) => (
            <li key={r.id} className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                {r.kind === "CARD" ? `Cartão final ${r.pattern}` : `Descrição contém “${r.pattern}”`} →
                <PersonDot color={r.person.color} /> {r.person.name}
                {r.category && <span className="text-zinc-500">· {r.category}</span>}
              </span>
              <form action={deleteRuleAction}>
                <input type="hidden" name="id" value={r.id} />
                <button className="text-xs text-red-600 hover:underline">remover</button>
              </form>
            </li>
          ))}
        </ul>
        {people.length > 0 && (
          <form action={createRuleAction} className="flex flex-wrap items-center gap-2">
            <select name="kind" className="input">
              <option value="CARD">Final do cartão</option>
              <option value="DESCRIPTION">Descrição contém</option>
            </select>
            <input name="pattern" placeholder="1234 ou IFOOD" className="input" required />
            <PersonSelect people={people} />
            <input name="category" list="categories" placeholder="Categoria (opcional)" className="input" />
            <button className="btn-primary">Criar regra</button>
          </form>
        )}
      </section>

      {/* ---------- Conta ---------- */}
      <section className="card space-y-3">
        <h2 className="font-semibold">Sua conta</h2>
        <ChangePasswordForm />
      </section>

      {/* ---------- Conexões ---------- */}
      <section className="card space-y-3">
        <h2 className="font-semibold">Conexões (MeuPluggy)</h2>
        <ul className="space-y-2 text-sm">
          {items.map((it) => (
            <li key={it.id} className="flex items-start justify-between gap-4">
              <div>
                <div><strong>{it.connectorName ?? "Conexão"}</strong> · {it.status ?? "?"} <code className="text-xs text-zinc-400">{it.id}</code></div>
                <div className="text-xs text-zinc-500">
                  {it.accounts.map((a) => `${a.name} (${a.type === "CREDIT" ? "cartão" : "conta"})`).join(" · ") || "nenhuma conta ainda"}
                </div>
              </div>
              <form action={removeItemAction}>
                <input type="hidden" name="itemId" value={it.id} />
                <button className="text-xs text-red-600 hover:underline">remover</button>
              </form>
            </li>
          ))}
          {pendingItemIds.map((id) => (
            <li key={id} className="text-zinc-500">
              <code className="text-xs">{id}</code> está no .env e ainda não foi sincronizado. Use “Sincronizar agora” no painel.
            </li>
          ))}
        </ul>
        <form action={addItemAction} className="flex flex-wrap items-center gap-2">
          <input name="itemId" placeholder="itemId da Pluggy" className="input w-80 font-mono" required />
          <button className="btn-primary">Adicionar e sincronizar</button>
        </form>
      </section>
    </div>
  );
}

function PersonSelect({ people }: { people: { id: string; name: string }[] }) {
  return (
    <select name="personId" className="input" required>
      {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  );
}
