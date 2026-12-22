"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Check, Share, Trash2, Wifi, WifiOff } from "lucide-react";
import { applyUpdate, checkForUpdate, clearAppCache, promptInstall, usePwa } from "./pwa";

// ---------- Abas ----------

export type SettingsTab = { id: string; label: string; content: React.ReactNode };

const TAB_EVENT = "prumo:settings-tab";

/**
 * Abas de Ajustes. Todas as abas vêm prontas do servidor e a troca é local (instantânea,
 * funciona sem rede); a aba aberta fica na URL (?aba=) para o voltar e os links do app.
 * No celular dá para trocar de aba deslizando o conteúdo para os lados.
 */
export function SettingsTabs({ tabs, initial }: { tabs: SettingsTab[]; initial?: string }) {
  const valid = (id?: string) => (id && tabs.some((t) => t.id === id) ? id : tabs[0].id);
  const [active, setActive] = useState(() => valid(initial));
  const anchorRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const select = (id: string, focus = false) => {
    setActive(id);
    const url = new URL(window.location.href);
    url.searchParams.set("aba", id);
    window.history.replaceState(window.history.state, "", url);
    // Se a pessoa já rolou para baixo, volta para o começo da aba nova.
    const anchor = anchorRef.current;
    if (anchor) {
      const top = anchor.getBoundingClientRect().top + window.scrollY;
      if (window.scrollY > top) window.scrollTo({ top });
    }
    if (focus) document.getElementById(`tab-${id}`)?.focus();
  };

  // Links do próprio app para ?aba=... (ex.: barra inferior, atalhos de outras telas).
  useEffect(() => setActive(valid(initial)), [initial]); // eslint-disable-line react-hooks/exhaustive-deps

  // Links dentro de Ajustes que levam a outra aba (<GoToTab>).
  useEffect(() => {
    const onGo = (e: Event) => select((e as CustomEvent<string>).detail);
    window.addEventListener(TAB_EVENT, onGo);
    return () => window.removeEventListener(TAB_EVENT, onGo);
  });

  // Mantém a aba ativa visível quando a lista rola de lado.
  useEffect(() => {
    const el = document.getElementById(`tab-${active}`);
    const list = listRef.current;
    if (!el || !list) return;
    const left = el.offsetLeft - (list.clientWidth - el.clientWidth) / 2;
    list.scrollTo({ left, behavior: "smooth" });
  }, [active]);

  const index = tabs.findIndex((t) => t.id === active);
  const go = (delta: number, focus = false) => {
    const next = tabs[index + delta];
    if (next) select(next.id, focus);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") go(1, true);
    else if (e.key === "ArrowLeft") go(-1, true);
    else if (e.key === "Home") select(tabs[0].id, true);
    else if (e.key === "End") select(tabs[tabs.length - 1].id, true);
    else return;
    e.preventDefault();
  };

  const onTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement;
    // Não rouba o gesto de campos de texto, seletores e listas que rolam de lado.
    if (target.closest("input, textarea, select, [data-no-swipe]")) touch.current = null;
    else touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) go(dx < 0 ? 1 : -1);
  };

  return (
    <>
      <div ref={anchorRef} aria-hidden />
      <div
        className="sticky top-0 z-40 -mx-5 bg-paper/85 px-5 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] backdrop-blur-md"
      >
        <div
          ref={listRef}
          role="tablist"
          aria-label="Seções de ajustes"
          onKeyDown={onKeyDown}
          data-no-swipe
          className="tabs no-scrollbar"
        >
          {tabs.map((t) => {
            const selected = t.id === active;
            return (
              <button
                key={t.id}
                id={`tab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`panel-${t.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(t.id)}
                className="tab"
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} className="min-h-[60svh]">
        {tabs.map((t) => (
          <div
            key={t.id}
            id={`panel-${t.id}`}
            role="tabpanel"
            aria-labelledby={`tab-${t.id}`}
            hidden={t.id !== active}
            className="space-y-7 pt-2"
          >
            {t.content}
          </div>
        ))}
      </div>
    </>
  );
}

/** Link para outra aba de Ajustes, sem sair da tela. */
export function GoToTab({ tab, children, className }: { tab: string; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => window.dispatchEvent(new CustomEvent(TAB_EVENT, { detail: tab }))}
    >
      {children}
    </button>
  );
}

// ---------- Botões de formulário ----------

export function Spinner() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 animate-spin" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Botão de envio que mostra "salvando" enquanto a ação roda (evita toque duplo). */
/** Dias de fechamento e vencimento: preencher um torna o outro obrigatório. */
export function CycleFields({ id, closeDay, dueDay }: { id: string; closeDay: number | null; dueDay: number | null }) {
  const [close, setClose] = useState(closeDay?.toString() ?? "");
  const [due, setDue] = useState(dueDay?.toString() ?? "");
  const required = !!close || !!due;
  const common = { type: "number", inputMode: "numeric", min: 1, max: 31, required, placeholder: "Do banco", className: "field" } as const;
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`card-close-${id}`} className="label">Dia de fechamento</label>
          <input id={`card-close-${id}`} name="closeDay" value={close} onChange={(e) => setClose(e.target.value)} {...common} />
        </div>
        <div>
          <label htmlFor={`card-due-${id}`} className="label">Dia de vencimento</label>
          <input id={`card-due-${id}`} name="dueDay" value={due} onChange={(e) => setDue(e.target.value)} {...common} />
        </div>
      </div>
      <p className="mt-1.5 text-xs text-ink-2">Compras até o dia de fechamento entram na fatura; as seguintes vão para a próxima.</p>
    </div>
  );
}

