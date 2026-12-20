"use client";

import { useEffect, useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";

/**
 * Estado do PWA compartilhado entre a raiz do app e a aba Conta de Ajustes:
 * registro do service worker, convite de instalação (Android/desktop), atualização
 * pendente e conexão. O convite de instalação chega cedo, então é capturado aqui na raiz.
 */

type InstallPromptEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type PwaState = {
  canInstall: boolean;
  updateReady: boolean;
  standalone: boolean;
  online: boolean;
  ios: boolean;
  swActive: boolean;
};

const SERVER_STATE: PwaState = {
  canInstall: false,
  updateReady: false,
  standalone: false,
  online: true,
  ios: false,
  swActive: false,
};

let state = SERVER_STATE;
let installEvent: InstallPromptEvent | null = null;
let waitingWorker: ServiceWorker | null = null;
let updateRequested = false;
let started = false;
const listeners = new Set<() => void>();

function set(patch: Partial<PwaState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function watchRegistration(reg: ServiceWorkerRegistration) {
  set({ swActive: true });
  const markWaiting = (worker: ServiceWorker | null) => {
    // Sem controlador é a primeira instalação, não uma atualização.
    if (worker && navigator.serviceWorker.controller) {
      waitingWorker = worker;
      set({ updateReady: true });
    }
  };
  markWaiting(reg.waiting);
  reg.addEventListener("updatefound", () => {
    const worker = reg.installing;
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed") markWaiting(worker);
    });
  });
}

function start() {
  if (started) return;
  started = true;

  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  set({ standalone: isStandalone(), online: navigator.onLine, ios });

  window.matchMedia("(display-mode: standalone)").addEventListener("change", () => set({ standalone: isStandalone() }));
  window.addEventListener("online", () => set({ online: true }));
  window.addEventListener("offline", () => set({ online: false }));
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e as InstallPromptEvent;
    set({ canInstall: true });
  });
  window.addEventListener("appinstalled", () => {
    installEvent = null;
    set({ canInstall: false, standalone: true });
  });

  // Em desenvolvimento o cache atrapalha o recarregamento do Next: só em produção.
  if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
    navigator.serviceWorker.register("/sw.js").then(watchRegistration).catch(() => {});
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (updateRequested) window.location.reload();
    });
  }
}

export function usePwa() {
  return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
}

export async function promptInstall() {
  if (!installEvent) return false;
  await installEvent.prompt();
  const { outcome } = await installEvent.userChoice;
  installEvent = null;
  set({ canInstall: false });
  return outcome === "accepted";
}

/** Procura uma versão nova do service worker. Retorna true se há uma esperando. */
export async function checkForUpdate() {
  if (!("serviceWorker" in navigator)) return false;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return false;
  await reg.update();
  // Dá um instante para o "updatefound" chegar.
  await new Promise((r) => setTimeout(r, 1200));
  return state.updateReady;
}

export function applyUpdate() {
  if (!waitingWorker) return window.location.reload();
  updateRequested = true;
  waitingWorker.postMessage({ type: "SKIP_WAITING" });
}

/** Apaga os arquivos guardados pelo app e recarrega (resolve tela travada em versão antiga). */
export async function clearAppCache() {
  if ("caches" in window) {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
  }
  window.location.reload();
}

/** Fica na raiz do app: liga o PWA e avisa quando a internet cai. */
export function PwaRoot() {
  useEffect(start, []);
  const { online } = usePwa();
  if (online) return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)]"
    >
      <span className="flex items-center gap-2 rounded-lg bg-ink px-3 py-2 text-xs font-medium text-white shadow-lg">
        <WifiOff className="size-3.5" strokeWidth={2} aria-hidden /> Sem conexão
      </span>
    </div>
  );
}
