// 行程列表（首頁）：花磚山林手帳版面——每日頭卡（竹枝＋花磚國字）、三欄時間軸、行程卡、今天要注意、當天小插圖
import { mdInline, escapeHtml, phraseWrap } from '../lib/md.js';
import { yen, yenRange, md } from '../lib/fmt.js';
import { mapsUrl } from '../lib/maps.js';
import { computeNowInDay, todayISO } from '../lib/nowitem.js';
import { ticketedItemIds, isAvailable as dbAvailable, getAllLedger } from '../lib/db.js';
import { openLedgerSheet } from '../lib/ledger_sheet.js';
import { canLinkCard, setPlan } from '../lib/plan.js';
import { wxSlot, refreshWeather, repaint as repaintWeather } from '../lib/weather.js';
import { renderDayMoney, renderHeroTotal } from '../lib/budget.js';
import { ic, KIND_ICON, MODE, settleIcons } from '../lib/icons.js';
import { dayArt, bambooTip } from '../lib/art.js';
import { stampSlot } from '../lib/stamps.js';
import { kujiButton } from '../lib/omikuji.js';
import { pendingBeforeStats, isChecked } from './packing.js';

const TRIP_START = '2027-01-27';

const KIND_CAT = {
  transit: 'transit', meal: 'food', sight: 'sight',
  conference: 'venue', shopping: 'shop', hotel: 'hotel', free: 'transit',
};
const KIND_ZH = {
  transit: '交通', meal: '吃', sight: '景點',
  conference: '會議', shopping: '逛街', hotel: '住宿', free: '空檔',
};
// 時段分隔：短冊上的字＋墨線上方的說明（外觀在 css/serif.css）
const SEG_LABEL = {
  morning: ['早', '早上'], noon: ['午', '中午'], afternoon: ['下午', '下午'], night: ['晚', '晚上'],
};
const SPOT_BTN = {
  sight: '看景點', food: '看餐廳', shop: '看店家',
  venue: '看會場', hotel: '看住宿',
};
const WEEKDAY_FALLBACK = ['日', '一', '二', '三', '四', '五', '六'];

// pay 對照表：文字、樣式、對應 tip
const PAY_CHIP = {
  card:   { text: '可刷卡',     cls: 'touch', tipId: null },
  etc:    { text: 'eTag',       cls: 'touch', tipId: 'tp-etc' },
  cash:   { text: '現金',       cls: 'cash',  tipId: 'tp-cash' },
  free:   { text: '免費',       cls: 'free',  tipId: null },
  paid:   { text: '已付',       cls: 'paid',  tipId: null },
};

// 先畫頭卡＋前幾列（比一個螢幕多一點），其餘等第一個畫面出來再補：整天五千多像素一次排完會卡一下
export const HEAD_ROWS = 8;

export async function render(root, params, ctx, opts = {}) {
  const { days } = ctx.data;
  const today = todayISO();
  let n = params.n;

  if (n == null) {
    const idx = days.findIndex(d => d.date === today);
    n = idx >= 0 ? days[idx].n : 1;
  }
  window.__currentDay = n;

  const day = days.find(d => d.n === n) || days[0];
  const nowInfo = computeNowInDay(day, today);

  if (ctx.firstDayState) { Object.assign(ctx, await ctx.firstDayState); ctx.firstDayState = null; }      // 開 App 時 app.js 已經先讀了
  else await loadDayState(ctx);
  renderHeroTotal(ctx, ctx.__ledgerRows);
  if (!root.isConnected || (opts.instead && !opts.instead.isConnected)) return;      // 等資料的時候已經換到別頁了

  // 要回到原本位置、或要自動捲到正在進行的卡時，一次畫完；其他情況分兩段
  const whole = opts.restored || !!nowInfo.highlightId;
  const ready = opts.page;                                 // 滑動換日時已經先建好了；期間有新記帳就重建
  const page = ready && isFresh(ready, day, ctx)
    ? ready
    : buildDayPage(day, ctx, { rows: whole ? Infinity : HEAD_ROWS, today });
  page.reload = async () => {                              // 同一天原地重畫，捲動位置不動
    await render(root, { ...params, n }, ctx, { restored: true, instead: page });
    settleIcons();
    window.dispatchEvent(new CustomEvent('dayredrawn'));
  };
  root.replaceChildren(page);
  if (page === ready) { paintLeft(page); repaintWeather(); }
  refreshWeather(days.map(d => d.date));                  // 出發前 16 天起才會真的去抓
  live = { page, day, today, ctx };
  if (page.fill) { if (whole) page.fill(); else afterPaint(() => page.isConnected && page.fill && page.fill()); }

  // 只有第一次進到某一天才自動對焦當前時段；返回時尊重 router 的捲動記憶
  if (!opts.restored && nowInfo.highlightId) {
    requestAnimationFrame(() => {
      const el = root.querySelector(`[data-item-id="${nowInfo.highlightId}"]`);
      if (el) toCard(el);
    });
  }
  if (nowInfo.highlightId) backToNow(page, nowInfo.highlightId, opts.restored ? 0 : 1300);
}
const toCard = (el) => el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