export function SubmitButton({
  children,
  pending: pendingLabel = "Salvando…",
  variant = "primary",
  className = "",
}: {
  children: React.ReactNode;
  pending?: string;
  /** text: só o texto em verde, para ações discretas dentro da tela. */
  variant?: "primary" | "secondary" | "text";
  className?: string;
}) {
  const { pending } = useFormStatus();
  const base = {
    primary: "btn-primary",
    secondary: "btn min-h-12",
    text: "inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand disabled:opacity-50",
  }[variant];
  return (
    <button
      disabled={pending}
      aria-busy={pending}
      className={`${base} ${className}`}
    >
      {pending ? (
        <>
          <Spinner /> {pendingLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}

/**
 * Remover em dois toques: o primeiro arma (fica vermelho, "Confirmar"),
 * o segundo envia. Desarma sozinho depois de alguns segundos.
 */
export function ConfirmRemove({
  action,
  name,
  value,
  label,
}: {
  action: (fd: FormData) => Promise<void>;
  name: string;
  value: string;
  label: string;
}) {
  return (
    <form action={action} className="shrink-0">
      <input type="hidden" name={name} value={value} />
      <ConfirmButton label={label} />
    </form>
  );
}

function ConfirmButton({ label }: { label: string }) {
  const [armed, setArmed] = useState(false);
  const { pending } = useFormStatus();
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);

  if (pending) {
    return (
      <span className="flex size-10 items-center justify-center text-ink-3" role="status" aria-label="Removendo">
        <Spinner />
      </span>
    );
  }
  return (
    <button
      aria-label={armed ? `Confirmar: ${label}` : label}
      onClick={(e) => {
        if (!armed) {
          e.preventDefault();
          setArmed(true);
        }
      }}
      className={`flex h-10 items-center justify-center rounded-lg text-xs font-semibold transition-all ${
        armed ? "bg-over px-3 text-white" : "w-10 text-ink-3 hover:bg-muted hover:text-over"
      }`}
    >
      {armed ? (
        "Confirmar"
      ) : (
        <Trash2 className="size-[18px]" strokeWidth={1.6} aria-hidden />
      )}
    </button>
  );
}

// ---------- Regra: tipo + padrão ----------

/** Escolhe o tipo da regra e adapta o campo (teclado numérico para o final do cartão). */
export function RuleFields({ finals }: { finals: string[] }) {
  const [kind, setKind] = useState<"CARD" | "DESCRIPTION">("CARD");
  const [pattern, setPattern] = useState("");
  const card = kind === "CARD";
  return (
    <>
      <fieldset>
        <legend className="label">Tipo de regra</legend>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-paper p-1">
          {(
            [
              ["CARD", "Final do cartão"],
              ["DESCRIPTION", "Descrição contém"],
            ] as const
          ).map(([value, text]) => (
            <label
              key={value}
              className={`flex min-h-11 cursor-pointer items-center justify-center rounded-md text-sm font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                kind === value ? "bg-brand text-white" : "text-ink-2"
              }`}
            >
              <input
                type="radio"
                name="kind"
                value={value}
                checked={kind === value}
                onChange={() => {
                  setKind(value);
                  setPattern("");
                }}
                className="sr-only"
              />
              {text}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="rule-pattern" className="label">
          {card ? "Últimos 4 números do cartão" : "Texto na descrição da compra"}
        </label>
        <input
          id="rule-pattern"
          name="pattern"
          value={pattern}
          onChange={(e) => setPattern(card ? e.target.value.replace(/\D/g, "").slice(0, 4) : e.target.value)}
          placeholder={card ? "1234" : "IFOOD"}
          inputMode={card ? "numeric" : "text"}
          pattern={card ? "\\d{4}" : undefined}
          autoCapitalize={card ? "off" : "characters"}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          className="field num"
          required
        />
        {card && finals.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5" data-no-swipe>
            <span className="text-xs text-ink-3">Nas suas compras:</span>
            {finals.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setPattern(f)}
                className={`num min-h-8 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                  pattern === f ? "border-brand bg-brand text-white" : "border-line bg-surface text-ink-2 hover:text-ink"
                }`}
              >
                •••• {f}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

// ---------- App (PWA) ----------

function Row({ title, detail, children }: { title: string; detail?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <li className="flex min-h-16 items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <div className="text-sm font-medium">{title}</div>
        {detail && <div className="mt-0.5 text-xs text-ink-2">{detail}</div>}
      </div>
      {children}
    </li>
  );
}

function ShareIcon() {
  return (
    <Share className="inline size-4 -translate-y-px" strokeWidth={1.75} aria-label="Compartilhar" />
  );
}

/** Instalação, conexão, atualização e cache do app. */
export function AppSettings() {
  const pwa = usePwa();
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const version = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";

  const check = async () => {
    setChecking(true);
    setMessage(null);
    const found = await checkForUpdate().catch(() => false);
    setChecking(false);
    if (!found) setMessage("Você já está na versão mais recente.");
  };

  return (
    <ul className="divide-y divide-line-soft">
      <Row
        title="Instalar na tela de início"
        detail={
          pwa.standalone ? (
            "Você está usando o Prumo como app."
          ) : pwa.canInstall ? (
            "Abre em tela cheia, como um app, direto do ícone."
          ) : pwa.ios ? (
            <>
              No Safari, toque em <ShareIcon /> Compartilhar e depois em <strong className="font-semibold">Adicionar à Tela de Início</strong>.
            </>
          ) : (
            "Use o menu do navegador e escolha Instalar app ou Adicionar à tela inicial."
          )
        }
      >
        {pwa.standalone ? (
          <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-brand">
            <Check className="size-4" strokeWidth={2} aria-hidden /> Instalado
          </span>
        ) : (
          pwa.canInstall && (
            <button type="button" onClick={() => promptInstall()} className="btn-sm shrink-0">
              Instalar
            </button>
          )
        )}
      </Row>

      <Row title="Conexão" detail={pwa.online ? "Tudo certo: os dados chegam atualizados." : "Sem internet. Os valores podem estar desatualizados."}>
        <span className={`flex shrink-0 items-center gap-1.5 text-xs font-medium ${pwa.online ? "text-ok" : "text-warn"}`}>
          {pwa.online ? <Wifi className="size-4" strokeWidth={1.75} aria-hidden /> : <WifiOff className="size-4" strokeWidth={1.75} aria-hidden />}
          {pwa.online ? "Online" : "Offline"}
        </span>
      </Row>

      <Row
        title={pwa.updateReady ? "Atualização disponível" : "Atualizações"}
        detail={
          <span role="status">
            {pwa.updateReady
              ? "Uma versão nova do app foi baixada."
              : message ?? <>Versão <span className="num">{version}</span>. O app se atualiza sozinho ao abrir.</>}
          </span>
        }
      >
        {pwa.updateReady ? (
          <button type="button" onClick={applyUpdate} className="btn-sm shrink-0">
            Atualizar
          </button>
        ) : (
          pwa.swActive && (
            <button type="button" onClick={check} disabled={checking} className="btn shrink-0">
              {checking ? <Spinner /> : "Procurar"}
            </button>
          )
        )}
      </Row>

      <Row title="Arquivos do app" detail="Se algo parecer travado numa versão antiga, limpe e recarregue.">
        <button type="button" onClick={() => clearAppCache()} className="btn shrink-0">
          Limpar
        </button>
      </Row>
    </ul>
  );
}
