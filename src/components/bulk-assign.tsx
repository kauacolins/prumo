"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { bulkAssignAction } from "@/app/actions";
import { PersonDot } from "./ui";

/**
 * Seleção múltipla em Compras. As caixinhas ficam nas linhas da lista (renderizadas no
 * servidor) e se ligam a este formulário pelo atributo `form="bulk-assign"`.
 */
const FORM_ID = "bulk-assign";
const boxes = () =>
  Array.from(document.querySelectorAll<HTMLInputElement>(`input[form="${FORM_ID}"][name="txIds"]`));

/** Conta as caixinhas marcadas e acompanha quando mudam. */
export function useSelection() {
  const [state, setState] = useState({ selected: 0, total: 0 });
  useEffect(() => {
    const update = () => {
      const all = boxes();
      const next = { selected: all.filter((b) => b.checked).length, total: all.length };
      setState((prev) => (prev.selected === next.selected && prev.total === next.total ? prev : next));
    };
    update();
    document.addEventListener("change", update);
    // A lista muda depois de salvar (revalidação): reconta.
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      document.removeEventListener("change", update);
      observer.disconnect();
    };
  }, []);
  return state;
}

function setAll(checked: boolean) {
  for (const b of boxes()) b.checked = checked;
  document.dispatchEvent(new Event("change"));
}

/** Caixinha de uma compra. */
export function SelectBox({ txId, label }: { txId: string; label: string }) {
  return (
    <label className="-m-2 flex shrink-0 cursor-pointer items-center p-2" title="Selecionar">
      <input
        type="checkbox"
        form={FORM_ID}
        name="txIds"
        value={txId}
        aria-label={`Selecionar ${label}`}
        className="bulk-box size-[18px] cursor-pointer rounded accent-[var(--color-accent)]"
      />
    </label>
  );
}

/** "Selecionar todas" no topo da lista. */
export function SelectAll() {
  const { selected, total } = useSelection();
  const ref = useRef<HTMLInputElement>(null);
  const all = total > 0 && selected === total;
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = selected > 0 && !all;
  }, [selected, all]);
  if (total === 0) return null;
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2">
      <input
        ref={ref}
        type="checkbox"
        checked={all}
        onChange={(e) => setAll(e.target.checked)}
        className="size-[18px] cursor-pointer rounded accent-[var(--color-accent)]"
      />
      Selecionar todas
    </label>
  );
}

/**
 * Abas com o botão "Selecionar" e a lista. As caixinhas (dentro de `group-data-[selecting]/select`)
 * só aparecem no modo seleção.
 */
export function SelectableList({ tabs, canSelect, children }: { tabs: React.ReactNode; canSelect: boolean; children: React.ReactNode }) {
  const [selecting, setSelecting] = useState(false);
  const on = selecting && canSelect;
  const toggle = () => {
    if (on) setAll(false);
    setSelecting(!on);
  };
  return (
    <div className="group/select space-y-5" data-selecting={on ? "" : undefined}>
      <nav aria-label="Filtro" className="tabs">
        {tabs}
        {canSelect && (
          <button type="button" onClick={toggle} aria-pressed={on} className="ml-auto min-h-11 shrink-0 text-sm font-medium text-brand">
            {on ? "Cancelar" : "Selecionar"}
          </button>
        )}
      </nav>
      {on && <SelectAll />}
      {children}
    </div>
  );
}

type Person = { id: string; name: string; color: string; isMe: boolean };

/** Barra flutuante que aparece ao selecionar: "Atribuir a mim" ou a outra pessoa. */
export function BulkAssignBar({ people }: { people: Person[] }) {
  const { selected } = useSelection();
  const [pending, startTransition] = useTransition();
  const [picking, setPicking] = useState(false);
  const me = people.find((p) => p.isMe);
  const others = people.filter((p) => !p.isMe);

  useEffect(() => {
    if (selected === 0) setPicking(false);
  }, [selected]);

  const submit = (fd: FormData) =>
    startTransition(async () => {
      await bulkAssignAction(fd);
      setAll(false);
    });

  return (
    <form id={FORM_ID} action={submit}>
      {selected > 0 && (
        <>
          {/* Espaço extra para a barra não cobrir as últimas compras. */}
          <div aria-hidden className="h-28" />
          <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+6.25rem)] z-40 px-4">
            <div
              role="region"
              aria-label="Compras selecionadas"
              className="mx-auto max-w-md space-y-3 rounded-xl bg-brand p-3 text-white shadow-[0_14px_34px_-12px_rgb(4_61_32/0.6)]"
            >
              <div className="flex items-center justify-between gap-3 px-1">
                <span className="num text-sm font-semibold" aria-live="polite">
                  {selected} {selected === 1 ? "selecionada" : "selecionadas"}
                </span>
                <button type="button" onClick={() => setAll(false)} className="min-h-8 px-2 text-xs text-white/70 hover:text-white">
                  Limpar
                </button>
              </div>

              {picking ? (
                <div className="flex flex-wrap gap-1.5">
                  {others.map((p) => (
                    <button
                      key={p.id}
                      name="personId"
                      value={p.id}
                      disabled={pending}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-white/10 px-3.5 text-sm font-medium hover:bg-white/20 disabled:opacity-50"
                    >
                      <PersonDot color={p.color} /> {p.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPicking(false)}
                    className="min-h-10 rounded-lg px-3 text-sm text-white/70 hover:text-white"
                  >
                    Voltar
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  {me && (
                    <button name="personId" value={me.id} disabled={pending} className="flex min-h-12 flex-1 items-center justify-center rounded-[10px] bg-white px-4 text-sm font-semibold text-brand hover:bg-white/90 disabled:opacity-60">
                      {pending ? "Salvando…" : "Atribuir a mim"}
                    </button>
                  )}
                  {others.length > 0 && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => setPicking(true)}
                      className="min-h-12 flex-1 rounded-[10px] bg-white/10 px-4 text-sm font-semibold hover:bg-white/20 disabled:opacity-50"
                    >
                      {me ? "Outra pessoa" : "Atribuir a…"}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </form>
  );
}
