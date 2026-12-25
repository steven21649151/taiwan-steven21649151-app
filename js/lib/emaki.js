// 換一天：左右滑、點路線點、按鍵盤左右鍵，都走這裡。
//
// 整個動畫只有一個數字在動：pos（0＝第一天 … 2＝第三天，中間是小數）。
// 新一天的紙、竹捲軸、頁首的全景長卷、路線上的花磚，位置全部由 pos 算出來，所以手指停在哪裡就停在哪裡。
//
//   低調 a：新的一天像一張紙推進來
//   適中 b：竹捲軸從邊緣滾過去，把新的一天攤開；頁首長卷跟著橫移
//   華麗 c：同上，長卷再分四層遠近
//   關閉 off：左右滑一樣能換天，只是直接換
//
// 只動 transform／opacity（交給合成器），不會讓版面重排。前後一天在空檔時先建好，手指一動就能跟上。
import { fx, onFx, buzz } from './fx.js';
import { panoramaHtml, brandCloud, SCENE_W, SPEED } from './panorama.js';
import { buildDayPage, isFresh, HEAD_ROWS } from '../views/itinerary.js';
import { iconize } from './icons.js';

const EDGE = 24;            // 離螢幕邊緣這麼近的滑動留給手機的「返回」手勢
const SLOP = 10;            // 移動超過這麼多才判斷方向
const EASE = 'cubic-bezier(.2,.75,.25,1)';

let ctx = null;
let hero, topbar, page, line, mark;
let layers = [];            // 頁首長卷的圖層
let pos = 0;                // 目前位置（第幾天，從 0 開始，可以是小數）
let sheets = {};            // { next, prev }：兩張先鋪好的紙
let pending = null;         // 動畫播完、等 router 拿去放進畫面的那一頁
let drag = null;
let settling = null;        // 正在滑到底（或彈回去）的動畫
let moving = null;          // 已經換網址、等 router 把那一天畫出來：{ to, then: 畫好之後接著做的事 }

const days = () => ctx.data.days;
const curIndex = () => Math.max(0, days().findIndex(d => d.n === window.__currentDay));
const headed = () => (moving ? moving.to : curIndex());      // 正要去的那一天；沒有在換就是目前這天
const onDayPage = () => !line.hidden;

