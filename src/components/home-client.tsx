"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Eye, EyeOff, X } from "lucide-react";
import { HIDE_KEY } from "@/lib/hide-values";

/** Todos os olhos da tela (topo e cartões) leem o mesmo atributo do <html>. */
function subscribeHidden(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-hide-values"] });
  return () => obs.disconnect();
}

/** Olho que oculta/mostra todos os valores marcados como sensíveis (<Money sensitive>). */
export function HideValuesToggle({ className = "", tone = "dark" }: { className?: string; tone?: "dark" | "light" }) {
  const hidden = useSyncExternalStore(
    subscribeHidden,
    () => document.documentElement.hasAttribute("data-hide-values"),
    () => false,
  );

  const toggle = () => {
    const next = !hidden;
    document.documentElement.toggleAttribute("data-hide-values", next);
    try {
      localStorage.setItem(HIDE_KEY, next ? "1" : "0");
    } catch {}
  };

  const Icon = hidden ? EyeOff : Eye;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={hidden}
      aria-label={hidden ? "Mostrar valores" : "Ocultar valores"}
      className={`flex size-9 items-center justify-center rounded-lg transition-colors ${
        tone === "light" ? "text-white/80 hover:bg-white/15 hover:text-white" : "text-ink-2 hover:bg-surface hover:text-ink"
      } ${className}`}
    >
      <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
    </button>
  );
}

/** Card que a pessoa pode fechar no "X"; fica fechado neste aparelho (por id). */
export function Dismissible({ id, children }: { id: string; children: React.ReactNode }) {
  const key = `prumo:dismissed:${id}`;
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem(key) === "1") setOpen(false);
    } catch {}
  }, [key]);
  if (!open) return null;
  return (
    <div className="relative">
      {children}
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          try {
            localStorage.setItem(key, "1");
          } catch {}
        }}
        aria-label="Fechar"
        className="absolute right-2.5 top-2.5 flex size-8 items-center justify-center rounded-lg text-ink-3 hover:bg-muted hover:text-ink"
      >
        <X className="size-4" strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  );
}
