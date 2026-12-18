import { prisma } from "@/lib/prisma";
import { formatBRL } from "@/lib/money";
import { listCategories } from "@/lib/reports";
import { knownItemIds } from "@/lib/sync";
import { PageTitle, PersonDot } from "@/components/ui";
import { ChangePasswordForm } from "@/components/auth-forms";
import { auth } from "@/auth";
import { logoutAction } from "../auth-actions";
import {
  addItemAction,
  createPersonAction,
  createRuleAction,
  deleteBudgetAction,
  deletePersonAction,
  deleteRuleAction,
  removeItemAction,
  saveBudgetAction,
  updateCardAction,
} from "../actions";

export const dynamic = "force-dynamic";

export default async function Configuracoes() {
  const session = await auth();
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

  const finals = cardNumbers.map((c) => c.cardNumber!.replace(/\D/g, "").slice(-4));

  return (
    <div className="space-y-6">
      <PageTitle>Ajustes</PageTitle>

      <datalist id="categories">
        {categories.map((c) => <option key={c} value={c} />)}
      </datalist>

      <Group title="Pessoas" description="Quem usa o cartão. Marque qual delas é você para ver a sua parte no Início.">
        <Rows empty="Ninguém cadastrado ainda.">
          {people.map((p) => (
            <Row key={p.id} remove={{ action: deletePersonAction, name: "id", value: p.id, label: `Remover ${p.name}` }}>
              <PersonDot color={p.color} /> {p.name}
              {p.isMe && <span className="text-xs text-ink-3">você</span>}
            </Row>
          ))}
        </Rows>
        <form action={createPersonAction} className="flex flex-wrap items-center gap-2">
          <input name="name" placeholder="Nome" aria-label="Nome" className="input flex-1 sm:flex-none" required />
          <input name="color" type="color" defaultValue="#24504f" aria-label="Cor" className="h-8 w-10 cursor-pointer rounded-lg border border-line bg-surface p-0.5" />
          <label className="flex items-center gap-1.5 text-sm text-ink-2">
            <input type="checkbox" name="isMe" className="accent-[var(--color-accent)]" /> Sou eu
          </label>
          <button className="btn-primary">Adicionar pessoa</button>
        </form>
      </Group>

      <Group
        title="Limites"
        description="Quanto cada pessoa pode gastar por mês. Sem categoria, vale para tudo. O limite se repete todo mês."
      >
        <Rows empty="Nenhum limite definido.">
          {budgets.map((b) => (
            <Row key={b.id} remove={{ action: deleteBudgetAction, name: "id", value: b.id, label: "Remover limite" }}>
              <PersonDot color={b.person.color} />
              <span>{b.person.name}</span>
              <span className="text-ink-2">{b.category ?? "Total do mês"}</span>
              <span className="num ml-auto font-medium">{formatBRL(b.amountCents)}</span>
            </Row>
          ))}
        </Rows>
        {people.length > 0 && (
          <form action={saveBudgetAction} className="flex flex-wrap items-center gap-2">
            <PersonSelect people={people} />
            <input name="category" list="categories" placeholder="Categoria (opcional)" aria-label="Categoria" className="input" />
            <input name="amount" inputMode="decimal" placeholder="1.500,00" aria-label="Valor do limite" className="input num w-28" required />
            <button className="btn-primary">Salvar limite</button>
          </form>
        )}
      </Group>

      <Group
        title="Regras automáticas"
        description={
          <>
            Dizem sozinhas de quem é cada compra nova. A regra pelo final do cartão vale antes da regra por descrição.
            {finals.length > 0 && (
              <> Finais que aparecem nas suas compras: <span className="num font-medium text-ink">{finals.join(", ")}</span>.</>
            )}
          </>
        }
      >
        <Rows empty="Nenhuma regra ainda.">
          {rules.map((r) => (
            <Row key={r.id} remove={{ action: deleteRuleAction, name: "id", value: r.id, label: "Remover regra" }}>
              <span className="text-ink-2">{r.kind === "CARD" ? "Cartão final" : "Descrição com"}</span>
              <span className="num font-medium">{r.kind === "CARD" ? r.pattern : `“${r.pattern}”`}</span>
              <span className="text-ink-3">vai para</span>
              <PersonDot color={r.person.color} /> {r.person.name}
              {r.category && <span className="text-ink-2">em {r.category}</span>}
            </Row>
          ))}
        </Rows>
        {people.length > 0 && (
          <form action={createRuleAction} className="flex flex-wrap items-center gap-2">
            <select name="kind" aria-label="Tipo de regra" className="input">
              <option value="CARD">Final do cartão</option>
              <option value="DESCRIPTION">Descrição contém</option>
            </select>
            <input name="pattern" placeholder="1234 ou IFOOD" aria-label="Final ou texto" className="input w-36" required />
            <PersonSelect people={people} />
            <input name="category" list="categories" placeholder="Categoria (opcional)" aria-label="Categoria" className="input" />
            <button className="btn-primary">Criar regra</button>
          </form>
        )}
      </Group>

      <Group title="Cartões" description="Nome e cor de cada cartão no Início. Sem cor escolhida, vale a cor do banco.">
        <Rows empty="Os cartões aparecem aqui depois da primeira sincronização.">
          {items.flatMap((it) =>
            it.accounts
              .filter((a) => a.type === "CREDIT")
              .map((a) => {
                const bankColor = it.primaryColor ? `#${it.primaryColor}` : null;
                return (
                  <li key={a.id} className="py-3">
                    <form action={updateCardAction} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="accountId" value={a.id} />
                      {!a.color && <input type="hidden" name="defaultColor" value={bankColor ?? "#141417"} />}
                      <span
                        className="size-8 shrink-0 rounded-xl"
                        style={{ backgroundColor: a.color ?? bankColor ?? "#141417" }}
                        aria-hidden
                      />
                      <input
                        name="displayName"
                        defaultValue={a.displayName ?? ""}
                        placeholder={a.name}
                        aria-label={`Nome do cartão ${a.name}`}
                        className="input min-w-0 flex-1"
                      />
                      <input
                        name="color"
                        type="color"
                        defaultValue={a.color ?? bankColor ?? "#141417"}
                        aria-label="Cor do cartão"
                        className="h-9 w-11 cursor-pointer rounded-xl border border-line bg-surface p-0.5"
                      />
                      {a.color && (
                        <label className="flex items-center gap-1.5 text-xs text-ink-2">
                          <input type="checkbox" name="bankColor" className="accent-[var(--color-accent)]" /> cor do banco
                        </label>
                      )}
                      <button className="btn">Salvar</button>
                    </form>
                  </li>
                );
              }),
          )}
        </Rows>
      </Group>

      <Group title="Conexões com o banco" description="Os bancos ligados pelo MeuPluggy. O código vem do Pluggy Dashboard.">
        <Rows empty="Nenhum banco conectado.">
          {items.map((it) => (
            <Row key={it.id} remove={{ action: removeItemAction, name: "itemId", value: it.id, label: "Remover conexão" }}>
              <div className="min-w-0">
                <div className="font-medium">{it.connectorName ?? "Conexão"}</div>
                <div className="text-xs text-ink-2">
                  {it.accounts.map((a) => a.name).join(", ") || "Nenhuma conta ainda"}
                </div>
              </div>
            </Row>
          ))}
          {pendingItemIds.map((id) => (
            <li key={id} className="py-3 text-sm text-ink-2">
              Há uma conexão no .env que ainda não foi sincronizada. Use Sincronizar agora, em Limites.
            </li>
          ))}
        </Rows>
        <form action={addItemAction} className="flex flex-wrap items-center gap-2">
          <input name="itemId" placeholder="Código da conexão (itemId)" aria-label="Código da conexão" className="input num min-w-0 flex-1" required />
          <button className="btn-primary">Conectar</button>
        </form>
      </Group>

      <Group
        title="Sua conta"
        description={session?.user?.email}
        aside={
          <form action={logoutAction}>
            <button className="btn">Sair</button>
          </form>
        }
      >
        <ChangePasswordForm />
      </Group>
    </div>
  );
}

function Group({
  title,
  description,
  aside,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="panel space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {description && <p className="mt-1 max-w-prose text-sm text-ink-2">{description}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Rows({ children, empty }: { children: React.ReactNode[]; empty: string }) {
  const hasItems = children.flat().some(Boolean);
  if (!hasItems) return <p className="text-sm text-ink-3">{empty}</p>;
  return <ul className="divide-y divide-line-soft border-y border-line-soft">{children}</ul>;
}

function Row({
  children,
  remove,
}: {
  children: React.ReactNode;
  remove: { action: (fd: FormData) => Promise<void>; name: string; value: string; label: string };
}) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5 text-sm">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">{children}</div>
      <form action={remove.action}>
        <input type="hidden" name={remove.name} value={remove.value} />
        <button className="text-xs text-ink-3 hover:text-over" aria-label={remove.label}>
          Remover
        </button>
      </form>
    </li>
  );
}

function PersonSelect({ people }: { people: { id: string; name: string }[] }) {
  return (
    <select name="personId" aria-label="Pessoa" className="input" required>
      {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  );
}