export function initEmaki(c) {
  ctx = c;
  hero = document.getElementById('hero');
  topbar = document.querySelector('.topbar');
  page = document.querySelector('.page');
  line = document.getElementById('routeline');
  mark = document.createElement('span');
  mark.className = 'rl-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24"><circle class="rm-disc" cx="12" cy="12" r="11"/><g class="rm-tile">${[0, 90, 180, 270].map(a => `<path d="M0 0C-4.6 -2.6 -4 -7 0 -8.4C4 -7 4.6 -2.6 0 0z" transform="translate(12 12) rotate(${a})"/>`).join('')}<circle class="rm-core" cx="12" cy="12" r="1.7"/></g></svg>`;
  line.append(mark);

  mountPano();
  onFx(() => { mountPano(); dropSheets(); prepareSoon(); });
  window.addEventListener('resize', () => { if (!drag) { place(pos); dropSheets(); prepareSoon(); } });
  window.addEventListener('routed', onRouted);

  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  window.addEventListener('pointercancel', onCancel, { passive: true });
  // 用滑鼠拖完放開時，瀏覽器會再補一個 click：剛拖過就不要當成點擊
  window.addEventListener('click', (e) => { if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);
  line.addEventListener('click', onDotClick);
  window.addEventListener('keydown', onKey);
}

/** router 用：滑動換日已經建好的頁面（用過就清掉） */
export function takePage() { const p = pending; pending = null; return p; }

function onRouted(e) {
  const { route } = e.detail;
  const then = moving?.then;
  clearTimeout(moving?.timer);
  moving = null;
  hideSheets();
  if (route.view !== 'home' && route.view !== 'day') { drag = null; document.documentElement.classList.remove('turning'); return; }
  pos = curIndex();
  place(pos);
  arrive();
  // 連續滑兩下：第二下的手指已經在畫面上（或已經放開），這一天畫好了就接著做
  if (then) then();
  else if (drag?.on) follow();
  else prepareSoon();
}

/* ---------- 頁首的全景長卷 ---------- */
function mountPano() {
  const want = fx.at('b');
  const parallax = fx.at('c');
  let box = hero.querySelector('.pano');
  hero.classList.toggle('has-pano', want);
  if (!want) { box?.remove(); hero.querySelector('.brand-cloud')?.remove(); layers = []; place(pos); return; }
  if (!box) {
    hero.querySelector('.hero-brand').insertAdjacentHTML('afterbegin', brandCloud());
    box = document.createElement('div');
    box.className = 'pano';
    box.setAttribute('aria-hidden', 'true');
    hero.prepend(box);
  }
  if (box.dataset.par !== String(parallax)) {
    box.dataset.par = String(parallax);
    // 適中版四層包在一起移動（一個合成層）；華麗版各走各的
    box.innerHTML = `<div class="pano-sky"><i class="sk-orb"></i><i class="sk-stars"></i></div>${parallax ? panoramaHtml({ parallax }) : `<div class="pano-one" data-l="main">${panoramaHtml({ parallax })}</div>`}`;
    layers = [...box.querySelectorAll(parallax ? '.pano-l' : '.pano-one')];
  }
  place(pos);
}
// 停在一天時，那一天場景的右緣對齊頁首右緣；螢幕寬窄只影響左邊看到多少
const panoX = (p, name) => (hero.clientWidth || page.clientWidth) - SCENE_W - p * SCENE_W * (fx.at('c') ? SPEED[name] : 1);

// 換到某一天：讓那一天的小圖動一下（車子開進來、提燈晃一下…，樣式在 css/toys.css）
let arriveTimer = 0;
function arrive() {
  const box = hero.querySelector('.pano');
  if (!box) return;
  const n = String(curIndex() + 1);
  clearTimeout(arriveTimer);
  box.querySelectorAll('.pz.on').forEach(el => { if (el.dataset.n !== n) el.classList.remove('on'); });
  arriveTimer = setTimeout(() => box.querySelectorAll(`.pz[data-n="${n}"]`).forEach(el => el.classList.add('on')), 120);
}

/* ---------- 由 pos 算出所有東西的位置 ---------- */
const dotX = (p) => { const w = (line.clientWidth - 32) / days().length; return 16 + w * (p + .5) - 12; };
const markT = (p) => `translate3d(${dotX(p)}px,0,0) rotate(${p * 180}deg)`;
const TILT = { far: -5, mist: -10, main: 0, front: 14 };       // 華麗版：手機傾斜時各層錯開幾 px
let tilt = 0;
const layerT = (el, p) => `translate3d(${panoX(p, el.dataset.l) + tilt * (TILT[el.dataset.l] || 0)}px,0,0)`;
/** 手機傾斜的程度 -1…1（js/lib/sky.js 給） */
export function setTilt(t) {
  tilt = t;
  if (!drag && !settling && !hero.hidden && scrollY < hero.offsetHeight) layers.forEach(el => { el.style.transform = layerT(el, pos); });
}

function place(p) {
  if (!line.hidden) mark.style.transform = markT(p);
  if (!hero.hidden) layers.forEach(el => { el.style.transform = layerT(el, p); });
}

/* ---------- 前後一天的紙 ---------- */
let prepTimer = 0;
function prepareSoon() {
  clearTimeout(prepTimer);
  if (document.hidden || !fx.at('a')) return;      // 關閉動態時直接換，不用先建
  prepTimer = setTimeout(() => {
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1));
    const free = () => onDayPage() && !drag && !settling && !moving;
    idle(() => { if (free()) { sheetFor(1); idle(() => { if (free()) sheetFor(-1); }); } });
  }, 500);
}
function dropSheets() { Object.values(sheets).forEach(s => s.el.remove()); sheets = {}; }
function hideSheets() {
  Object.values(sheets).forEach(s => { s.el.classList.remove('show'); });
  dropSheets();
}

