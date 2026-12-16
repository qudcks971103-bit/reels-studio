/* 몬스터 포획왕 — Service Worker (V1.4.7)
   고정 주소(https://qudcks971103-bit.github.io/reels-studio/monster-king/) 하나로
   홈 화면에 추가한 앱이 항상 최신 빌드를 받도록 한다.

   · document/html/js/css/json : Network-First (항상 서버 확인, 실패 시 캐시)
   · 이미지·사운드             : Stale-While-Revalidate (즉시 표시 후 백그라운드 갱신)
   · activate 때 이전 버전 캐시 전부 삭제 + clients.claim()
*/
const VER = '1.4.7';
const CACHE = 'mk-' + VER;

self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.indexOf('mk-') === 0 && k !== CACHE).map((k) => caches.delete(k))
      );
    } catch (err) { }
    await self.clients.claim();
  })());
});

function isDoc(req, url) {
  return req.mode === 'navigate'
    || url.pathname.endsWith('/')
    || /\.(html|js|css|json)$/i.test(url.pathname);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;

  if (isDoc(req, url)) {
    e.respondWith((async () => {
      try {
        const r = await fetch(req, { cache: 'no-store' });
        if (r && r.ok) {
          const c = await caches.open(CACHE);
          c.put(req, r.clone()).catch(() => { });
        }
        return r;
      } catch (err) {
        const hit = await caches.match(req, { ignoreSearch: true });
        return hit || Response.error();
      }
    })());
    return;
  }

  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req);
    const net = fetch(req).then((r) => {
      if (r && r.ok) c.put(req, r.clone()).catch(() => { });
      return r;
    }).catch(() => null);
    return hit || (await net) || Response.error();
  })());
});
