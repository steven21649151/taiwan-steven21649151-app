// 預算顯示：首頁 hero 的「預計總花費」＋每日頁首右上的「預算／實花」小圖示
// 資料來源：data/days.json 的 budget（全程，依 10_詳細行程「04 預算」）與每天的 costEstimate

import { ic } from './icons.js';

const fmtInt = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');
const yen = (n) => 'NT$' + fmtInt(n);

// 一天的實際花費：記帳的 dayN 對到這天，或日期等於這天
export function spentForDay(day, rows) {
  if (!day) return 0;
  return (rows || []).reduce((s, r) => {
    const hit = r && (r.dayN === day.n || r.date === day.date);
    return hit ? s + (Number(r.amt) || 0) : s;
  }, 0);
}

// 每日頁首右上：圓環（實花／預算上限）＋兩行文字
export function renderDayMoney(day, rows) {
  const est = day && day.costEstimate;
  if (!est) return '';
  const cap = Number(est.max) || Number(est.min) || 0;
  const spent = spentForDay(day, rows);
  const pct = cap > 0 ? Math.round(spent / cap * 100) : 0;
  const over = cap > 0 && spent > cap;
  const R = 14, C = 2 * Math.PI * R;
  const len = Math.min(1, cap > 0 ? spent / cap : 0) * C;
  const budgetText = est.min && est.max && est.min !== est.max
    ? `${yen(est.min)}–${fmtInt(est.max)}` : yen(cap);
  const label = `今日預算 ${budgetText}，已記帳 ${yen(spent)}，${pct}%`;
  return `
    <a class="day-money${over ? ' over' : ''}${spent > 0 ? ' has' : ''}" href="#/tools/stats" aria-label="${label}">
      <span class="dm-lines">
        <span class="dm-row"><span class="dm-ic" aria-hidden="true">${ic('target', 'sm')}</span><span class="dm-k">預算</span><span class="dm-v">${budgetText}</span></span>
        <span class="dm-row spent"><span class="dm-ic" aria-hidden="true">${ic('wallet', 'sm')}</span><span class="dm-k">已花</span><span class="dm-v">${yen(spent)}</span></span>
      </span>
      <span class="dm-ringbox" aria-hidden="true">
        <svg class="dm-ring" viewBox="0 0 36 36">
          <circle cx="18" cy="18" r="${R}" class="bg"/>
          <circle cx="18" cy="18" r="${R}" class="fg" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" transform="rotate(-90 18 18)"/>
        </svg>
        <span class="dm-pct">${spent > 0 ? pct + '%' : '—'}</span>
      </span>
    </a>`;
}

// hero「二〇二七 · 冬日 · 1/27–1/29」下面那一行
export function renderHeroTotal(ctx, rows = []) {
  const el = document.getElementById('heroTotal');
  const b = ctx?.data?.budget;
  if (!el) return;
  if (!b || !b.totalTwd) { el.hidden = true; return; }
  const prepaid = (b.lines || []).filter(l => l.prepaid);
  const prepaidTwd = prepaid.reduce((s, l) => s + (l.twd || 0), 0);
  const localTwd = b.totalTwd - prepaidTwd;
  const spentTwd = (rows || []).reduce((s, r) => s + (Number(r.twd) || 0), 0);
  const parts = prepaid.map(l => `${l.short || l.label} ${fmtInt(l.twd)}`);
  parts.push(`路上 ≈${fmtInt(localTwd)}`);
  if (spentTwd > 0) parts.push(`已記帳 ${fmtInt(spentTwd)}`);
  el.hidden = false;
  el.innerHTML = `
    <a class="ht-pill" href="#/tools/stats" aria-label="預計總花費 新台幣 ${fmtInt(b.totalTwd)} 元，看帳務分析">
      <span class="ht-ic" aria-hidden="true">${ic('coins', 'sm')}</span>
      <span class="ht-k">預計總花費</span>
      <span class="ht-v">NT$${fmtInt(b.totalTwd)}</span>
    </a>
    <span class="ht-sub">${parts.map((p, i) => `<span class="nw">${p}${i < parts.length - 1 ? ' ·' : ''}</span>`).join(' ')}</span>`;
}