// dir：+1 下一天、-1 前一天；to：要去第幾天（從 0 開始，跳著點的時候會隔好幾天）
function sheetFor(dir, to = curIndex() + dir) {
  const key = dir > 0 ? 'next' : 'prev';
  const had = sheets[key];
  const day = days()[to];
  if (had && had.to === to && had.from === curIndex() && had.level === fx.level && (!had.built || isFresh(had.built, day, ctx))) return had;
  had?.el.remove();
  const el = document.createElement('div');
  el.className = `emaki ${key}${fx.at('b') ? ' roll' : ' slide'}`;
  el.innerHTML = `<div class="em-shade"></div><div class="em-outer"><div class="em-inner"></div></div><div class="em-rod" aria-hidden="true"><i></i></div>`;
  const inner = el.querySelector('.em-inner');
  let built = null;
  if (day) {
    built = buildDayPage(day, ctx, { rows: HEAD_ROWS });
    built.inert = true;
    inner.append(built);
  } else {
    el.classList.add('end');
    inner.innerHTML = `<div class="em-end"><span><b>巻</b><b>${dir > 0 ? '末' : '首'}</b></span></div>`;
  }
  el.iconized = true;                      // 下面自己換圖示；搬進畫面時就不用再整頁跑一次（見 icons.js）
  document.body.append(el);
  if (built) { iconize(built); built.iconized = true; }
  const s = { key, dir, to, from: curIndex(), level: fx.level, el, inner, built,
    outer: el.querySelector('.em-outer'), rod: el.querySelector('.em-rod'), shade: el.querySelector('.em-shade') };
  sheets[key] = s;
  measure(s);
  return s;
}
function measure(s) {
  const r = page.getBoundingClientRect();
  const top = Math.max(0, Math.round(topbar.getBoundingClientRect().bottom));
  s.w = r.width;
  // 紙上的散點花紋跟底下固定的那張對齊，換好之後才不會跳一下
  s.inner.style.backgroundPosition = `${-r.left}px ${-(top + 80)}px`;
  Object.assign(s.el.style, { left: `${r.left}px`, width: `${r.width}px`, top: `${top}px`, height: `${Math.max(120, innerHeight - top)}px` });
}

// q：這張紙攤開的比例 0→1
function sheetT(s, q) {
  const x = s.dir > 0 ? s.w * (1 - q) : -s.w * (1 - q);
  const roll = s.el.classList.contains('roll');
  return {
    outer: `translate3d(${x}px,0,0)`,
    inner: `translate3d(${roll ? -x : 0}px,0,0)`,
    rod: `translate3d(${s.dir > 0 ? x - 11 : x + s.w - 11}px,0,0)`,
    shade: String(q * (roll ? .16 : .1)),
  };
}
function drawSheet(s, q) {
  const t = sheetT(s, q);
  s.outer.style.transform = t.outer;
  s.inner.style.transform = t.inner;
  s.rod.style.transform = t.rod;
  s.shade.style.opacity = t.shade;
}
function show(s) { measure(s); drawSheet(s, 0); s.el.classList.add('show'); }

/* ---------- 手指左右滑 ---------- */
let swallow = false;
const blocked = (t) => !t.closest?.('.day-page, #hero, #routeline') || t.closest('input,textarea,select,[contenteditable]');

function onDown(e) {
  swallow = false;
  if (!e.isPrimary || (e.pointerType === 'mouse' && (e.button !== 0 || !e.target.closest?.('#hero')))) return;
  if (!onDayPage() || blocked(e.target)) return;
  if (e.pointerType !== 'mouse' && (e.clientX < EDGE || e.clientX > innerWidth - EDGE)) return;
  if (settling) settling.finish();
  drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false, track: [[e.timeStamp, e.clientX]], dx: 0, sheet: null };
}

function onMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
  if (!drag.on) {
    if (Math.hypot(dx, dy) < SLOP) return;
    if (Math.abs(dx) < Math.abs(dy) * 1.3) { drag = null; return; }      // 是上下捲
    drag.on = true;
    drag.x0 += Math.sign(dx) * SLOP;                                     // 從判定的那一刻開始算，不會跳一下
    document.documentElement.classList.add('turning');
  }
  drag.dx = e.clientX - drag.x0;
  drag.track.push([e.timeStamp, e.clientX]);
  if (drag.track.length > 8) drag.track.shift();
  if (!drag.raf) drag.raf = requestAnimationFrame(follow);
}

function follow() {
  if (!drag) return;
  drag.raf = 0;
  if (!fx.at('a') || moving) return;       // 關閉動態：放開時才直接換；上一天還沒畫好：畫好時 onRouted 會再叫一次
  const dir = drag.dx < 0 ? 1 : -1;
  if (drag.dx === 0 && !drag.sheet) return;
  if (!drag.sheet || drag.sheet.dir !== dir) {
    drag.sheet?.el.classList.remove('show');
    drag.sheet = sheetFor(dir);
    show(drag.sheet);
  }
  const s = drag.sheet;
  let q = Math.min(1, Math.abs(drag.dx) / s.w);
  if (!s.built) q = Math.min(.2, q * .32);  // 沒有下一天了：拉一點點就拉不動
  drag.q = q;
  drawSheet(s, q);
  place(pos + dir * q);
}

