// hash router：#/…  →  { view, params }  →  view module render 到 #outlet
// 附帶「回上一頁停在原位」的捲動記憶。換一天的動畫在 lib/emaki.js，換頁的動畫在 lib/turn.js。

import { render as renderItinerary } from './views/itinerary.js';
import { takePage } from './lib/emaki.js';
import { turnPage, endTurn } from './lib/turn.js';
import { settleIcons } from './lib/icons.js';

// 行程頁一定會用到，直接載；其他頁第一次打開才載（開 App 之後空檔會先載好，所以點下去不用等）
const VIEWS = {
  home:    renderItinerary,
  day:     renderItinerary,
  spot:    () => import('./views/spot.js'),
  story:   () => import('./views/story.js'),
  guide:   () => import('./views/guide.js'),
  tools:   () => import('./views/tools.js'),
  toolsub: () => import('./views/tools.js'),
  tips:    () => import('./views/tips.js'),
  packing: () => import('./views/packing.js'),
  rest:    () => import('./views/rest.js'),
  ledger:  () => import('./views/ledger.js'),
  stats:   () => import('./views/stats.js'),
  journal: () => import('./views/journal.js'),
  settings: () => import('./views/settings.js'),
  sos:     () => import('./views/sos.js'),
  tickets: () => import('./views/tickets.js'),
  stamps:  () => import('./views/stamps.js'),
};
async function viewOf(name) {
  const v = VIEWS[name] || VIEWS.home;
  return v === renderItinerary ? v : (await v()).render;
}
const idle = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 4000 }) : (fn) => setTimeout(fn, 600);
function preloadViews() {
  const rest = ['spot', 'tools', 'ledger', 'packing', 'rest', 'tickets', 'tips', 'stats', 'journal', 'settings', 'sos', 'guide', 'story', 'stamps'];
  const next = () => {
    const name = rest.shift();
    if (name) VIEWS[name]().catch(() => {}).then(() => idle(next));
  };
  setTimeout(() => idle(next), 1500);
}

const TOOL_VIEWS = {
  tips: 'tips',
  packing: 'packing',
  rest: 'rest',
  ledger: 'ledger',
  stats:  'stats',
  journal: 'journal',
  settings: 'settings',
  sos:     'sos',
  tickets: 'tickets',
  stamps:  'stamps',
};