// 旅行當天：正在進行（或接下來）的卡捲出畫面時，底下浮一顆「回到現在」。wait：等自動捲過去之後才開始看
function backToNow(page, id, wait) {
  const card = page.querySelector(`[data-item-id="${id}"]`);
  if (!card) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'to-now';
  btn.innerHTML = `${ic('clock', 'sm')}回到現在`;
  btn.addEventListener('click', () => toCard(card));
  page.append(btn);
  const io = new IntersectionObserver((all) => btn.classList.toggle('show', !all[all.length - 1].isIntersecting), { rootMargin: '-110px 0px -70px 0px' });
  setTimeout(() => io.observe(card), wait);
}

// 行程頁要從 IndexedDB 讀的兩件事：哪些項目有票券、每個項目記了多少錢（只讀；失敗就當作空的，行程頁照常顯示）
export async function loadDayState(ctx) {
  let tkSet = new Set();
  let ledgerRows = [];
  try {
    if (await dbAvailable()) {
      [tkSet, ledgerRows] = await Promise.all([
        ticketedItemIds().catch(() => new Set()),
        getAllLedger().catch(() => []),
      ]);
    }
  } catch { /* 開不了資料庫（無痕模式等） */ }
  const ledgerByItem = new Map();
  let sum = 0;
  for (const r of ledgerRows) {
    sum += Number(r?.amt) || 0;
    if (r && r.itemId) ledgerByItem.set(r.itemId, (ledgerByItem.get(r.itemId) || 0) + (Number(r.amt) || 0));
  }
  ctx.__daySig = `${tkSet.size}/${ledgerRows.length}/${sum}`;   // 先建好的頁面還能不能用，看這個有沒有變
  ctx.__ticketedItemIds = tkSet;
  ctx.__ledgerByItem = ledgerByItem;
  ctx.__ledgerRows = ledgerRows;
}

// 先建好的頁面還能不能直接用：同一天、期間沒有新記帳、「正在進行」也還是同一格
const nowKey = (day, today) => { const i = computeNowInDay(day, today); return `${today}/${i.nowId}/${i.nextId}`; };
export const isFresh = (page, day, ctx) => Number(page.dataset.day) === day.n && page.sig === ctx.__daySig && page.nowKey === nowKey(day, todayISO());

/* 旅行當天停在今天這一頁：每分鐘、還有從別的 App 切回來時對一次時間（app.js 的時鐘會通知）。
   「正在進行」換到下一格就原地重畫，「還有幾分」直接改字；
   昨天停在當天那一頁、隔天才切回來，就翻到新的一天。 */
let live = null;
window.addEventListener('minute', (e) => {
  if (!live?.page.isConnected || document.hidden) return;
  if (document.documentElement.classList.contains('turning') || document.querySelector('.emaki.show')) return;   // 手指正在換日
  const { page, day, today: was, ctx } = live;
  const today = todayISO();
  if (e.detail.back && today !== was && day.date === was) {
    const d = ctx.data.days.find(x => x.date === today);
    if (d) { location.hash = `#/day/${d.n}`; return; }
  }
  if (page.nowKey !== nowKey(day, today)) page.reload(); else paintLeft(page);
});

