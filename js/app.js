// 進入點：載五份資料 → 建 tabbar → 初始化 router → 依環境註冊 SW → 掛時間條

import { store } from './lib/store.js';
import { initRouter } from './router.js';
import { loadDayState } from './views/itinerary.js';
import { getPlan, applyPlan } from './lib/plan.js';
import { md } from './lib/fmt.js';
import { initTheme } from './lib/theme.js';
import { initFx } from './lib/fx.js';
import { initEmaki } from './lib/emaki.js';
import { initReveal } from './lib/reveal.js';
import { initScene } from './lib/scene.js';
import { initSky } from './lib/sky.js';
import { playOpening } from './lib/opening.js';
import { initToys } from './lib/toys.js';
import { initStamps } from './lib/stamps.js';
import { initOmikuji } from './lib/omikuji.js';
import { renderHeroTotal } from './lib/budget.js';
import { ic, watchIconize } from './lib/icons.js';

const DATA_FILES = ['spots', 'days', 'days_rain', 'tips', 'packing', 'guides', 'rest'];
const WEEKDAY_ZH = ['日', '一', '二', '三', '四', '五', '六'];

boot();

async function boot() {
  initTheme(); // 越早越好，避免亮到深色的閃爍
  initFx();    // 動態效果等級（關閉／低調／適中／華麗）
  playOpening();   // 華麗版的開場（每天第一次打開）；底下同時在載資料
  requestPersist();
  const outlet = document.getElementById('outlet');
  // 票券和記帳（IndexedDB）跟資料檔同時讀，第一頁就不用再等它
  const dayState = {};
  const dayStateReady = loadDayState(dayState);
  let data;
  try {
    data = await loadAllData();
  } catch (e) {
    ready();
    outlet.innerHTML = `<div class="empty">資料載入失敗：${e.message}<br><br>本機開啟時請用 <code>python -m http.server</code> 或 <code>serve.ps1</code>，別直接 file:// 開。</div>`;
    return;
  }

  const ctx = { data, firstDayState: dayStateReady.then(() => dayState) };
  window.__ctx = ctx;

  renderHeroTotal(ctx);
  buildTabbar(data.days);
  startNowClock(data.days);
  wireGlobalTipLinks(ctx);
  wireGlobalJournalButtons(ctx);
  window.addEventListener('routed', ready, { once: true });
  initEmaki(ctx);      // 換日（滑動、路線點）與頁首全景長卷
  initReveal(ctx);     // 卡片滑入、墨線、小旅人
  initRouter(ctx);
  initScene(ctx);      // 竹葉、雨
  initSky();           // 天色、傾斜視差（華麗版）
  initToys();          // 點得到的小插圖
  initStamps(ctx);     // 集章本
  initOmikuji(ctx);    // 今日好籤
  watchIconize(document.body);   // 舊頁面和資料裡殘留的 emoji 換成同一套 SVG 圖示
  registerSW();
}

// 第一頁畫好了：從這一刻起才顯示畫面（css/motion.css）
function ready() { document.documentElement.dataset.ready = ''; }

// storage persist：申請一次就好，被拒也不打擾使用者
async function requestPersist() {
  try {
    if (navigator.storage?.persist) {
      const already = await navigator.storage.persisted?.();
      if (!already) await navigator.storage.persist();
    }
  } catch {}
}

// 全域：任何 data-jrn-spot="<spotId>" 的按鈕，點下去跳「拍照／從相簿加入」選單
function wireGlobalJournalButtons(ctx) {
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-jrn-spot],[data-jrn-item]');
    if (!btn) return;
    e.preventDefault();
    const spotId = btn.getAttribute('data-jrn-spot');
    const itemId = btn.getAttribute('data-jrn-item') || null;   // 行程卡上的按鈕才有；沒景點的卡只有這個
    const dayN = Number(btn.getAttribute('data-jrn-day')) || null;
    const spot = spotId ? (ctx.data.spots || []).find(s => s.id === spotId) : null;
    const { openCapture } = await import('./lib/journal_capture.js');
    openCapture({ spot, dayN, itemId, data: ctx.data });
  });
}

// 全域：文件中任何 data-tip="<id>" 的元素，點一下跳到那條 tip 並自動展開
function wireGlobalTipLinks(_ctx) {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-tip]');
    if (!el) return;
    const id = el.getAttribute('data-tip');
    if (!id) return;
    e.preventDefault();
    location.hash = `#/tools/tips?highlight=${encodeURIComponent(id)}`;
  });
}

async function loadAllData() {
  const entries = await Promise.all(DATA_FILES.map(async (k) => {
    try {
      // index.html 一開始就先去拿了（跟程式同時下載）；沒拿到再自己拿一次
      const early = window.__early?.[k];
      const res = (early && await early.catch(() => null)) || await fetch(`./data/${k}.json`, { cache: 'no-cache' });
      if (!res.ok) {
        if (k === 'days_rain') return [k, null];
        throw new Error(`${k}.json ${res.status}`);
      }
      return [k, await res.json()];
    } catch (e) {
      if (k === 'days_rain') return [k, null];
      throw e;
    }
  }));
  const raw = Object.fromEntries(entries);
  // 行程版本：☀️ 一般版（預設）／🌧 雨天版。daysSunny／daysRain 兩份都展開好，days 是目前選的那一版
  const plan = getPlan();
  const daysSunny = raw.days.days || [];
  const daysRain = applyPlan(daysSunny, raw.days_rain, 'rain');
  const days = plan === 'rain' ? daysRain : daysSunny;
  const otherDays = plan === 'rain' ? daysSunny : daysRain;
  // 打包清單：有 plan 欄位的項目只在版本相符時顯示；沒有 plan 的永遠顯示
  const packingGroups = (raw.packing.groups || []).map(g => ({ ...g, items: (g.items || []).filter(it => !it.plan || it.plan === plan) }));
  return {
    spots: raw.spots.spots || [],
    days,
    daysSunny,
    daysRain,
    // 用 id 查名稱（記帳、票券）：先查目前版本，查不到再查另一版
    daysLookup: [...days, ...otherDays],
    plan,
    rainDayNums: (raw.days_rain?.days || []).map(d => d.n),
    tips:  raw.tips.tips || [],
    tipCategories: raw.tips.categories || [],
    rest: raw.rest,
    packingGroups,
    guides: raw.guides.guides || [],
    budget: raw.days.budget || null,
  };
}

