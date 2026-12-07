/* Service Worker Trendwerk: App-Hülle offline, zuerst Netz (damit neue Versionen sofort da sind). Daten aus Supabase nie im Cache. */
const VERSION = "trendwerk-2.0.0";
const HUELLE = ["./", "index.html", "tw.css?v=1.0.0", "tw-basis.js?v=1.0.0", "tw-app.js?v=1.0.0", "vendor/supabase.js", "manifest.webmanifest",
  "icons/icon-192.png", "icons/apple-touch-icon.png",
  "app/module/rahmen.css?v=1.3.0", "app/module/rahmen.js?v=1.3.0", "app/module/registry.json?v=1.3.0",
  "ui/schale.css?v=2.0.0", "ui/schale.js?v=2.0.0"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(HUELLE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // Supabase und Schriften nie cachen
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const k = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, k)); } return r; })
    .catch(() => caches.match(e.request).then((r) => r || caches.match("index.html"))));
});