// 建好某一天的整頁（還沒放進畫面）。rows：先建幾列，剩下的呼叫 page.fill() 補上
export function buildDayPage(day, ctx, { rows = Infinity, today = todayISO() } = {}) {
  const items = renderItems(day, computeNowInDay(day, today), ctx);
  const tail = () => `${renderTodayTips(day, ctx)}${renderDayCloser(day)}`;
  const cut = items.length > rows + 2 ? rows : Infinity;     // 只多一兩列就不分段了
  const page = document.createElement('div');
  page.className = 'wrap day-page';
  page.dataset.day = day.n;
  page.sig = ctx.__daySig;
  page.nowKey = nowKey(day, today);
  page.innerHTML = `
      ${renderCountdown(today, ctx)}
      ${renderDayHeader(day, ctx)}
      <div class="timeline">${items.slice(0, cut).join('')}</div>
      ${cut === Infinity ? tail() : ''}
  `;
  if (cut !== Infinity) {
    page.fill = () => {
      page.fill = null;
      page.querySelector('.timeline').insertAdjacentHTML('beforeend', items.slice(cut).join(''));
      page.insertAdjacentHTML('beforeend', tail());
      settleIcons();
      page.dispatchEvent(new CustomEvent('dayfilled'));
    };
  }

  // 💴 pill：不換頁，跳出這一格的記帳明細（底部面板）。出錯只顯示提示，不影響行程頁
  page.addEventListener('click', (e) => {
    const wx = e.target.closest('button[data-wx-plan]');      // 天氣列的「切到雨天版／切回一般版」，跟設定頁一樣存好重開
    if (wx) { setPlan(wx.dataset.wxPlan); location.reload(); return; }
    const pill = e.target.closest('.ldg-pill[data-ldg-item]');
    if (!pill) return;
    openLedgerSheet({
      itemId: pill.dataset.ldgItem,
      date: pill.dataset.ldgDate,
      title: pill.dataset.ldgTitle,
      lookup: ctx.data.daysLookup,
      // 面板裡刪了東西：行程頁重畫一次，pill 金額跟著變（刪到 0 筆 pill 就消失）
      onChange: () => { page.reload?.(); },
    }).catch((err) => console.error('記帳面板開不起來', err));
  });
  return page;
}

// 等第一個畫面真的畫出來再做；分頁在背景時 rAF 不會跑，所以另外有個保底時間
function afterPaint(fn) {
  let done = false;
  const go = () => { if (!done) { done = true; fn(); } };
  requestAnimationFrame(() => setTimeout(go, 0));
  setTimeout(go, 400);
}

// A1：出發前，行程頁最上面放「下一件要辦的事」（倒數天數頁首已經有），1/27 起自動消失
function renderCountdown(today, ctx) {
  if (!today || today >= TRIP_START) return '';
  const days = Math.round((new Date(TRIP_START + 'T00:00:00') - new Date(today + 'T00:00:00')) / 86400000);
  let stats = null;
  try { stats = pendingBeforeStats(ctx); } catch { stats = null; }
  const next = stats && stats.next;
  const md2 = (iso) => iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '';
  const line = next
    ? (next.overdue
        ? `<b>已逾期</b>：${escapeHtml(next.text)}（${md2(next.deadline)}）`
        : `下一件：${escapeHtml(next.text)}${next.deadline ? `（${md2(next.deadline)} 前）` : ''}`)
    : '出發前的事都辦完了';
  return `
    <a class="pk-reminder countdown-card" href="#/tools/packing">
      <span class="ico">${ic('calendar')}</span>
      <div class="body">
        ${stats && stats.pending ? `出發前還有 <b class="num">${stats.pending}</b> 件事沒做` : `再 <b class="num">${days}</b> 天出發`}<br>
        <span class="small">${line}</span>
      </div>
      <span class="go">待辦</span>
    </a>
  `;
}

// A2：晚到就進不去的時間點。當天會多一句「還有多久」
function renderCutoff(it, ctx) {
  const c = it.cutoff;
  if (!c || !c.time) return '';
  const date = (ctx.data.days.find(d => d.n === it.dayN) || {}).date || '';
  const left = date && date === todayISO() ? cutoffLeft(c.time) : '';
  return `<div class="cutoff-line">${ic('alarm', 'sm')}<span><b class="num">${escapeHtml(c.time)}</b> ${escapeHtml(c.label || '')}</span>${left}</div>`;
}

function cutoffLeft(time) {
  const [h, m] = String(time).split(':').map(Number);
  const now = new Date();
  const diff = h * 60 + m - (now.getHours() * 60 + now.getMinutes());
  const text = diff > 0 ? `還有 ${diff >= 60 ? `${Math.floor(diff / 60)} 小時 ` : ''}${diff % 60} 分` : '已過';
  return `<span class="co-left${diff > 0 ? '' : ' past'}" data-t="${escapeHtml(time)}">${text}</span>`;
}
const paintLeft = (page) => page.querySelectorAll('.co-left[data-t]').forEach(el => { el.outerHTML = cutoffLeft(el.dataset.t); });