export function parseHash(hash) {
  const raw = (hash || '').replace(/^#/, '').replace(/^\/+/, '');
  if (!raw) return { view: 'home', params: {} };

  // 拆掉 query
  const [path, queryStr] = raw.split('?');
  const query = {};
  if (queryStr) {
    for (const kv of queryStr.split('&')) {
      if (!kv) continue;
      const [k, v = ''] = kv.split('=');
      query[decodeURIComponent(k)] = decodeURIComponent(v);
    }
  }

  const parts = path.split('/').filter(Boolean);
  const [head, a] = parts;

  if (head === 'day')   return { view: 'day',   params: { n: Number(a) || 1, query } };
  if (head === 'spot')  return { view: 'spot',  params: { id: a, query } };
  if (head === 'story') return { view: 'story', params: { id: a, query } };
  if (head === 'guide') return { view: 'guide', params: { id: a, query } };
  if (head === 'tools') {
    if (a && TOOL_VIEWS[a]) return { view: TOOL_VIEWS[a], params: { query } };
    return { view: a ? 'toolsub' : 'tools', params: { sub: a || null, query } };
  }
  return { view: 'home', params: {} };
}

// 自己管捲動，不要讓瀏覽器插手
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

const scrollMemory = new Map();   // hash → scrollY
let lastHash = location.hash || '#/';   // 畫面上現在是哪一頁
let prevHash = null;              // 上一頁的 hash（給返回鍵決定要回哪）
let booted = false;               // 第一頁放上去之後才開始記捲動位置

function normalizeHash(h) { return h || '#/'; }

// 給 view 用：拿到「進到這頁之前的那個 hash」——比 backTo 精準
export function getPrevHash() { return prevHash; }

const isDayRoute = (r) => r.view === 'home' || r.view === 'day';

export function initRouter(ctx) {
  let outlet = document.getElementById('outlet');
  const hero = document.getElementById('hero');
  const topbar = document.querySelector('.topbar');
  let turn = 0;                   // 第幾次換頁。最後點哪裡就到哪裡，只有最新的這一次可以動畫面
  let reading = false;            // 正在畫的那一頁還在讀照片、記帳

  async function run() {
    const me = ++turn;
    const currentHash = normalizeHash(location.hash);
    const route = parseHash(location.hash);
    let view = null, failed = null;
    try { view = await viewOf(route.view); } catch (e) { failed = e; }
    if (me !== turn) return;                    // 載入途中又點了別頁，讓後面那次來畫
    endTurn();                                  // 上一次換頁的動畫還沒播完：直接到底
    if (reading) leaveBehind();

    // 離開這頁之前把位置記下來（剛開 App 還沒有「上一頁」，不記，
    // 否則打開的那一頁會被當成「返回」，不會自動捲到正在進行的卡）
    const first = !booted;
    if (!first) scrollMemory.set(lastHash, window.scrollY);

    const prevRoute = parseHash(lastHash);
    const dayToDay = !first && isDayRoute(prevRoute) && isDayRoute(route) && currentHash !== lastHash;

    // 從 tabbar 切換日期算「換頁」，不是「返回」→ 清目標記錄
    if (dayToDay) scrollMemory.delete(currentHash);

    if (currentHash !== lastHash) prevHash = lastHash;

    const restored = scrollMemory.has(currentHash);

    // 換一天：停在原本的高度（頁首已經捲走就讓新的一天從分頁列下面開始），不用每次都捲回最上面
    const y = dayToDay ? Math.min(window.scrollY, stuckY()) : restored ? scrollMemory.get(currentHash) : 0;

    // 畫這一頁。shown：內容放上去了（false＝還沒放就又點了別頁）；done：後面的照片、記帳也讀完了
    const paint = () => {
      if (me !== turn) return { shown: Promise.resolve(false), done: Promise.resolve() };
      const root = outlet;
      let tell, at = null;
      const shown = new Promise(res => { tell = res; });
      const place = () => {
        if (at != null && Math.abs(window.scrollY - at) > 1) return;      // 等資料的時候自己捲過了，就不要再搬
        window.scrollTo({ top: y, behavior: 'instant' });
        at = window.scrollY;
      };
      // 內容放上去的那一刻，頁首、分頁、捲動位置一起換好
      const show = () => {
        seen.disconnect();
        if (me !== turn) { tell(false); return; }
        if (at != null) return;
        booted = true;
        lastHash = currentHash;
        if (hero) hero.hidden = !isDayRoute(route);
        document.body.classList.toggle('script-open', route.view === 'script');   // 提詞頁：藏掉 tabbar 與 hero
        updateTabbar(route);
        settleIcons();
        place();
        tell(true);
      };
      const seen = new MutationObserver(show);
      seen.observe(root, { childList: true });
      const done = (async () => {
        reading = true;
        try {
          if (failed) throw failed;
          await view(root, route.params, ctx, { restored, page: isDayRoute(route) ? takePage() : null });
        } catch (e) {
          console.error(e);
          if (me === turn) root.innerHTML = `<div class="empty">畫面壞了：${e.message}</div>`;
        }
        show();
        if (me !== turn) return;
        reading = false;
        settleIcons();
        // 有些頁的內容晚一點才長高（照片、記帳），返回時再對一次位置。
        // 用 setTimeout 而不是 rAF：tab 在背景時 rAF 會被 throttle，但捲動位置仍要準確
        if (restored) { place(); setTimeout(place, 0); }
      })();
      return { shown, done };
    };

    if (first || dayToDay) await paint().done;
    else await turnPage({ from: prevRoute, to: route, back: restored }, paint);
    if (me === turn) window.dispatchEvent(new CustomEvent('routed', { detail: { route, prevRoute, first, dayToDay } }));
  }

  // 前一頁還在讀照片、記帳就點了別頁：不等它。畫面上的東西搬進新的 #outlet，舊的拿掉、
  // 留給它自己去畫，晚到的內容就不會蓋掉新的這一頁
  function leaveBehind() {
    const next = outlet.cloneNode(false);
    outlet.after(next);
    const move = next.moveBefore ? (el) => next.moveBefore(el, null) : (el) => next.append(el);      // moveBefore：搬的時候動畫不會重播
    [...outlet.childNodes].forEach(move);
    outlet.remove();
    outlet = next;
    reading = false;
  }

  // 頁首捲走、只剩分頁列黏在上面時的捲動位置
  function stuckY() {
    const bar = topbar.offsetHeight + (parseFloat(getComputedStyle(topbar).top) || 0);
    return Math.max(0, outlet.offsetTop - bar);
  }

  const draw = () => run().catch(e => console.error(e));
  window.addEventListener('hashchange', draw);
  draw();
  preloadViews();

  // 點目前這一頁的分頁／日期點：回到最上面
  document.querySelector('.topbar').addEventListener('click', (e) => {
    const a = e.target.closest('a[aria-current="page"]');
    if (!a || a.getAttribute('href') !== normalizeHash(location.hash)) return;
    e.preventDefault();
    const top = a.closest('#routeline') ? Math.min(window.scrollY, stuckY()) : 0;
    window.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
}

function updateTabbar(route) {
  const activeDay =
    route.view === 'day' ? route.params.n :
    route.view === 'home' ? (window.__currentDay || 1) :
    null;
  // 膠囊分頁：行程＝每日頁；休息站、記帳直接開原本的頁；其他小工具內頁算「小工具」
  const role =
    activeDay != null ? 'plan' :
    route.view === 'rest' ? 'rest' :
    route.view === 'ledger' ? 'ledger' :
    (route.view === 'tools' || route.view === 'toolsub'
      || route.view === 'tips'
      || route.view === 'packing' || route.view === 'stats'
      || route.view === 'journal' || route.view === 'settings'
      || route.view === 'sos' || route.view === 'tickets' || route.view === 'stamps') ? 'tools' : null;

  document.querySelectorAll('#tabbar a').forEach((a) => {
    a.removeAttribute('aria-current');
    if (a.dataset.role === role) a.setAttribute('aria-current', 'page');
    // 「行程」回到上次看的那一天（沒看過就交給首頁挑今天）
    if (a.dataset.role === 'plan') a.setAttribute('href', window.__currentDay ? `#/day/${window.__currentDay}` : '#/');
  });

  // 路線點只在行程頁出現
  const line = document.getElementById('routeline');
  if (line) line.hidden = activeDay == null;
  document.querySelectorAll('#routeline a').forEach((a) => {
    a.removeAttribute('aria-current');
    if (activeDay != null && Number(a.dataset.day) === activeDay) a.setAttribute('aria-current', 'page');
  });
}