function onUp(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  cancelAnimationFrame(d.raf);
  document.documentElement.classList.remove('turning');
  if (!d.on || !onDayPage()) return;
  swallow = e.pointerType === 'mouse';
  setTimeout(() => { swallow = false; }, 60);
  const [t0, x0] = d.track[0];
  const [t1, x1] = d.track[d.track.length - 1];
  const v = e.timeStamp - t1 > 90 ? 0 : (x1 - x0) / Math.max(1, t1 - t0);    // px/ms；停住再放開就不算甩
  const dir = d.dx < 0 ? 1 : -1;
  const w = page.clientWidth;
  const to = headed() + dir;
  const yes = days()[to] && Math.abs(d.dx) > 24 && (Math.abs(d.dx) > w * .28 || (Math.sign(v) === -dir && Math.abs(v) > .45));
  if (d.sheet) settle(d.sheet, d.q || 0, yes ? 1 : 0, Math.abs(v));
  else if (yes) go(to);                    // 甩得很快、紙還沒出來就放開了
}
function onCancel(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  cancelAnimationFrame(d.raf);
  document.documentElement.classList.remove('turning');
  if (d.sheet) settle(d.sheet, d.q || 0, 0, 0);
}

/* ---------- 放開之後：滑到底或彈回去 ---------- */
function settle(s, q0, q1, speed = 0, ms = 0) {
  const from = pos + s.dir * q0 * Math.abs(s.to - s.from || 1);
  const target = q1 ? s.to : pos;
  const rest = Math.abs(q1 - q0) * s.w;
  const dur = ms || Math.round(Math.min(420, Math.max(160, speed > .3 ? rest / speed * 1.6 : 340)));
  const a = sheetT(s, q0), b = sheetT(s, q1);
  const opt = { duration: dur, easing: EASE, fill: 'forwards' };
  const anims = [
    s.outer.animate({ transform: [a.outer, b.outer] }, opt),
    s.inner.animate({ transform: [a.inner, b.inner] }, opt),
    s.rod.animate({ transform: [a.rod, b.rod] }, opt),
    s.shade.animate({ opacity: [a.shade, b.shade] }, opt),
    mark.animate({ transform: [markT(from), markT(target)] }, opt),
    ...(hero.hidden ? [] : layers.map(el => el.animate({ transform: [layerT(el, from), layerT(el, target)] }, opt))),
  ];
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    settling = null;
    if (q1) {
      pos = target;
      drawSheet(s, 1);
      place(pos);
      anims.forEach(x => x.cancel());
      if (fx.at('b')) buzz(8);
      commit(s.to, s.built);
    } else {
      place(pos);
      anims.forEach(x => x.cancel());
      s.el.classList.remove('show');
    }
  };
  settling = { finish: end };
  anims[0].finished.then(end).catch(() => {});
  setTimeout(end, dur + 120);               // 分頁在背景時動畫不會結束，保底
}

function commit(to, built = null) {
  if (built) { built.inert = false; pending = built; }
  const hash = `#/day/${days()[to].n}`;
  if (location.hash === hash) return;
  clearTimeout(moving?.timer);
  moving = { to, then: null, timer: setTimeout(() => { moving = null; }, 4000) };      // 保底：萬一沒畫出來，也不會從此滑不動
  location.hash = hash;
}

/* ---------- 點路線點、鍵盤左右鍵 ---------- */
function go(to) {
  if (settling) settling.finish();         // 還在換上一天：先直接到位
  if (to === headed() || !days()[to]) return;
  if (!fx.at('a') || document.hidden) { commit(to); return; }
  if (moving) { moving.then = () => go(to); return; }
  const from = curIndex();
  const s = sheetFor(to > from ? 1 : -1, to);
  show(s);
  const far = Math.abs(to - from);
  nextFrame(() => settle(s, 0, 1, 0, fx.at('b') ? 460 + far * 70 : 260));
}
// 下一個畫面再做；手機太忙、畫面沒在更新時也不會卡住
function nextFrame(fn) {
  let done = false;
  const run = () => { if (!done) { done = true; fn(); } };
  requestAnimationFrame(run);
  setTimeout(run, 200);
}
function onDotClick(e) {
  const a = e.target.closest('a[data-day]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const to = days().findIndex(d => d.n === Number(a.dataset.day));
  if (!settling && !moving && to === curIndex()) return;      // 目前這天：router 會捲回最上面
  e.preventDefault();
  go(to);
}
function onKey(e) {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !onDayPage()) return;
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  if (e.target.closest?.('input,textarea,select,[contenteditable]') || document.querySelector('.ro-sheet, .lsh-sheet, .cap-sheet, dialog[open]')) return;
  if (settling) settling.finish();
  go(headed() + (e.key === 'ArrowRight' ? 1 : -1));
}
