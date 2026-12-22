"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChartColumn, Download, Share, X } from "lucide-react";
import { Money } from "./ui";

const valuesHidden = () => document.documentElement.hasAttribute("data-hide-values");

// ---------- Compartilhar ----------

/** Compartilha a fatura pelo menu do sistema; sem ele, copia o link. Com o olho fechado, não manda o valor. */
export function ShareBillButton({ title, text, hiddenText }: { title: string; text: string; hiddenText: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const body = valuesHidden() ? hiddenText : text;
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, text: body, url });
      } catch {
        // A pessoa fechou o menu: nada a fazer.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${body}\n${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };
  return (
    <>
      <button type="button" onClick={share} className="icon-btn" aria-label="Compartilhar fatura">
        <Share className="size-5" strokeWidth={1.6} aria-hidden />
      </button>
      <span role="status" className="sr-only">{copied ? "Link copiado" : ""}</span>
      {copied && (
        <span className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[60] mx-auto w-fit rounded-lg bg-ink px-3 py-2 text-xs font-medium text-white shadow-lg" aria-hidden>
          Link copiado
        </span>
      )}
    </>
  );
}

// ---------- Gráfico de faturas ----------

export type Bar = { month: string; cents: number; href: string; short: string; label: string; selected: boolean };

const CHART_KEY = "prumo:bill-chart";

/**
 * Filtros (mês + botão "Gráfico"), o que vem entre eles e o gráfico (abas de cartão)
 * e o gráfico de barras rolável. O mês selecionado fica no centro ao abrir.
 */
