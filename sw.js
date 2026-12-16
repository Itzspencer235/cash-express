/* Cash Express service worker: works offline, never caches live rates or logins */
const V = "cx-v37";
const SHELL = ["./", "index.html", "agent.js", "manifest.webmanifest", "agent.webmanifest", "agent/",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
  "img/rwf-5000-stack.webp", "img/rwf-2000.webp", "img/rwf-2000-flat.webp",
  "img/rwf-1000.webp", "img/rwf-500.webp", "img/xaf-1000.webp"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET") return;
  // live data (Supabase, bank rate) always goes to the network
  if (/supabase\.co$|frankfurter\.dev$/.test(u.hostname)) return;
  // the page itself: network first so updates show at once, cache when offline
  if (r.mode === "navigate") {
    // keyed by address so the agent page (/agent/) and the public page never overwrite each other
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })
      .catch(() => caches.match(r).then(hit => hit || caches.match(u.pathname.startsWith("/agent") ? "/agent/" : "index.html"))));
    return;
  }
  // images, fonts, scripts: cache first, then network
  e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => {
    if (res.ok && (u.origin === location.origin || /fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(u.hostname)))
      { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); }
    return res;
  })));
});