// A3：要預約的卡顯示「還沒訂／已訂」，跟待辦清單的打勾同步（booking.packId）
function bookingState(it) {
  const b = it.booking;
  if (!b || !b.required) return null;
  const done = b.packId ? isChecked(b.packId) : false;
  return { done, note: b.note || '' };
}
function renderBookingPill(st) {
  if (!st) return '';
  return st.done
    ? `<a class="pill book-ok" href="#/tools/packing" aria-label="已訂，點了看待辦清單">${ic('check', 'xs')}已訂</a>`
    : `<a class="pill book-no" href="#/tools/packing" aria-label="還沒訂，點了看待辦清單">還沒訂</a>`;
}
function renderBookingNote(st) {
  if (!st || st.done || !st.note) return '';
  return `<div class="book-note">${ic('calendar', 'sm')}<span>${mdInline(st.note)}</span></div>`;
}

function renderDayHeader(day, ctx) {
  // 預算圓環小卡（點了到帳務分析）＋雨天版切換標籤
  const money = renderDayMoney(day, ctx.__ledgerRows);
  const plan = renderPlanTag(day, ctx);
  const wk = day.weekday || WEEKDAY_FALLBACK[new Date(day.date + 'T00:00:00').getDay()] || '';
  const stay = stayOf(day, ctx);
  return `
    <header class="day-header">
      <span class="dh-bam" aria-hidden="true">${bambooTip()}</span>
      <div class="day-topline">
        <div class="k" aria-hidden="true"><span>${escapeHtml(day.kanji)}</span></div>
        <div class="dh-tt">
          <div class="date">DAY ${day.n} · ${escapeHtml(String(day.date).slice(5).replace('-', '/'))}（${escapeHtml(wk)}）</div>
          <h1>${phraseWrap(day.title || '')}</h1>
          ${stay ? `<div class="stay">${ic(stay.home ? 'home' : 'bed', 'sm')}<span>${escapeHtml(stay.text)}</span></div>` : ''}
        </div>
      </div>
      ${day.summary ? `<p class="summary">${mdInline(day.summary)}</p>` : ''}
      ${wxSlot(day, ctx)}
      ${(money || plan) ? `<div class="dh-r2">${money}${plan}</div>` : ''}
      ${renderCashLine(day)}
    </header>
  `;
}

// A3（12/25）：今天要準備多少現金＝當天標「現金」的項目（含交通）預估費用加總；點開看是哪幾項
function renderCashLine(day) {
  const rows = [];
  for (const it of day.items || []) {
    if (it.pay === 'cash' && it.cost) rows.push({ time: it.time, title: it.title, cost: it.cost });
    const t = it.transit;
    if (t && t.pay === 'cash' && t.cost) rows.push({ time: it.time, title: t.detail || it.title, cost: t.cost });
  }
  const sum = rows.reduce((a, r) => ({ min: a.min + (Number(r.cost.min) || 0), max: a.max + (Number(r.cost.max ?? r.cost.min) || 0) }), { min: 0, max: 0 });
  if (!rows.length || !sum.max) return '';
  return `
    <details class="cash-line">
      <summary>${ic('coins', 'sm')}<span>今天現金約 <b class="num">${yenRange(sum)}</b></span><span class="cl-n">${rows.length} 項${ic('chevdown', 'xs')}</span></summary>
      <ul>${rows.map(r => `<li><span class="t num">${escapeHtml(r.time || '')}</span><span class="w">${mdInline(r.title || '')}</span><span class="a num">${yenRange(r.cost)}</span></li>`).join('')}</ul>
      <p class="cl-foot">只算行程裡標「現金」的項目，買東西、零食另外抓。</p>
    </details>`;
}

// 「住 ○○」：當天或之前最後一個有景點資料的住宿項目；最後一天寫回宜蘭老家
function stayOf(day, ctx) {
  const days = ctx.data.days || [];
  const idx = days.findIndex(d => d.n === day.n);
  if (idx < 0) return null;
  if (idx === days.length - 1) return { text: '回宜蘭老家', home: true };
  for (let i = idx; i >= 0; i--) {
    const hotels = (days[i].items || []).filter(it => it.kind === 'hotel' && it.spotId);
    for (let j = hotels.length - 1; j >= 0; j--) {
      const sp = (ctx.data.spots || []).find(s => s.id === hotels[j].spotId);
      if (sp) return { text: `住 ${sp.nameZh || sp.name}` };
    }
  }
  return null;
}