export function BillChartSection({ toolbar, between, bars }: { toolbar: React.ReactNode; between?: React.ReactNode; bars: Bar[] }) {
  const [open, setOpen] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem(CHART_KEY) === "0") setOpen(false);
    } catch {}
  }, []);

  useEffect(() => {
    if (!open) return;
    // Centraliza o mês selecionado rolando só o gráfico (scrollIntoView também mexeria na página).
    // De novo no próximo quadro: as fontes podem mudar a largura das barras.
    const center = () => {
      const box = scrollRef.current;
      const el = box?.querySelector<HTMLElement>("[aria-current='page']");
      if (!box || !el) return;
      const left = el.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft;
      box.scrollLeft = left - (box.clientWidth - el.offsetWidth) / 2;
    };
    center();
    const raf = requestAnimationFrame(center);
    return () => cancelAnimationFrame(raf);
  }, [open, bars]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(CHART_KEY, next ? "1" : "0");
    } catch {}
  };

  const max = Math.max(1, ...bars.map((b) => b.cents));

  return (
    <>
      <div className="flex items-center gap-2">
        {toolbar}
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls="bill-chart" className="btn ml-auto min-h-11">
          <ChartColumn className="size-[18px]" strokeWidth={1.75} aria-hidden />
          Gráfico
        </button>
      </div>

      {between}

      {open && (
        <div
          id="bill-chart"
          ref={scrollRef}
          className="panel scroll-x relative snap-x px-5 pb-3 pt-9"
          role="group"
          aria-label="Faturas por mês"
        >
          {/* w-max + mx-auto: centraliza quando cabe, rola quando não cabe. Colunas de largura fixa e juntas. */}
          <div className="mx-auto flex w-max items-end gap-1">
            {bars.map((b) => (
              <Link
                key={b.month}
                href={b.href}
                scroll={false}
                aria-label={b.label}
                aria-current={b.selected ? "page" : undefined}
                className="group relative flex w-12 shrink-0 snap-center flex-col items-center gap-2 rounded-md pt-1 hover:bg-paper"
              >
                {b.selected && (
                  <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold text-ink" aria-hidden>
                    <Money cents={b.cents} sensitive centsClassName="" />
                  </span>
                )}
                <span className="flex h-24 items-end" aria-hidden>
                  <span
                    className={`block w-6 rounded-t-md transition-colors ${b.selected ? "bg-brand" : "bg-accent-soft group-hover:bg-line"}`}
                    style={{ height: `${Math.max(4, Math.round((b.cents / max) * 100))}%` }}
                  />
                </span>
                <span className={`whitespace-nowrap text-[11px] font-medium uppercase ${b.selected ? "text-ink" : "text-ink-3"}`} aria-hidden>
                  {b.short}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

// ---------- Detalhe da compra ----------

/**
 * Linha tocável da lista: abre uma folha de baixo para cima com o detalhe da compra
 * (o conteúdo e os formulários vêm prontos do servidor). Fecha depois de salvar.
 */
export function TxSheetRow({ title, summary, detail }: { title: string; summary: React.ReactNode; detail: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  // O conteúdo só entra na página com a folha aberta: listas longas ficam leves no celular.
  const [open, setOpen] = useState(false);
  const close = () => ref.current?.close();
  const press = (e: React.MouseEvent<HTMLButtonElement>) => {
    // No modo "Selecionar", tocar na linha marca a compra.
    const box = e.currentTarget.closest("[data-selecting]") && e.currentTarget.closest("li")?.querySelector<HTMLInputElement>(".bulk-box");
    if (box) return box.click();
    setOpen(true);
    ref.current?.showModal();
  };

  return (
    <>
      <button
        type="button"
        onClick={press}
        aria-haspopup="dialog"
        aria-label={`Detalhes de ${title}`}
        className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left"
      >
        {summary}
      </button>
      <dialog
        ref={ref}
        aria-label={title}
        onClick={(e) => {
          if (e.target === ref.current) close();
        }}
        onClose={() => setOpen(false)}
        onSubmit={() => requestAnimationFrame(close)}
        className="fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[88svh] w-full max-w-md overflow-y-auto overflow-x-hidden overscroll-contain rounded-t-xl bg-surface p-0 text-ink shadow-[0_-12px_40px_-12px_rgb(18_20_18/0.35)] backdrop:bg-ink/40"
      >
        <div className="relative space-y-5 p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
          <button
            type="button"
            onClick={close}
            aria-label="Fechar"
            className="absolute right-3 top-3 flex size-10 items-center justify-center rounded-lg text-ink-3 hover:bg-muted hover:text-ink"
          >
            <X className="size-5" strokeWidth={1.75} aria-hidden />
          </button>
          {open && detail}
        </div>
      </dialog>
    </>
  );
}

// ---------- Ações fixas no rodapé ----------

export type CsvRow = { date: string; description: string; category: string; card: string; installment: string; owners: string; cents: number };

const csvCell = (v: string) => (/[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const csvMoney = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/** CSV para Excel em pt-BR: separador ";", vírgula decimal e BOM (acentos certos). */
function downloadCsv(rows: CsvRow[], filename: string) {
  const header = ["Data", "Descrição", "Categoria", "Cartão", "Parcela", "Quem", "Valor"];
  const lines = rows.map((r) =>
    [r.date, r.description, r.category, r.card, r.installment, r.owners, csvMoney(r.cents)].map(csvCell).join(";"),
  );
  const blob = new Blob(["﻿" + [header.join(";"), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "Marcar como paga" e "Exportar", lado a lado, acima da lista de compras. */
export function BillActions({ payForm, rows, filename }: { payForm?: React.ReactNode; rows: CsvRow[]; filename: string }) {
  return (
    <div className={`grid gap-2 ${payForm ? "grid-cols-[1.4fr_1fr]" : "grid-cols-1"}`}>
      {payForm}
      <button
        type="button"
        onClick={() => downloadCsv(rows, filename)}
        disabled={rows.length === 0}
        className="btn min-h-13 whitespace-nowrap rounded-[10px] px-4 text-[15px]"
      >
        <Download className="size-[18px]" strokeWidth={1.75} aria-hidden />
        Exportar
      </button>
    </div>
  );
}