// 膠囊分頁（行程／休息站／記帳／小工具）＋路線點選天（#/day/N，跟原本的日期分頁同一條路由）
function buildTabbar(days) {
  const bar = document.getElementById('tabbar');
  bar.innerHTML = `
    <a href="#/" data-role="plan">行程</a>
    <a href="#/tools/rest" data-role="rest">休息站</a>
    <a href="#/tools/ledger" data-role="ledger">記帳</a>
    <a href="#/tools" data-role="tools">小工具</a>`;
  const line = document.getElementById('routeline');
  line.style.setProperty('--n', days.length);
  line.innerHTML = days.map(d => `<a href="#/day/${d.n}" data-day="${d.n}" aria-label="第 ${d.n} 天 ${md(d.date)}">
      <span class="dot" aria-hidden="true"></span>
      <span class="date">${String(d.date).slice(5).replace('-', '/')}</span>
      <span class="kanji">${d.kanji}</span>
    </a>`).join('');
}

function startNowClock(days) {
  const nowEl = document.getElementById('nowtime');
  const stateEl = document.getElementById('tripstate');

  function tick() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    nowEl.textContent = `現在 ${m}/${dd}（${WEEKDAY_ZH[d.getDay()]}）${hh}:${mm}`;

    const today = `${d.getFullYear()}-${m}-${dd}`;
    const day = days.find(x => x.date === today);
    if (day) {
      stateEl.textContent = `第 ${day.n} 天`;
    } else if (days.length) {
      const first = days[0];
      const diff = daysBetween(today, first.date);
      if (diff > 0) stateEl.textContent = `距出發 ${diff} 天`;
      else if (diff < 0) stateEl.textContent = `已結束`;
      else stateEl.textContent = '';
    }
  }
  // 每到整分對一次時間；從別的 App 切回來時馬上對（手機休眠時計時器會停住）
  let timer = 0;
  const beat = (back = false) => {
    clearTimeout(timer);
    tick();
    window.dispatchEvent(new CustomEvent('minute', { detail: { back } }));      // 行程頁的「正在進行」、墨線也跟著對
    timer = setTimeout(beat, 60050 - (Date.now() % 60000));
  };
  beat();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) beat(true); });
}

function daysBetween(aISO, bISO) {
  const a = new Date(aISO + 'T00:00:00');
  const b = new Date(bISO + 'T00:00:00');
  return Math.round((b - a) / 86400000);
}

// 開發期預設不註冊 SW，避免舊 SW / 舊 cache 卡住開發迭代。
// localhost 上加 ?sw=1 或 localStorage['tw3d.devSW']='1' 才註冊，用來測離線。
// 正式站（GitHub Pages）永遠註冊，並掛上「有新版」提示。
async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol === 'file:') return;

  const isDev = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const forceSW = new URLSearchParams(location.search).has('sw')
    || store.getItem('devSW') === '1';

  if (isDev && !forceSW) {
    navigator.serviceWorker.getRegistrations()
      .then(rs => rs.forEach(r => r.unregister()))
      .catch(() => {});
    caches.keys().then(ks => ks.forEach(k => caches.delete(k))).catch(() => {});
    return;
  }

  let reg;
  try {
    reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
  } catch (err) {
    console.warn('SW register failed', err);
    return;
  }

  // 換版完成後只重整一次。第一次安裝（之前沒有舊版）不用重整，才不會看到一半畫面突然跳掉
  let reloaded = false, hadOld = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadOld) { hadOld = true; return; }
    if (reloaded) return;
    reloaded = true;
    location.reload();
  });

  // 一進來就檢查一次；waiting 已經在了就直接秀更新條
  if (reg.waiting && navigator.serviceWorker.controller) showUpdateBar(reg);

  reg.addEventListener('updatefound', () => {
    const sw = reg.installing;
    if (!sw) return;
    sw.addEventListener('statechange', () => {
      if (sw.state === 'installed' && navigator.serviceWorker.controller) {
        showUpdateBar(reg);
      }
    });
  });

  // 啟動時檢查更新；從背景回前景時再檢查一次
  try { reg.update(); } catch {}
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      try { reg.update(); } catch {}
    }
  });
}

function showUpdateBar(reg) {
  if (document.getElementById('updatebar')) return;
  const bar = document.createElement('button');
  bar.id = 'updatebar';
  bar.className = 'updatebar';
  bar.type = 'button';
  bar.innerHTML = `<span>行程有更新</span><span class="cta">點一下重新整理${ic('right', 'sm')}</span>`;
  bar.addEventListener('click', () => {
    bar.disabled = true;
    bar.querySelector('.cta').textContent = '更新中…';
    reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
    setTimeout(() => location.reload(), 6000);       // 平常一秒內就會自己重新整理；萬一沒有，也不會停在「更新中」
  });
  document.body.appendChild(bar);
}
