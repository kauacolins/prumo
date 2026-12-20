/*
 * Service worker do Prumo.
 * - Arquivos estáticos com hash (/_next/static, ícones): cache primeiro, são imutáveis.
 * - Páginas: sempre da rede (os dados são financeiros e mudam); sem rede, mostra a tela "Sem conexão".
 * Nenhuma página com dados do usuário é guardada no aparelho.
 *
 * Ao mudar este arquivo, suba VERSION: o app mostra "Atualização disponível" em Ajustes > Conta.
 */
const VERSION = "2";
const STATIC_CACHE = `prumo-static-v${VERSION}`;
const PRECACHE = ["/icons/192.png", "/icons/512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("prumo-") && k !== STATIC_CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

// O app pede para a versão nova assumir quando a pessoa toca em "Atualizar".
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => offlinePage()));
  }
});

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

function offlinePage() {
  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#f3f2f0"><title>Sem conexão · Prumo</title>
<style>
  body{margin:0;min-height:100svh;display:flex;align-items:center;justify-content:center;background:#f3f2f0;color:#121412;
    font:16px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px;box-sizing:border-box;text-align:center}
  .logo{width:56px;height:56px;border-radius:16px;background:linear-gradient(135deg,#043d20,#0b6b3a);color:#fff;font-weight:800;font-size:28px;
    display:flex;align-items:center;justify-content:center;margin:0 auto 20px}
  h1{font-size:22px;margin:0 0 6px}p{color:#62655f;margin:0 0 24px;max-width:300px}
  button{border:0;border-radius:14px;background:#043d20;color:#fff;font:600 15px system-ui,sans-serif;padding:16px 24px;width:100%;max-width:320px}
</style></head>
<body><main><div class="logo">P</div><h1>Sem conexão</h1>
<p>O Prumo precisa de internet para mostrar os gastos atualizados. Confira a conexão e tente de novo.</p>
<button onclick="location.reload()">Tentar de novo</button></main>
<script>addEventListener("online",()=>location.reload())</script></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
