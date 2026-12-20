// オフライン対応。初回読込で全ファイルをキャッシュし、以後は通信がなくても起動できる。
// PRECACHE と VERSION は tools/build_sw.mjs が生成する。
const VERSION = '6c2736d0abbc';
const PRECACHE = [
  "./",
  "index.html",
  "styles.css",
  "manifest.webmanifest",
  "src/data/actions.js",
  "src/data/birthplaceRules.js",
  "src/data/contracts.js",
  "src/data/countries.js",
  "src/data/deathCauses.js",
  "src/data/education.js",
  "src/data/events.js",
  "src/data/eventsList.js",
  "src/data/hobbyEvents.js",
  "src/data/jobCategories.js",
  "src/data/jobs.js",
  "src/data/jobsList.js",
  "src/data/jpBirths.js",
  "src/data/jpList.js",
  "src/data/kidsList.js",
  "src/data/partnerEvents.js",
  "src/data/qualifications.js",
  "src/data/relationships.js",
  "src/data/results.js",
  "src/data/routineRules.js",
  "src/data/schoolLife.js",
  "src/data/timelineTypes.js",
  "src/data/travel.js",
  "src/data/world.js",
  "src/data/worldList.js",
  "src/engine/autobio.js",
  "src/engine/birth.js",
  "src/engine/birthplace.js",
  "src/engine/career.js",
  "src/engine/childhood.js",
  "src/engine/conditions.js",
  "src/engine/contracts.js",
  "src/engine/effects.js",
  "src/engine/finance.js",
  "src/engine/game.js",
  "src/engine/mortality.js",
  "src/engine/partnerEvents.js",
  "src/engine/quals.js",
  "src/engine/relations.js",
  "src/engine/rng.js",
  "src/engine/romance.js",
  "src/engine/routine.js",
  "src/engine/save.js",
  "src/engine/school.js",
  "src/engine/state.js",
  "src/engine/travel.js",
  "src/engine/util.js",
  "src/ui/app.js",
  "src/ui/storage.js",
  "src/ui/views.js",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png"
];
const CACHE = `jinsei-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('jinsei-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('./') : Response.error()));
    }),
  );
});
