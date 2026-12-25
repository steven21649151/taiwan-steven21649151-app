// Service Worker
// - app shell: cache-first
// - data/*.json: stale-while-revalidate
// - version.json: 永遠 network（不要快取自己的版本旗標）
//
// ⚠️ 更版紀律：只要動到 SHELL_ASSETS 清單裡的任一檔案，
// 就把 APP_VERSION 的尾碼 +1。這是 GitHub Pages 上線後，
// 唯一會讓瀏覽器重跑 install、重抓資源的觸發點——沒 bump 就會拿舊快取。
// 新增或替換 photos/ 裡的照片也要 bump APP_VERSION，舊照片才會被換掉。

const APP_VERSION = '1.3.0';
const CACHE_SHELL = `tw3d-shell-v${APP_VERSION}`;
const CACHE_DATA = `tw3d-data-v${APP_VERSION}`;

// 相對於 sw.js 的資源清單。任何一個載不到不會擋 install。
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/fonts.css',
  './css/tokens.css',
  './css/base.css',
  './css/components.css',
  './css/notebook.css',
  './css/kinds.css',
  './css/serif.css',
  './css/pano.css',
  './css/motion.css',
  './css/toys.css',
  './css/play.css',
  './css/rest.css',
  './js/app.js',
  './js/router.js',
  './js/lib/md.js',
  './js/lib/maps.js',
  './js/lib/fmt.js',
  './js/lib/nowitem.js',
  './js/lib/db.js',
  './js/lib/weather.js',
  './js/lib/theme.js',
  './js/lib/zip.js',
  './js/lib/plan.js',
  './js/lib/ledger_chart.js',
  './js/lib/journal_capture.js',
  './js/lib/exif.js',
  './js/lib/overlay.js',
  './js/lib/collage.js',
  './js/lib/ui.js',
  './js/lib/store.js',
  './js/lib/budget.js',
  './js/lib/icons.js',
  './js/lib/nobreak.js',
  './js/lib/art.js',
  './js/lib/fx.js',
  './js/lib/emaki.js',
  './js/lib/turn.js',
  './js/lib/panorama.js',
  './js/lib/reveal.js',
  './js/lib/scene.js',
  './js/lib/shake.js',
  './js/lib/sky.js',
  './js/lib/opening.js',
  './js/lib/toys.js',
  './js/lib/stamps.js',
  './js/lib/omikuji.js',
  './js/views/itinerary.js',
  './js/views/spot.js',
  './js/views/story.js',
  './js/views/tools.js',
  './js/views/guide.js',
  './js/views/tips.js',
  './js/views/packing.js',
  './js/views/rest.js',
  './js/views/ledger.js',
  './js/views/stats.js',
  './js/lib/ledger_io.js',
  './js/lib/cash_wallet.js',
  './js/lib/ledger_sheet.js',
  './js/views/journal.js',
  './js/views/journal_detail.js',
  './js/views/share_sheet.js',
  './js/views/overlay_editor.js',
  './js/views/collage_editor.js',
  './js/views/settings.js',
  './js/views/sos.js',
  './js/views/tickets.js',
  './js/views/stamps.js',
  './icons/shortcut-ledger-96.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './fonts/wenkai-tc-400-core.woff2',
  './fonts/wenkai-tc-700-core.woff2',
  './fonts/wenkai-tc-400-ext.woff2',
  './fonts/wenkai-tc-700-ext.woff2',
  './fonts/noto-sans-tc-400.woff2',
  './fonts/noto-sans-tc-700.woff2',
  './fonts/noto-sans-jp-400.woff2',
  './fonts/noto-sans-jp-700.woff2',
  './fonts/outfit-500.woff2',
  './fonts/outfit-600.woff2',
  './fonts/outfit-700.woff2',
  './fonts/noto-serif-tc-600.woff2',
  './fonts/noto-serif-tc-700.woff2',
];

// 資料檔：install 時先放進 data 快取（含雨天版），離線時兩個版本都能切換、正常顯示
const DATA_ASSETS = [
  './data/spots.json', './data/days.json', './data/days_rain.json', './data/tips.json',
  './data/packing.json', './data/guides.json', './data/rest.json',
];

// 只有 App 點下「更新條」才 skipWaiting；install 裡不放無條件版本。
self.addEventListener('message', (e) => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_SHELL);
    await Promise.all(SHELL_ASSETS.map(async (url) => {
      try { await cache.add(new Request(url, { cache: 'reload' })); }
      catch (e) { /* photos/icons 可能缺，忽略 */ }
    }));

    // 資料檔：各自 try/catch，缺檔不擋 install
    const dataCache = await caches.open(CACHE_DATA);
    await Promise.all(DATA_ASSETS.map(async (url) => {
      try { await dataCache.add(new Request(url, { cache: 'reload' })); }
      catch (e) { /* 缺檔就跳過 */ }
    }));

    // 景點照片：照 spots.json 的 id 逐張預存，缺圖或讀不到清單都只跳過
    try {
      const res = await fetch(new Request('./data/spots.json', { cache: 'reload' }));
      const ids = (await res.json()).spots.filter(s => s.hasPhoto).map(s => s.id);
      await Promise.all(ids.map(async (id) => {
        try { await cache.add(new Request(`./photos/${id}.jpg`, { cache: 'reload' })); }
        catch (e) { /* 缺圖就跳過 */ }
      }));
    } catch (e) { /* spots.json 讀不到，只跳過照片 */ }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // 只清「這個 App 自己的」舊快取。同一個網站可能還有別的行程 App，它們的快取不能動。
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(k => k.startsWith('tw3d-') && k !== CACHE_SHELL && k !== CACHE_DATA)
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // 只處理同源
  if (url.origin !== self.location.origin) return;

  // version.json：不快取
  if (url.pathname.endsWith('/version.json')) return;

  // data/*.json：stale-while-revalidate
  if (url.pathname.includes('/data/') && url.pathname.endsWith('.json')) {
    event.respondWith(staleWhileRevalidate(req, CACHE_DATA));
    return;
  }

  // 其他同源資源：cache-first
  event.respondWith(cacheFirst(req, CACHE_SHELL));
});

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (e) {
    // 離線且沒快取。導覽請求就回 index.html（SPA 保底）
    if (req.mode === 'navigate') {
      const shell = await cache.match('./index.html');
      if (shell) return shell;
    }
    throw e;
  }
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const fetchPromise = fetch(req).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  return hit || (await fetchPromise) || new Response('offline', { status: 503 });
}
