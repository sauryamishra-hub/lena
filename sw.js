// Keeps the app shell available so it opens fast; conversations still need internet.
const CACHE = "lena-v2.8.0";
const SHELL = ["./", "index.html", "vocab.js", "dict.js", "stories.js", "lena-home.jpg", "lena-blink.webp", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" }))))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k.startsWith("lena-v")).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  // Pages and code are checked with the server every time: GitHub Pages lets browsers reuse them for 10 minutes,
  // which kept phones on the old version. Unchanged files come back as a quick "not modified".
  const fresh = e.request.mode === "navigate" || /\.(html|js|json|webmanifest)$/.test(u.pathname) || u.pathname.endsWith("/");
  const req = fresh ? new Request(e.request.url, { cache: "no-cache", credentials: "same-origin" }) : e.request;
  e.respondWith(fetch(req).then(r => { if (r.status === 200) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {}); } return r; }).catch(() => caches.match(e.request)));
});
