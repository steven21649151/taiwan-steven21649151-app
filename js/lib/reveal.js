// 行程頁時間軸的動態：
// - 卡片滑入、標題的螢光筆畫線（往下捲到才出現；捲很快時直接顯示，不讓人等）
// - 墨線沿著路線往前畫：平常跟著看到哪裡；旅行當天改成跟著現在時間走
// - 小旅人（華麗版）：一站一站往前，圖示跟著交通方式換
// 樣子和時間都在 css/motion.css，這裡只決定什麼時候加上哪個 class。
import { fx, onFx } from './fx.js';
import { ic, KIND_ICON, MODE } from './icons.js';
import { todayISO } from './nowitem.js';

const LINE_AT = .46;            // 看到畫面的這個高度，算「走到」那一站
let ctx = null;
let page = null, timeline = null;
let ink = null, trav = null;
let rows = [];
let active = null;              // 走到第幾站；null＝還沒畫過，-1＝第一站都還沒到
let io = null, ro = null;
let ticking = false, lastY = 0, lastT = 0, speed = 0;

export function initReveal(c) {
  ctx = c;
  io = new IntersectionObserver(onSeen, { rootMargin: '0px 0px 6% 0px' });
  window.addEventListener('routed', (e) => attach(e.detail));
  window.addEventListener('dayredrawn', () => attach({ first: false, dayToDay: true }));      // 同一天原地重畫
  window.addEventListener('minute', () => { if (timeline && isToday()) { active = null; walk(); } });
  window.addEventListener('scroll', onScroll, { passive: true });
  // 字型載好、轉向、卡片長高都會讓每一站的位置改變，墨線要跟著重算
  ro = new ResizeObserver(() => { active = null; walk(); });
  onFx(() => { detach(); attach({ first: false, dayToDay: true }); });
}

function detach() {
  io.disconnect();
  ro.disconnect();
  ink?.remove(); trav?.remove();
  ink = trav = null;
  page?.querySelectorAll('.rv, .passed').forEach(el => el.classList.remove('rv', 'passed'));
  rows = []; active = null;
}

function attach({ first, dayToDay }) {
  detach();
  page = document.querySelector('#outlet > .day-page');
  timeline = page?.querySelector('.timeline') || null;
  if (!timeline || !fx.at('a')) return;
  collect(first ? 'open' : (dayToDay ? 'turn' : 'back'));
  if (page.fill) page.addEventListener('dayfilled', () => collect('fill'), { once: true });

  ink = document.createElement('span');
  ink.className = 'tl-ink';
  ink.setAttribute('aria-hidden', 'true');
  timeline.prepend(ink);
  if (fx.at('c')) {
    trav = document.createElement('span');
    trav.className = 'tl-trav';
    trav.setAttribute('aria-hidden', 'true');
    timeline.prepend(trav);
  }
  ro.observe(timeline);
  walk();
}

/* ---------- 卡片滑入 ---------- */
function collect(why) {
  const all = [...timeline.querySelectorAll('.tl-row, .segdiv')];
  const fresh = all.filter(el => !rows.includes(el));
  const h = innerHeight;
  const tops = fresh.map(el => el.getBoundingClientRect().top);      // 先全部量完再加 class，瀏覽器只要排版一次
  let i = 0;
  fresh.forEach((el, k) => {
    const top = tops[k];
    if (top > h * .96) { el.classList.add('rv'); io.observe(el); }
    else if (why === 'open' && top > 0) {               // 剛打開 App：看得到的這幾張依序進來
      el.classList.add('rv'); el.style.setProperty('--i', i++);
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('rv')));
    }
  });
  rows = all;
  active = null;
  if (why === 'fill') requestAnimationFrame(walk); else walk();
}
function onSeen(entries) {
  const rush = speed > 2.4;                            // 甩很快：不要讓卡片一直在「正要出現」
  entries.forEach(en => {
    if (!en.isIntersecting) return;
    const el = en.target;
    io.unobserve(el);
    if (rush || en.boundingClientRect.top < 0) el.classList.add('rv-now');
    el.classList.remove('rv');
  });
}

/* ---------- 墨線與小旅人 ---------- */
const isToday = () => page && ctx.data.days.find(d => d.n === Number(page.dataset.day))?.date === todayISO();
const stopsOf = () => rows.filter(el => el.classList.contains('tl-row'));
const dotY = (row) => row.offsetTop + (row.classList.contains('move') ? 24 : 19);

function onScroll() {
  const now = performance.now(), y = scrollY;
  speed = Math.abs(y - lastY) / Math.max(1, now - lastT);
  lastY = y; lastT = now;
  if (!timeline || ticking) return;
  ticking = true;
  requestAnimationFrame(() => { ticking = false; walk(); });
}

function walk() {
  if (!timeline?.isConnected || !ink) return;
  const stops = stopsOf();
  if (!stops.length) return;
  const top = timeline.getBoundingClientRect().top;
  let i = -1, y = 0;
  if (isToday()) {
    [i, y] = byClock(stops);
  } else {
    const at = innerHeight * LINE_AT - top;
    while (i + 1 < stops.length && dotY(stops[i + 1]) <= at) i++;
    // 捲到最底也要走得到最後一站
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 40) i = stops.length - 1;
    y = i >= 0 ? dotY(stops[i]) : dotY(stops[0]);
  }
  if (i === active) return;
  stops.forEach((el, k) => el.classList.toggle('passed', k <= i));
  const first = active === null;
  active = i;
  const y0 = dotY(stops[0]);
  ink.style.top = `${y0}px`;
  ink.style.height = `${Math.max(0, dotY(stops[stops.length - 1]) - y0)}px`;
  const full = parseFloat(ink.style.height) || 1;
  ink.classList.toggle('still', first);
  ink.style.transform = `scaleY(${Math.max(0, y - y0) / full})`;
  if (trav) {
    trav.classList.toggle('still', first);
    trav.style.transform = `translate3d(0,${y - 39}px,0)`;      // 針尖停在路線點上緣
    const name = iconOf(stops[Math.max(0, i)]);
    if (trav.dataset.ic !== name) { trav.dataset.ic = name; trav.innerHTML = `<b>${ic(name, 'sm')}</b>`; }
  }
}

// 旅行當天：照現在時間，走到兩站之間的哪裡就停在哪裡
function byClock(stops) {
  const now = new Date();
  const m = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const timed = [];
  stops.forEach((el, k) => {
    const t = /(\d{1,2}):(\d{2})/.exec(el.querySelector('.tl-time')?.textContent || '');
    if (t) timed.push([k, Number(t[1]) * 60 + Number(t[2])]);
  });
  if (!timed.length || m < timed[0][1]) return [-1, dotY(stops[0])];
  let j = 0;
  while (j + 1 < timed.length && timed[j + 1][1] <= m) j++;
  const [k, t0] = timed[j];
  const a = dotY(stops[k]);
  if (j + 1 >= timed.length) return [stops.length - 1, dotY(stops[stops.length - 1])];
  const [k2, t1] = timed[j + 1];
  return [k, a + (dotY(stops[k2]) - a) * Math.min(1, (m - t0) / Math.max(1, t1 - t0))];
}

function iconOf(row) {
  const cap = row?.querySelector('.mode-cap')?.dataset.mode;
  if (cap) return (MODE[cap] || MODE.walk)[1];
  return KIND_ICON[row?.dataset.kind] || 'walk';
}
