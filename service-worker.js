const CACHE_NAME = 'sp360:root:20261212-usability-1';

const APP_SHELL_URLS = [
  "/rolunk.html", "/En/about.html", "/360/about.js", "/360/icons/piacter.svg", "/360/icons/munkafigyelo.svg",
  "/360/icons/gipszkarton.svg", "/360/icons/burkolat.svg", "/360/icons/energia.svg", "/360/icons/tudastar.svg", "/360/icons/napi-asszisztens.svg", "/360/icons/ajanlat.svg", "/360/icons/kivitelezes.svg", "/360/icons/eszkozok.svg", "/360/icons/haz3d.svg", "/360/icons/naplo.svg",
  "/360/shell.js", "/360/shell.css", "/szakipiac-logo-promo.png", "/logo.png",
  "/360/checkout.js", "/360/pricing.js", "/360/premium-planner.js",
  '/',
  '/index.html',
  '/alkalmazasok.html',
  '/360/platform.css',
  '/360/catalog.json',
  '/360/config.js',
  '/360/common.js',
  '/360/local-mode.js',
  '/360/hub.js',
  '/360/vendor/supabase.js',
  '/360/vendor/tailwind.js',
  '/360/vendor/html2pdf.js',
  '/360/job-preferences-link.js',
  '/munkafigyelo.js',
  '/munkafigyelo-lezaras-gomb.js',
  '/szakipiac-360-tools.js',
  '/arakalkulator-pro.js',
  '/ajanlat-muhely.js',
  '/epulet-koltsegvetes.css',
  '/epulet-teteladatok.js',
  '/epulet-forrasolt-adatok.js',
  '/epulet-szamitas.js',
  '/epulet-gyorsajanlat-mag.js',
  '/epulet-adatfeltoltes.js',
  '/epulet-koltsegvetes.js',
  '/kalkulator.html',
  '/kivitelezes-pro.html',
  '/icon-192.png',
  '/icon-512.png',
  '/logo.png'
];

self.addEventListener('install', event => {

  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL_URLS).catch(() => undefined))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    const names = await caches.keys();
    await Promise.all(names.filter(name => (name.startsWith("sp360:root:") || name.startsWith("szakipiac-360-proplus-")) && name !== CACHE_NAME).map(name => caches.delete(name)));
  })());
});

self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch {
    payload = { body: event.data ? event.data.text() : 'Új munka érkezett.' };
  }

  const title = payload.title || 'SzakiPiac 360 Munkafigyelő';
  const options = {
    body: payload.body || 'Új munka vagy közbeszerzés érkezett.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: payload.tag || 'szakipiac-munkafigyelo',
    renotify: true,
    data: { url: payload.url || '/index.html#munkafigyelo' },
    actions: [{ action: 'open', title: 'Megnyitás' }]
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const destination = new URL(event.notification.data?.url || '/index.html#munkafigyelo', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) {
        await client.navigate(destination);
        return client.focus();
      }
    }
    return self.clients.openWindow(destination);
  })());
});

self.addEventListener('message', event => { if(event.data?.type === 'SP360_ACTIVATE') self.skipWaiting(); });

self.addEventListener('fetch', event => {
  if(event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if(url.origin !== self.location.origin || /^\/(gipszkarton|burkolat|energia|tudastar|ajanlat|kivitelezes|eszkozok|napi-asszisztens)\//.test(url.pathname)) return;
  if(['/fiokom.html','/admin360.html','/leiratkozas.html'].includes(url.pathname)) return;
  const networkFirst = event.request.mode === 'navigate' ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('/munkafigyelo.js') ||
    url.pathname.endsWith('/service-worker.js');

  if (networkFirst) {
    event.respondWith(fetch(event.request).catch(() => caches.open(CACHE_NAME).then(c => c.match(event.request, {ignoreSearch:true})).then(r => r || new Response('Ez az oldal offline nem érhető el.',{status:503}))));
    return;
  }

  event.respondWith(caches.open(CACHE_NAME).then(c => c.match(event.request,{ignoreSearch:true})).then(cached => cached || fetch(event.request)));
});
