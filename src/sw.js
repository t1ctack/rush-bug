// Modelo: o vite.config.ts preenche a versão e a lista de arquivos ao gerar o jogo.
const CAIXA = 'rushbug-__VERSAO__', ARQUIVOS = __ARQUIVOS__;

self.addEventListener('install', (ev) => { ev.waitUntil(caches.open(CAIXA).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (ev) => {
  ev.waitUntil(caches.keys().then((l) => Promise.all(l.filter((n) => n.startsWith('rushbug-') && n !== CAIXA).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (ev) => {
  const url = new URL(ev.request.url);
  // Login, ranking e o que não é do jogo seguem direto para a rede.
  if (ev.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/__/')) return;
  // A página vem da rede quando dá, para atualizar logo. O resto tem nome único e pode sair da caixa.
  if (ev.request.mode === 'navigate') ev.respondWith(fetch(ev.request).catch(() => caches.match('./')));
  else ev.respondWith(caches.match(ev.request).then((r) => r || fetch(ev.request)));
});
