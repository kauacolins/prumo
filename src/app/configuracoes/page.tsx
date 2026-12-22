import { Check, CreditCard as CardIcon, Landmark, TextSearch, type LucideIcon } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatBRL } from "@/lib/money";
import { listCategories } from "@/lib/reports";
import { knownItemIds } from "@/lib/sync";
import { Notice, PageTitle, PersonDot } from "@/components/ui";
import { ChangePasswordForm } from "@/components/auth-forms";
import { CARD_FALLBACK, cardGradient, isLight } from "@/components/credit-card";
import {
  AppSettings,
  ConfirmRemove,
  CycleFields,
  GoToTab,
  RuleFields,
  SettingsTabs,
  SubmitButton,
  type SettingsTab,
} from "@/components/settings";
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
  setMeAction,
  syncNowAction,
  updateCardAction,
} from "../actions";

export const dynamic = "force-dynamic";

const DAY = 24 * 60 * 60 * 1000;
const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

/** Cores sugeridas para pessoas (fora do verde/âmbar/vermelho, que são dos status de limite). */
const PERSON_COLORS = ["#043d20", "#2f6fec", "#1098ad", "#e64980", "#f76707", "#a07a1f", "#7c5c3b", "#495057"];

export default async function Configuracoes({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const { aba } = await searchParams;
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
  const finals = [...new Set(cardNumbers.map((c) => c.cardNumber!.replace(/\D/g, "").slice(-4)).filter(Boolean))];
  const bankProblem = items.some((it) => it.lastSyncError || it.status === "LOGIN_ERROR" || it.status === "OUTDATED");
  const email = session?.user?.email ?? "";
  const firstFreeColor = PERSON_COLORS.find((c) => !people.some((p) => p.color.toLowerCase() === c)) ?? PERSON_COLORS[0];

  const noPeople = (
    <Empty>
      Cadastre antes quem usa o cartão.{" "}
      <GoToTab tab="pessoas" className="font-semibold text-brand link">
        Ir para Pessoas
      </GoToTab>
    </Empty>
  );

  const tabs: SettingsTab[] = [
    // ---------------------------------------------------------------- Pessoas
    {
      id: "pessoas",
      label: "Pessoas",
      content: (
        <>
          <Section title="Quem usa o cartão" footer="Marque qual pessoa é você para ver só a sua parte no Início.">
            {people.length === 0 ? (
              <Empty>Ninguém cadastrado ainda.</Empty>
            ) : (
              <List>
                {people.map((p) => (
                  <Item
                    key={p.id}
                    leading={<Avatar name={p.name} color={p.color} />}
                    title={p.name}
                    subtitle={p.isMe ? "Você" : undefined}
                  >
                    {!p.isMe && (
                      <form action={setMeAction}>
                        <input type="hidden" name="id" value={p.id} />
                        <button className="min-h-10 rounded-lg px-3 text-xs font-semibold text-brand hover:bg-accent-soft">
                          Sou eu
                        </button>
                      </form>
                    )}
                    <ConfirmRemove action={deletePersonAction} name="id" value={p.id} label={`Remover ${p.name}`} />
                  </Item>
                ))}
              </List>
            )}
          </Section>

          <Section title="Adicionar pessoa" footer="Ao remover alguém, as compras dessa pessoa voltam para “sem dono”.">
            <form action={createPersonAction} className="panel space-y-5 p-4">
              <div>
                <label htmlFor="person-name" className="label">Nome</label>
                <input
                  id="person-name"
                  name="name"
                  placeholder="Ex.: Ana"
                  autoComplete="off"
                  autoCapitalize="words"
                  enterKeyHint="done"
                  className="field"
                  required
                />
              </div>
              <fieldset>
                <legend className="label">Cor</legend>
                <div className="flex flex-wrap gap-2.5" data-no-swipe>
                  {PERSON_COLORS.map((c, i) => {
                    const used = people.some((p) => p.color.toLowerCase() === c);
                    return (
                      <label key={c} className="relative cursor-pointer" title={used ? "Já usada" : undefined}>
                        <input
                          type="radio"
                          name="color"
                          value={c}
                          defaultChecked={c === firstFreeColor}
                          aria-label={`Cor ${i + 1}${used ? " (já usada)" : ""}`}
                          className="peer sr-only"
                        />
                        <span
                          className="block size-10 rounded-lg ring-offset-2 ring-offset-surface transition-shadow peer-checked:ring-2 peer-checked:ring-ink peer-focus-visible:ring-2 peer-focus-visible:ring-accent"
                          style={{ backgroundColor: c }}
                        />
                        <Check className="pointer-events-none absolute inset-0 m-auto size-4 text-white opacity-0 peer-checked:opacity-100" strokeWidth={2.4} aria-hidden />
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <span>
                  <span className="block text-sm font-medium">Sou eu</span>
                  <span className="block text-xs text-ink-2">Mostra a sua parte no Início.</span>
                </span>
                <input type="checkbox" name="isMe" className="switch" />
              </label>
              <SubmitButton className="w-full">Adicionar pessoa</SubmitButton>
            </form>
          </Section>
        </>
      ),
    },

    // ---------------------------------------------------------------- Limites
    {
      id: "limites",
      label: "Limites",
      content: (
        <>
          {people.length === 0 ? (
            <Section title="Limites por mês">{noPeople}</Section>
          ) : (
            people.map((p) => {
              const own = budgets.filter((b) => b.personId === p.id);
              return (
                <Section key={p.id} title={<><PersonDot color={p.color} /> {p.name}</>}>
                  {own.length === 0 ? (
                    <Empty>Sem limite. Tudo o que {p.name} gastar aparece, mas sem aviso.</Empty>
                  ) : (
                    <List>
                      {own.map((b) => (
                        <Item
                          key={b.id}
                          title={b.category ?? "Total do mês"}
                          subtitle={b.category ? "Categoria" : "Vale para todas as compras"}
                        >
                          <span className="num text-sm font-semibold">{formatBRL(b.amountCents)}</span>
                          <ConfirmRemove action={deleteBudgetAction} name="id" value={b.id} label={`Remover limite ${b.category ?? "do mês"} de ${p.name}`} />
                        </Item>
                      ))}
                    </List>
                  )}
                </Section>
              );
            })
          )}

          {people.length > 0 && (
            <Section
              title="Definir limite"
              footer="O limite se repete todo mês. Sem categoria, vale para o total. Se já existir um limite igual, o valor é atualizado."
            >
              <form action={saveBudgetAction} className="panel space-y-4 p-4">
                <PersonField people={people} id="budget-person" />
                <CategoryField id="budget-category" />
                <div>
                  <label htmlFor="budget-amount" className="label">Valor por mês</label>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-sm font-medium text-ink-3">R$</span>
                    <input
                      id="budget-amount"
                      name="amount"
                      inputMode="decimal"
                      placeholder="1.500,00"
                      autoComplete="off"
                      enterKeyHint="done"
                      className="field num pl-11"
                      required
                    />
                  </div>
                </div>
                <SubmitButton className="w-full">Salvar limite</SubmitButton>
              </form>
            </Section>
          )}
        </>
      ),
    },

    // ---------------------------------------------------------------- Regras
    {
      id: "regras",
      label: "Regras",
      content: (
        <>
          <Section
            title="Regras automáticas"
            footer="Dizem sozinhas de quem é cada compra nova. A regra pelo final do cartão vale antes da regra por descrição."
          >
            {rules.length === 0 ? (
              <Empty>Nenhuma regra ainda.</Empty>
            ) : (
              <List>
                {rules.map((r) => (
                  <Item
                    key={r.id}
                    leading={<RuleIcon kind={r.kind} />}
                    title={
                      <span className="num">{r.kind === "CARD" ? `Cartão final ${r.pattern}` : `Descrição com “${r.pattern}”`}</span>
                    }
                    subtitle={
                      <span className="inline-flex items-center gap-1.5">
                        <PersonDot color={r.person.color} /> {r.person.name}
                        {r.category && <> · {r.category}</>}
                      </span>
                    }
                  >
                    <ConfirmRemove action={deleteRuleAction} name="id" value={r.id} label="Remover regra" />
                  </Item>
                ))}
              </List>
            )}
          </Section>

          <Section title="Nova regra" footer="Ao criar, a regra já classifica as compras que ainda estão sem dono.">
            {people.length === 0 ? (
              noPeople
            ) : (
              <form action={createRuleAction} className="panel space-y-4 p-4">
                <RuleFields finals={finals} />
                <PersonField people={people} id="rule-person" label="Vai para" />
                <CategoryField id="rule-category" />
                <SubmitButton className="w-full">Criar regra</SubmitButton>
              </form>
            )}
          </Section>
        </>
      ),
    },

    // ---------------------------------------------------------------- Bancos
    {
      id: "bancos",
      label: "Bancos",
      content: (
        <>
          {bankProblem && (
            <Notice tone="over">
              Uma conexão falhou na última sincronização. Veja os detalhes em Conexões com o banco, abaixo.
            </Notice>
          )}

          <Section title="Cartões" footer="Nome, cor e dias da fatura de cada cartão. O que ficar vazio vale como vem do banco.">
            {items.every((it) => !it.accounts.some((a) => a.type === "CREDIT")) ? (
              <Empty>Os cartões aparecem aqui depois da primeira sincronização.</Empty>
            ) : (
              <div className="space-y-3">
                {items.flatMap((it) =>
                  it.accounts
                    .filter((a) => a.type === "CREDIT")
                    .map((a) => {
                      const bankColor = it.primaryColor ? `#${it.primaryColor}` : null;
                      const color = a.color ?? bankColor ?? CARD_FALLBACK;
                      return (
                        <form key={a.id} action={updateCardAction} className="panel overflow-hidden">
                          <input type="hidden" name="accountId" value={a.id} />
                          {!a.color && <input type="hidden" name="defaultColor" value={bankColor ?? CARD_FALLBACK} />}
                          <div
                            className={`flex aspect-[3.2/1] items-end justify-between gap-3 px-4 pb-3 ${isLight(color) ? "text-ink" : "text-white"}`}
                            style={{ background: cardGradient(color).background }}
                          >
                            <div className="min-w-0">
                              <div className="truncate font-semibold">{a.displayName ?? a.name}</div>
                              <div className="text-xs opacity-75">{it.connectorName ?? "Cartão"}</div>
                            </div>
                            {a.number && <span className="num text-xs opacity-75">•••• {a.number.replace(/\D/g, "").slice(-4)}</span>}
                          </div>
                          <div className="space-y-4 p-4">
                            <div>
                              <label htmlFor={`card-name-${a.id}`} className="label">Apelido</label>
                              <input
                                id={`card-name-${a.id}`}
                                name="displayName"
                                defaultValue={a.displayName ?? ""}
                                placeholder={a.name}
                                autoComplete="off"
                                enterKeyHint="done"
                                className="field"
                              />
                            </div>
                            <CycleFields id={a.id} closeDay={a.closeDay} dueDay={a.dueDay} />
                            {!a.dueDate && !a.dueDay && (
                              <Notice>
                                O banco não informa as datas deste cartão. Sem os dias acima, a fatura soma as compras do dia 1 ao fim do mês.
                              </Notice>
                            )}
                            <div className="flex flex-wrap items-center gap-3">
                              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
                                <input
                                  name="color"
                                  type="color"
                                  defaultValue={color}
                                  className="h-11 w-14 cursor-pointer rounded-lg border border-line bg-surface p-1"
                                />
                                Cor do cartão
                              </label>
                              {a.color && (
                                <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs text-ink-2">
                                  Voltar à cor do banco
                                  <input type="checkbox" name="bankColor" className="switch" />
                                </label>
                              )}
                            </div>
                            <SubmitButton variant="secondary" className="w-full">Salvar cartão</SubmitButton>
                          </div>
                        </form>
                      );
                    }),
                )}
              </div>
            )}
          </Section>

          <Section title="Conexões com o banco" footer="O banco envia novidades uma vez por dia. Os bancos são ligados pelo MeuPluggy.">
            {items.length === 0 && pendingItemIds.length === 0 ? (
              <Empty>Nenhum banco conectado.</Empty>
            ) : (
              <List>
                {items.map((it) => {
                  const expiresSoon = it.consentExpiresAt && it.consentExpiresAt.getTime() - Date.now() < 30 * DAY;
                  const problem = it.lastSyncError || it.status === "LOGIN_ERROR" || it.status === "OUTDATED";
                  return (
                    <Item
                      key={it.id}
                      leading={<BankIcon problem={!!problem} />}
                      title={it.connectorName ?? "Conexão"}
                      subtitle={
                        <span className="space-y-0.5">
                          <span className="block">{it.accounts.map((a) => a.displayName ?? a.name).join(", ") || "Nenhuma conta ainda"}</span>
                          <span className="block text-ink-3">
                            {it.lastSyncAt ? `Atualizado em ${dateTime.format(it.lastSyncAt)}` : "Ainda não sincronizado"}
                          </span>
                          {problem && (
                            <span className="block text-over">
                              A última sincronização falhou{it.errorCode ? ` (${it.errorCode})` : ""}. Tente de novo; se continuar, reconecte no MeuPluggy.
                            </span>
                          )}
                          {expiresSoon && (
                            <span className="block text-warn">
                              A autorização vence em {dateTime.format(it.consentExpiresAt!)}. Renove no Pluggy Dashboard.
                            </span>
                          )}
                        </span>
                      }
                    >
                      <ConfirmRemove action={removeItemAction} name="itemId" value={it.id} label={`Remover conexão ${it.connectorName ?? ""}`} />
                    </Item>
                  );
                })}
                {pendingItemIds.map((id) => (
                  <li key={id} className="px-4 py-3 text-xs text-ink-2">
                    Há uma conexão no .env que ainda não foi sincronizada. Toque em Sincronizar agora.
                  </li>
                ))}
              </List>
            )}
            {(items.length > 0 || pendingItemIds.length > 0) && (
              <form action={syncNowAction} className="mt-3">
                <SubmitButton variant="secondary" pending="Sincronizando…" className="w-full">
                  Sincronizar agora
                </SubmitButton>
              </form>
            )}
          </Section>

          <Section title="Conectar banco" footer="O código da conexão (itemId) fica no Pluggy Dashboard, na conexão criada pelo MeuPluggy.">
            <form action={addItemAction} className="panel space-y-4 p-4">
              <div>
                <label htmlFor="item-id" className="label">Código da conexão</label>
                <input
                  id="item-id"
                  name="itemId"
                  placeholder="00000000-0000-0000-0000-000000000000"
                  pattern="[0-9a-fA-F\-]{36}"
                  title="Código de 36 caracteres, com hífens"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="go"
                  className="field num text-sm"
                  required
                />
              </div>
              <SubmitButton pending="Conectando…" className="w-full">Conectar</SubmitButton>
            </form>
          </Section>
        </>
      ),
    },

    // ---------------------------------------------------------------- Conta
    {
      id: "conta",
      label: "Conta",
      content: (
        <>
          <div className="panel flex items-center gap-4 p-4">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-brand-2 text-xl font-semibold text-white" aria-hidden>
              {(email.charAt(0) || "?").toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="truncate font-semibold">{session?.user?.name ?? "Sua conta"}</div>
              <div className="truncate text-sm text-ink-2">{email}</div>
            </div>
          </div>

          <Section title="App">
            <div className="panel overflow-hidden">
              <AppSettings />
            </div>
          </Section>

          <Section title="Segurança" footer="A nova senha precisa ter pelo menos 8 caracteres.">
            <div className="panel p-4">
              <ChangePasswordForm />
            </div>
          </Section>

          <form action={logoutAction}>
            <SubmitButton variant="secondary" pending="Saindo…" className="w-full text-over">
              Sair da conta
            </SubmitButton>
          </form>
        </>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageTitle>Ajustes</PageTitle>
      <datalist id="categories">
        {categories.map((c) => <option key={c} value={c} />)}
      </datalist>
      <SettingsTabs tabs={tabs} initial={aba} />
    </div>
  );
}

// ---------- Blocos da tela (estilo lista de ajustes do celular) ----------

function Section({ title, footer, children }: { title: React.ReactNode; footer?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2.5 flex items-center gap-2 px-1 text-[15px] font-medium tracking-tight">{title}</h2>
      {children}
      {footer && <p className="mt-2 px-1 text-xs leading-relaxed text-ink-3">{footer}</p>}
    </section>
  );
}

function List({ children }: { children: React.ReactNode }) {
  return <ul className="panel divide-y divide-line-soft overflow-hidden">{children}</ul>;
}

function Item({
  leading,
  title,
  subtitle,
  children,
}: {
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex min-h-16 items-center gap-3 py-2.5 pl-4 pr-2">
      {leading}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-medium">{title}</div>
        {subtitle && <div className="mt-0.5 text-[13px] text-ink-2">{subtitle}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-1">{children}</div>
    </li>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="panel px-5 py-6 text-center text-sm text-ink-2">{children}</div>;
}

function Avatar({ name, color }: { name: string; color: string }) {
  return (
    <span
      className={`flex size-10 shrink-0 items-center justify-center rounded-[10px] text-sm font-bold ${isLight(color) ? "text-ink" : "text-white"}`}
      style={{ backgroundColor: color }}
      aria-hidden
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

function IconBadge({ icon: Icon, tone = "default" }: { icon: LucideIcon; tone?: "default" | "over" }) {
  return (
    <span className={`icon-tile ${tone === "over" ? "text-over" : ""}`} aria-hidden>
      <Icon className="size-5" strokeWidth={1.6} />
    </span>
  );
}

function RuleIcon({ kind }: { kind: string }) {
  return <IconBadge icon={kind === "CARD" ? CardIcon : TextSearch} />;
}

function BankIcon({ problem }: { problem: boolean }) {
  return <IconBadge icon={Landmark} tone={problem ? "over" : "default"} />;
}

function PersonField({ people, id, label = "Pessoa" }: { people: { id: string; name: string }[]; id: string; label?: string }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <select id={id} name="personId" className="field appearance-none bg-[length:16px] bg-[right_1rem_center] bg-no-repeat pr-10" style={{ backgroundImage: CHEVRON }} required>
        {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </div>
  );
}

function CategoryField({ id }: { id: string }) {
  return (
    <div>
      <label htmlFor={id} className="label">
        Categoria <span className="font-normal text-ink-3">(opcional)</span>
      </label>
      <input id={id} name="category" list="categories" placeholder="Todas as compras" autoComplete="off" enterKeyHint="next" className="field" />
    </div>
  );
}

const CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%239a9cab' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 6l4 4 4-4'/%3E%3C/svg%3E")`;