// 只有兩版不一樣的那幾天顯示目前是哪一版，點了到設定切換
function renderPlanTag(day, ctx) {
  if (!(ctx.data.rainDayNums || []).includes(day.n)) return '';
  const rain = ctx.data.plan !== 'sunny';
  return `<a class="plan-tag${rain ? ' rain' : ' sunny'}" href="#/tools/settings" aria-label="切換行程版本">${rain ? `${ic('rain', 'sm')}雨天版` : `${ic('sun', 'sm')}一般版 · 下雨點這裡`}</a>`;
}

// 回傳陣列：一列一個字串（分段畫的時候切得開）
function renderItems(day, nowInfo, ctx) {
  const items = (day.items || []).map(it => ({ ...it, dayN: day.n }));   // 拍照按鈕帶這一天
  const parts = [];
  let prevSeg = null;

  items.forEach((it) => {
    if (it.segment && it.segment !== prevSeg) {
      const [tz, desc] = SEG_LABEL[it.segment] || [it.segment, ''];
      parts.push(`<div class="segdiv"><span class="tz">${escapeHtml(tz)}</span><span class="seg-rule">${desc ? `<span class="seg-desc">${desc}</span>` : ''}</span></div>`);
      prevSeg = it.segment;
    }

    if (it.kind === 'transit' && !it.asCard) {
      parts.push(renderCommute(it, ctx, nowInfo));
      return;
    }

    // 走路／移動列的導航目的地＝當前這張卡片的 spot
    if (it.transit && (it.kind !== 'transit' || it.asCard)) {
      const spot = it.spotId ? ctx.data.spots.find(s => s.id === it.spotId)
                 : (it.mapQuery ? { mapQuery: it.mapQuery } : null);
      parts.push(renderTransit(it.transit, spot));
    }
    const isNow = nowInfo.nowId === it.id;
    parts.push(`
      <div class="tl-row${isNow ? ' is-now' : ''}" data-kind="${escapeHtml(it.kind || '')}">
        <div class="tl-time num">${escapeHtml(it.time || '')}${it.spotId ? stampSlot(it.spotId, spotName(it.spotId, ctx)) : ''}</div>
        <div class="tl-rail" aria-hidden="true"><i></i></div>
        ${renderCard(it, nowInfo, ctx)}
      </div>`);
  });

  return items.length ? parts : [`<div class="empty">這天還沒有項目</div>`];
}

const spotName = (id, ctx) => { const s = ctx.data.spots.find(x => x.id === id); return s ? (s.nameZh || s.name || '') : ''; };

function modeCap(mode) {
  const m = MODE[mode] || MODE.car;
  const key = MODE[mode] ? mode : 'car';
  return `<span class="mode-cap" data-mode="${escapeHtml(key)}">${ic(m[1], 'sm')}${m[0]}</span>`;
}

function navBtn(query, mode) {
  return `<a class="mapmini" href="${mapsUrl(query, mode)}" target="_blank" rel="noopener" aria-label="用 Google Maps 導航">${ic('map', 'sm')}</a>`;
}

// 純通勤（transit、不是 asCard）：不做成卡，一行字＋下一行小字 detail
function renderCommute(it, ctx, nowInfo) {
  const t = escapeHtml(it.time || '');
  const title = phraseWrap(it.title || '');      // 太長要換行時，不要把「清水五條」切開
  const detail = it.transit?.detail
    ? mdInline(it.transit.detail)
    : (it.transit?.minutes ? `${it.transit.minutes} 分` : '');
  const costText = (it.pay === 'free' && it.cost && it.cost.max === 0) ? '' : yenRange(it.cost);
  const costParts = costText ? `<span class="cost num nw">${costText}</span>` : '';
  const pay = renderPayChip(it.pay);
  const nav = it.mapQuery ? navBtn(it.mapQuery, it.transit?.mode) : '';
  // 開車的路段：這一段想上廁所去哪（#/tools/rest 對應的那一段）
  const rest = it.restLeg ? `<a class="rest-link" href="#/tools/rest?leg=${encodeURIComponent(it.restLeg)}">${ic('wc', 'sm')}這段想上廁所去哪${ic('chevright', 'xs')}</a>` : '';
  const meta = (costParts || pay) ? `<span class="meta">${costParts}${pay}</span>` : '';
  const isNow = nowInfo && nowInfo.nowId === it.id;
  const isNext = nowInfo && nowInfo.nextId === it.id;
  const tag = isNow ? '<span class="pill now">正在進行</span>' : (isNext ? '<span class="pill next">接下來</span>' : '');

  return `
    <div class="tl-row move commute${isNow ? ' is-now' : ''}" data-item-id="${escapeHtml(it.id)}"${it.pay ? ` data-pay="${escapeHtml(it.pay)}"` : ''}>
      <div class="tl-time num">${t}</div>
      <div class="tl-rail" aria-hidden="true"><i></i></div>
      <div class="tl-body">
        <div class="mv-line">${modeCap(it.transit?.mode)}<b class="mv-title">${title}</b>${tag}${meta}${nav}</div>
        ${detail ? `<div class="mv-detail">${detail}</div>` : ''}
        ${rest}
      </div>
    </div>
  `;
}

