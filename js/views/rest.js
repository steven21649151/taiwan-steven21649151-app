// 休息站頁：每一段路想上廁所去哪。資料在 data/rest.json，行程的開車路段用 restLeg 對到這裡的一段。
// - 旅行當天自動捲到「正在開的這一段」
// - 最上面兩顆大按鈕：用 Google 地圖找目前位置附近的廁所、加油站、便利商店（要有網路）
import { mdInline, escapeHtml } from '../lib/md.js';
import { mapsUrl, nearbyUrl } from '../lib/maps.js';
import { todayISO } from '../lib/nowitem.js';
import { ic } from '../lib/icons.js';

const TYPE = { plan: '行程會停', backup: '忍不住就停', last: '最後一個' };

/** 現在正在開哪一段（或今天接下來的那一段）；不在旅行期間回 null */
export function currentLeg(legs, days, now = new Date()) {
  const day = (days || []).find(d => d.date === todayISO(now));
  if (!day) return null;
  const t = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  // 雨天版的時間不一樣：以行程裡 restLeg 對到的那一格為準
  const today = legs.filter(l => l.n === day.n).map(l => {
    const it = (day.items || []).find(x => x.restLeg === l.id);
    return it ? { id: l.id, end: it.endTime || l.end } : null;
  }).filter(Boolean);
  return today.find(l => t < l.end)?.id || null;
}

export async function render(root, params, ctx) {
  const { legs = [], rules = [] } = ctx.data.rest || {};
  const days = ctx.data.days || [];
  const nowId = currentLeg(legs, days);
  const want = params?.query?.leg || nowId;
  // 目前的晴雨版本沒有開到的路段不列
  const used = new Set(days.flatMap(d => (d.items || []).map(it => it.restLeg)).filter(Boolean));
  const leg = (l) => {
    const it = days.flatMap(d => d.items || []).find(x => x.restLeg === l.id);
    return `
      <section class="rest-leg${l.id === nowId ? ' now' : ''}${l.id === want ? ' want' : ''}" id="leg-${l.id}">
        <header><span class="num">${escapeHtml(it?.time || l.start)}</span><b>${escapeHtml(it?.title || l.title)}</b><span class="rl-min num">約 ${it?.transit?.minutes || l.minutes} 分</span></header>
        ${l.id === nowId ? '<p class="rest-now">現在看這一段</p>' : ''}
        <ol>${l.stops.map(s => `
          <li data-type="${s.type}">
            <div class="rs-main">
              <div class="rs-name">${escapeHtml(s.name)}<span class="rs-type">${TYPE[s.type] || ''}</span></div>
              <div class="rs-where num">${escapeHtml(s.after)}・${escapeHtml(s.where)}</div>
              ${s.note ? `<div class="rs-note">${mdInline(s.note)}</div>` : ''}
            </div>
            <a class="rs-go" href="${mapsUrl(s.q || s.name)}" target="_blank" rel="noopener" aria-label="導航到${escapeHtml(s.name)}">${ic('map')}<span>導航</span></a>
          </li>`).join('')}</ol>
        ${l.gap ? `<p class="rest-gap">${ic('alert', 'sm')}<span>${mdInline(l.gap)}</span></p>` : ''}
      </section>`;
  };
  root.innerHTML = `
    <div class="wrap rest-page">
      <h1 class="page-title">想上廁所去哪</h1>
      <div class="rest-quick">
        <a class="btn btn-primary rq-main" href="${nearbyUrl('公共廁所')}" target="_blank" rel="noopener">${ic('wc')}找附近的廁所</a>
        <a class="btn" href="${nearbyUrl('加油站')}" target="_blank" rel="noopener">${ic('fuel')}加油站</a>
        <a class="btn" href="${nearbyUrl('便利商店')}" target="_blank" rel="noopener">${ic('bag')}便利商店</a>
      </div>
      <p class="small faint rest-hint">上面三個會打開 Google 地圖，要有網路。下面的清單沒網路也看得到。</p>
      ${days.map(d => {
        const list = legs.filter(l => l.n === d.n && used.has(l.id));
        return list.length ? `<h2 class="rest-day">第 ${d.n} 天・${escapeHtml(String(d.date).slice(5).replace('-', '/'))}（${escapeHtml(d.weekday)}）</h2>${list.map(leg).join('')}` : '';
      }).join('')}
      <h2 class="rest-day">上廁所小規則</h2>
      <ul class="guide">${rules.map(r => `<li>${mdInline(r)}</li>`).join('')}</ul>
    </div>`;
  if (want) setTimeout(() => root.querySelector(`#leg-${CSS.escape(want)}`)?.scrollIntoView({ block: 'center' }), 80);
}
