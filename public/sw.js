const CACHE_NAME = "pdv-max-shell-v3";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(["/manifest.json"]).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Nunca interceptar chamadas /api/* (tratadas pelo fallback IndexedDB no /pdv)
  if (url.pathname.startsWith("/api/")) return;

  // Navegação de páginas (ex: /pdv)
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // Só guarda em cache respostas 200 limpas (nunca redirects 307/302)
          if (res && res.status === 200 && res.type === "basic" && !res.redirected) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(url.pathname, clone));
          }
          return res;
        })
        .catch(async () => {
          const cached =
            (await caches.match(req)) ||
            (await caches.match(url.pathname)) ||
            (await caches.match("/pdv"));
          if (cached) return cached;
          return new Response(
            "<!doctype html><html lang='pt-BR'><body style='font-family:sans-serif;padding:24px'><h2>PDV MAX — Sem conexão</h2><p>Abra o PDV uma vez com internet para salvar o cache offline, depois recarregue.</p></body></html>",
            { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
          );
        })
    );
    return;
  }

  // Assets estáticos (JS, CSS, fontes, ícones)
  if (url.pathname.startsWith("/_next/static/") || url.pathname === "/manifest.json") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic" && !res.redirected) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          return cached || new Response("", { status: 503 });
        })
    );
  }
});
