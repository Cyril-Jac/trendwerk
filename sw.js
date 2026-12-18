// Service Worker von Trendwerk: Hülle (HTML, Skripte, Stil, Schriften) für unterwegs zwischenspeichern.
// VERSION und ?v= setzt werkzeug/version.mjs beim Bauen aus dem Inhalt (nicht von Hand ändern).
// Daten kommen nie aus diesem Speicher (die App hält den letzten Stand selbst und zeigt sein Alter).
const VERSION = "trendwerk-da4476cdad";
const HUELLE = [
  "./", "index.html", "manifest.webmanifest", "styles/app.css?v=da4476cdad", "app/main.js?v=da4476cdad",
  "vendor/supabase.js", "vendor/preact/preact.module.js", "vendor/preact/hooks.module.js", "vendor/preact/jsxRuntime.module.js",
  "fonts/newsreader-opsz.woff2", "fonts/plex-sans-400.woff2", "fonts/plex-sans-500.woff2", "fonts/plex-sans-600.woff2",
  "icons/icon-192.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(HUELLE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== VERSION).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;   // Supabase und Fremdes nie aus dem Speicher
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).then((r) => { caches.open(VERSION).then((c) => c.put("index.html", r.clone())); return r; })
      .catch(() => caches.match("index.html")));
    return;
  }
  e.respondWith(caches.match(e.request).then((t) => t || fetch(e.request).then((r) => {
    if (r.ok && /\/(app|styles|fonts|vendor|icons)\//.test(url.pathname)) { const k = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, k)); }
    return r;
  })));
});