// 卡片前面的走路／移動列
function renderTransit(t, destSpot) {
  const body = t.detail || (t.minutes ? `${t.minutes} 分` : (t.mode || ''));
  const nav = destSpot?.mapQuery ? navBtn(destSpot.mapQuery, t.mode) : '';
  const costText = t.cost ? yenRange(t.cost) : '';
  const pay = renderPayChip(t.pay);
  return `
    <div class="tl-row move transit-row">
      <div class="tl-time"></div>
      <div class="tl-rail" aria-hidden="true"><i></i></div>
      <div class="tl-body">
        <div class="mv-line">${modeCap(t.mode)}<span class="mv-text">${mdInline(body)}</span>${(costText || pay) ? `<span class="meta">${costText ? `<span class="cost num nw">${costText}</span>` : ''}${pay}</span>` : ''}${nav}</div>
      </div>
    </div>
  `;
}

function renderCard(it, nowInfo, ctx) {
  const cat = KIND_CAT[it.kind] || 'transit';
  const status = it.status || 'normal';
  const isNow = nowInfo.nowId === it.id;
  const isNext = nowInfo.nextId === it.id;
  const hlClass = isNow ? ' now' : (isNext ? ' next' : '');

  const time = it.time
    ? `<span class="time num nw">${escapeHtml(it.time)}${it.endTime ? '–' + escapeHtml(it.endTime) : ''}</span>`
    : '';
  const kindZh = KIND_ZH[it.kind] ? `<span class="kind-tag">${KIND_ZH[it.kind]}</span>` : '';   // 類型小籤（顏色在 css/kinds.css）

  const tags = [];
  if (isNow)  tags.push(`<span class="pill now">正在進行</span>`);
  if (isNext) tags.push(`<span class="pill next">接下來</span>`);
  const book = bookingState(it);
  if (book) tags.push(renderBookingPill(book));
  // status: fixed 不另外蓋小章（使用者 12/14 選「不顯示」）

  const spot = it.spotId ? ctx.data.spots.find(s => s.id === it.spotId) : null;
  const desc = it.desc || spot?.oneLine || '';
  const jp = spot && spot.name && spot.name !== it.title && spot.name !== spot.nameZh ? spot.name : '';
  const tipsHtml = renderTipsBlock(it.tips);
  const costHtml = renderCostRow(it, ctx, spot);
  const buyHtml = renderBuyLine(it, spot);
  const altsHtml = renderAlts(it, ctx);

  const primary = [];
  const actions = [];
  // 今天以後的行程：手帳照片連到這張卡（不只景點）
  const cardDate = (ctx.data.days.find(d => d.n === it.dayN) || {}).date || '';
  const linkCard = canLinkCard(cardDate);
  const jrnItem = linkCard ? ` data-jrn-item="${escapeHtml(it.id)}"` : '';
  if (it.spotId && spot) {
    const label = SPOT_BTN[spot.category] || '看更多';
    primary.push(`<a class="btn btn-primary" href="#/spot/${encodeURIComponent(it.spotId)}">${label}${ic('right', 'sm')}</a>`);
    if (spot.mapQuery) {
      actions.push(`<a class="btn btn-icon" href="${mapsUrl(spot.mapQuery)}" target="_blank" rel="noopener" aria-label="用 Google Maps 導航" title="導航">${ic('map')}</a>`);
    }
    // 手帳：小圖示按鈕，跟導航並排
    actions.push(`<button type="button" class="btn btn-icon" data-jrn-spot="${escapeHtml(it.spotId)}"${jrnItem} data-jrn-day="${it.dayN || ''}" aria-label="拍照記錄" title="拍照記錄">${ic('camera')}</button>`);
  } else if (linkCard) {
    actions.push(`<button type="button" class="btn btn-icon"${jrnItem} data-jrn-day="${it.dayN || ''}" aria-label="拍照記錄" title="拍照記錄">${ic('camera')}</button>`);
  }
  // 票券：這個 item 有票券 → 跳到 tickets 頁
  if (ctx.__ticketedItemIds && ctx.__ticketedItemIds.has(it.id)) {
    actions.push(`<a class="btn btn-icon" href="#/tools/tickets" aria-label="打開票券頁" title="票券">${ic('ticket')}</a>`);
  }
  // 流程怎麼走：保留文字，做成框線膠囊
  if (it.guideId) {
    primary.push(`<a class="btn btn-outline" href="#/guide/${encodeURIComponent(it.guideId)}">${ic('car', 'sm')}流程怎麼走${ic('right', 'sm')}</a>`);
  }
  // 自訂連結：days item 的選填欄位 links: [{ href, label }]
  for (const l of it.links || []) {
    primary.push(`<a class="btn btn-outline" href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a>`);
  }

  // 右上角：這一格已經記了多少錢（只有 > 0 才顯示），點了開記帳明細
  let spendHtml = '';
  try {
    const spent = ctx.__ledgerByItem && ctx.__ledgerByItem.get(it.id);
    if (spent > 0) {
      const date = (ctx.data.days.find(d => d.n === it.dayN) || {}).date || '';
      spendHtml = `<button type="button" class="ldg-pill" data-ldg-item="${escapeHtml(it.id)}" data-ldg-date="${escapeHtml(date)}" data-ldg-title="${escapeHtml(String(it.title || '').replace(/[*`]/g, ''))}" aria-label="這一格已記 ${yen(spent)}，點了看明細">${ic('banknote', 'sm')}<span class="num">${yen(spent)}</span></button>`;
    }
  } catch { spendHtml = ''; }

  // 還沒記帳的卡：按鈕列多一顆「記一筆」（已付、免費的不顯示）；存完回到這一頁同一個位置
  try {
    if (!spendHtml && it.pay !== 'paid' && it.pay !== 'free') {
      const date = (ctx.data.days.find(d => d.n === it.dayN) || {}).date || '';
      if (date) {
        actions.push(`<a class="btn btn-icon" href="#/tools/ledger?date=${encodeURIComponent(date)}&item=${encodeURIComponent(it.id)}&back=1" aria-label="記一筆" title="記一筆">${ic('addyen')}</a>`);
      }
    }
  } catch { /* 快速記帳按鈕出錯就不顯示，卡片照常 */ }


  const allActions = primary.concat(actions);
  return `
    <article class="card${hlClass}" data-cat="${cat}" data-kind="${escapeHtml(it.kind || '')}" data-status="${status}" data-item-id="${escapeHtml(it.id)}">
      <div class="inner">
        <div class="row1">
          <span class="iconbox" aria-hidden="true">${ic(KIND_ICON[it.kind] || 'clock', 'sm')}</span>
          <span class="when">${time}${kindZh}</span>
          <span class="tags">${tags.join('')}${spendHtml}</span>
        </div>
        <div class="title"><mark>${phraseWrap(it.title || '')}</mark></div>
        ${jp ? `<div class="jp">${escapeHtml(jp)}</div>` : ''}
        <div class="segs">
          ${renderCutoff(it, ctx)}
          ${renderBookingNote(book)}
          ${desc ? `<div class="desc">${mdInline(desc)}</div>` : ''}
          ${buyHtml}
          ${tipsHtml}
          ${altsHtml}
          ${costHtml}
        </div>
        ${allActions.length ? `<div class="actions">${allActions.join('')}</div>` : ''}
      </div>
    </article>
  `;
}

