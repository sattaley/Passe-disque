/* Garde l'appli disponible hors connexion (la musique, elle, demande internet). */
const CACHE = "passe-disque-12";
const FICHIERS = ["./", "index.html", "core.js", "app.js", "qrcode.js", "manifest.webmanifest", "icone-192.png", "icone-512.png",
  "img/accueil.webp", "img/enceinte.webp", "img/g_enceinte.webp", "img/vinyle.webp", "img/g_vinyle.webp", "img/platine.webp", "img/g_platine.webp", "img/console.webp", "img/g_console.webp", "img/volume.webp", "img/g_volume.webp", "img/lampes.webp", "img/g_lampes.webp", "img/guitare.webp", "img/g_guitare.webp", "img/piano.webp", "img/g_piano.webp"];

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((n) => n.startsWith("passe-disque-") && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));

// Réseau d'abord : une mise à jour en ligne arrive tout de suite. Cache si pas de réseau.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: "no-cache" }) // revérifie toujours : jamais une vieille page avec un nouveau code
      .then((r) => {
        if (r.ok && !new URL(e.request.url).search) { const copie = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copie))); }
        return r;
      })
      .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error())
  );
});