// 每日底部：今天要注意的 N 條（用 tips.days 過濾，days=null 不算；雨天版用 rainDays）
function renderTodayTips(day, ctx) {
  const tips = ctx.data.tips || [];
  const today = day.n;
  const rain = ctx.data.plan === 'rain';
  const list = tips.filter(t => {
    const ds = rain && Array.isArray(t.rainDays) ? t.rainDays : t.days;
    return Array.isArray(ds) && ds.includes(today);
  });
  if (!list.length) return '';
  const RANK = { critical: 0, important: 1, info: 2 };
  const SEV_ZH = { critical: '重要', important: '注意', info: '資訊' };
  list.sort((a, b) => (RANK[a.severity] ?? 9) - (RANK[b.severity] ?? 9));
  const items = list.map(t => {
    const sev = t.severity || 'info';
    return `
      <li class="sev-${sev === 'critical' ? 'crit' : sev === 'important' ? 'imp' : 'info'}">
        <a class="text" href="#/tools/tips?highlight=${encodeURIComponent(t.id)}">
          <span class="dot" aria-label="${SEV_ZH[sev] || '資訊'}"></span>
          <span class="t">${escapeHtml(t.title || '')}</span>
          <span class="chev" aria-hidden="true">${ic('chevright', 'sm')}</span>
        </a>
      </li>
    `;
  }).join('');
  return `
    <section class="today-tips">
      <div class="head">${ic('bulb')}今天要注意的 ${list.length} 條</div>
      <ul>${items}</ul>
    </section>
  `;
}

// 最下面：當天小插圖＋對話框（summary 裡含「休、記得、一開門、人少、前」的那句，沒有就用最後一句）
function renderDayCloser(day) {
  const parts = String(day.summary || '').replace(/\*\*|`/g, '').split('。').map(x => x.trim()).filter(Boolean);
  // 關鍵字照這個順序找（「前」最常誤中地名，例如千日前，放最後）
  const KEYS = ['休', '記得', '一開門', '人少', '前'];
  let line = '';
  for (const k of KEYS) { line = parts.find(x => x.includes(k)) || ''; if (line) break; }
  if (!line) line = parts[parts.length - 1] || '';
  if (!line) return '';
  return `
    <div class="day-closer">
      <button type="button" class="dc-art" data-dayart="${day.n}" aria-label="點一下小插圖">${dayArt(day.n)}</button>
      <p class="bubble">${escapeHtml(line)}。</p>
    </div>
    ${kujiButton()}
  `;
}

function renderTipsBlock(tips) {
  if (!Array.isArray(tips) || tips.length === 0) return '';
  const items = tips.map((t, i) => `
    <li>
      <span class="lead" aria-hidden="true">${i === 0 ? ic('bulb', 'sm') : '·'}</span>
      <span class="body">${mdInline(t)}</span>
    </li>
  `).join('');
  return `<div class="tips"><ul>${items}</ul></div>`;
}

function renderCostRow(it, ctx, spot) {
  const label = yenRange(it.cost);
  // 免費：花費和付款方式都是「免費」時只顯示一次
  const freeTwice = label === '免費' && it.pay === 'free';
  const payChip = (freeTwice ? '' : renderPayChip(it.pay));
  if (!label && !payChip) return '';
  const money = label ? `<span class="ico" aria-hidden="true">${ic('yen', 'sm')}</span><span class="amt num nw">${label}</span>` : '';
  return `<div class="cost-row">${money}${payChip}</div>`;
}

function renderPayChip(pay) {
  if (!pay) return '';
  const spec = PAY_CHIP[pay];
  if (!spec) return '';
  const cls = spec.cls ? ` ${spec.cls}` : '';
  if (spec.tipId) {
    // 有 tip 的：做成鍵盤可達的 <button>，全域 handler 抓 data-tip 跳到那條
    return `<button type="button" class="paychip has-tip${cls}" data-tip="${spec.tipId}" aria-label="${spec.text}｜點看攻略">${spec.text}${ic('chevright', 'xs')}</button>`;
  }
  return `<span class="paychip${cls}">${spec.text}</span>`;
}

// 推薦伴手禮：把 spot.buy 每項的短名接成一行，整行連到內頁（不顯示件數、不做勾選）
function renderBuyLine(it, spot) {
  const buy = Array.isArray(spot?.buy) ? spot.buy : [];
  if (!it.spotId || buy.length === 0) return '';
  const names = buy.map(b => b.zh || b.name).filter(Boolean).join('、');
  return `<a class="buy-line" href="#/spot/${encodeURIComponent(it.spotId)}">${ic('bag', 'sm')}<span>推薦：${escapeHtml(names)}</span></a>`;
}

// 「也可以選：」備選 chip（餐廳卡的 alts：spot id 陣列），點了進該 spot 內頁
function renderAlts(it, ctx) {
  const alts = (it.alts || []).map(id => (ctx.data.spots || []).find(s => s.id === id)).filter(Boolean);
  if (!alts.length) return '';
  return `<div class="alts-row"><span class="alts-k">也可以選：</span>${
    alts.map(s => `<a class="alt-chip" href="#/spot/${encodeURIComponent(s.id)}">${escapeHtml(s.nameZh || s.name || s.id)}</a>`).join('')
  }</div>`;
}
