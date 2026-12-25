// 場景：竹葉飄落（一般版）、細雨（雨天版）、竹葉雨（華麗版搖一搖）。
// 整個 App 只用一張畫布，蓋在內容上面、分頁列下面，不擋點擊。
//
//   低調 a：打開 App、換一天時飄幾片，飄完就停（之後完全不耗電）
//   適中 b：一直有幾片在飄，每秒 30 格；手指捲動時竹葉會跟著被風帶動
//   華麗 c：遠中近三層、每秒 60 格；竹葉會停在卡片上，手指靠近會被撥開，雨滴有漣漪
//
// 省電：25 秒沒碰畫面就不再長出新的竹葉，畫面上的幾秒內淡掉，之後整個停住；切到別的 App 立刻停。
import { fx, onFx, buzz } from './fx.js';
import { onShake } from './shake.js';

const IDLE_MS = 25000;
const SPEC = {
  a: { petals: 7, drops: 16, fps: 30, once: true },
  b: { petals: 10, drops: 30, fps: 30 },
  c: { petals: 20, drops: 46, fps: 60 },
};
const CARDS_MAX = 12;             // 停在卡片上的竹葉最多幾片

let ctx = null;
let cv = null, g = null;
let W = 0, H = 0, dpr = 1;
let sprites = null;
let petals = [], drops = [], rings = [];
let raf = 0, last = 0, spawnUntil = 0, onceLeft = 0;
let wind = 0, scrollKick = 0, lastY = 0;
let finger = null, cards = [], cardsAt = 0;

const rainy = () => ctx.data.plan === 'rain';
const spec = () => SPEC[fx.level];
const rnd = (a, b) => a + Math.random() * (b - a);
const dark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };

export function initScene(c) {
  ctx = c;
  document.documentElement.dataset.weather = rainy() ? 'rain' : 'clear';     // 頁首長卷的天色（css/toys.css）
  onFx(restart);
  window.addEventListener('routed', (e) => { if (e.detail.first || e.detail.dayToDay) wake(true); else wake(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else wake(); armShake(); });
  window.addEventListener('scroll', () => {
    const y = scrollY;
    scrollKick += (y - lastY);
    lastY = y;
    wake();
  }, { passive: true });
  window.addEventListener('pointerdown', (e) => { finger = { x: e.clientX, y: e.clientY }; wake(); }, { passive: true });
  window.addEventListener('pointermove', (e) => { if (finger || e.pointerType === 'mouse') finger = { x: e.clientX, y: e.clientY }; }, { passive: true });
  const lift = (e) => { if (e.pointerType !== 'mouse') finger = null; };
  window.addEventListener('pointerup', lift, { passive: true });
  window.addEventListener('pointercancel', lift, { passive: true });
  window.addEventListener('resize', () => { if (cv) size(); });
  new MutationObserver(() => { sprites = null; }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  restart();
}

// 華麗版：搖一搖手機就是一場竹葉雨（iPhone 要先在好籤裡按過「開啟搖手機」）
let offShake = null, shookAt = 0;
function armShake() {
  offShake?.(); offShake = null;
  if (!fx.at('c') || document.hidden) return;
  offShake = onShake(() => {
    if (document.querySelector('dialog[open]') || performance.now() - shookAt < 3500) return;      // 好籤打開時，搖是給籤筒用的
    shookAt = performance.now();
    flurry(90);
  }, 30);
}

function restart() {
  stop();
  armShake();
  petals = []; drops = []; rings = [];
  if (!fx.at('a')) { cv?.remove(); cv = g = null; document.querySelectorAll('.rest-petal').forEach(e => e.remove()); return; }
  wake(true);
}

/** 有人在用：讓場景繼續（或重新開始）。fresh＝剛開 App 或換了一天 */
function wake(fresh = false) {
  const s = spec();
  if (!s || document.hidden) return;
  rest(false);
  if (s.once) { if (!fresh) return; onceLeft = rainy() ? 0 : s.petals; spawnUntil = performance.now() + (rainy() ? 4500 : 12000); }
  else spawnUntil = performance.now() + IDLE_MS;
  if (!raf) start();
}

// 有一陣子沒人碰：頁首的小動畫、燈光也一起暫停（css/toys.css 的 html.still）
let restTimer = 0;
function rest(on) {
  clearTimeout(restTimer);
  document.documentElement.classList.toggle('still', on);
  if (!on) restTimer = setTimeout(() => rest(true), IDLE_MS);
}

function start() {
  if (!cv) {
    cv = document.createElement('canvas');
    cv.className = 'fx-scene';
    cv.setAttribute('aria-hidden', 'true');
    document.body.append(cv);
    g = cv.getContext('2d');
    size();
  }
  last = performance.now();
  raf = requestAnimationFrame(tick);
}
function stop() { cancelAnimationFrame(raf); raf = 0; }
function size() {
  W = cv.clientWidth; H = cv.clientHeight;
  dpr = Math.min(devicePixelRatio || 1, fx.at('c') ? 2 : 1.5);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  sprites = null;
}

/* ---------- 竹葉的圖：先畫好幾張小圖，之後只搬圖，不用每格重畫曲線 ---------- */
function makeSprites() {
  const night = dark();
  const tones = night
    ? [['#8DBB7A', '#5F8F58'], ['#B9C878', '#8A9C4C'], ['#6FA06A', '#47754A']]
    : [['#A9CF92', '#6FA25F'], ['#D6DD8E', '#A9B454'], ['#8DBB7A', '#548350']];
  return tones.map(([a, b]) => {
    const R = 22;
    const c = document.createElement('canvas');
    c.width = c.height = Math.round(R * 2 * dpr);
    const x = c.getContext('2d');
    x.scale(dpr, dpr);
    x.translate(R, R);
    const grad = x.createLinearGradient(0, 16, 0, -16);
    grad.addColorStop(0, b); grad.addColorStop(.55, a);
    x.fillStyle = grad;
    // 竹葉：兩頭尖、中間一條葉脈
    x.beginPath();
    x.moveTo(0, 19);
    x.bezierCurveTo(-6.5, 9, -5.5, -6, 0, -19);
    x.bezierCurveTo(5.5, -6, 6.5, 9, 0, 19);
    x.fill();
    x.strokeStyle = b; x.globalAlpha = .8; x.lineWidth = .8;
    x.beginPath(); x.moveTo(0, 18); x.lineTo(0, -14); x.stroke();
    return c;
  });
}

function newPetal(anywhere = false) {
  const c = fx.at('c');
  // z：0 遠（小、淡、慢）→ 1 近（大、快）
  const z = c ? Math.random() ** 1.3 : rnd(.35, .7);
  return {
    x: rnd(-.05, 1.2) * W, y: anywhere ? rnd(-.1, .9) * H : rnd(-60, -14),
    z, s: (c ? .26 + z * .62 : .3 + z * .28), a: .5 + z * .42,
    vy: 22 + z * 46, vx: -(8 + z * 20), sway: rnd(10, 26), sp: rnd(.6, 1.3), ph: rnd(0, 6.28),
    rot: rnd(0, 6.28), vr: rnd(-1.1, 1.1), tw: rnd(.9, 2.1), tone: (Math.random() * 3) | 0, px: 0, py: 0,
  };
}
// first：剛開始下的那一批，高低錯開很多，才不會像一整片簾子一起掉下來
const newDrop = (first) => { const z = Math.random(); return { x: rnd(0, 1.15) * W, y: first ? rnd(-H, -10) : rnd(-120, -10), z, v: 620 + z * 420, len: 10 + z * 14 }; };

/* ---------- 每一格 ---------- */
function tick(now) {
  const s = spec();
  if (!s || document.hidden) { raf = 0; return; }
  raf = requestAnimationFrame(tick);
  if (now - last < 1000 / s.fps - 4) return;
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  if (!sprites) sprites = makeSprites();

  const growing = now < spawnUntil;
  // 風：很慢的起伏＋捲動帶來的一陣
  const kick = Math.max(-60, Math.min(60, scrollKick));
  scrollKick = 0;
  wind += ((Math.sin(now / 3100) * 16 + Math.sin(now / 1370) * 7) - wind) * Math.min(1, dt * 1.5);

  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  if (rainy()) rain(s, dt, growing, kick);
  const left = bloom(s, dt, growing, kick, now);

  // 沒有東西要畫了就停，等下次有人碰畫面再開始
  if (!growing && !left && !drops.length && !rings.length) { g.clearRect(0, 0, W, H); stop(); }
}

function bloom(s, dt, growing, kick, now) {
  const want = s.once || rainy() ? 0 : s.petals;       // 雨天版只下雨，竹葉只在竹葉雨時出現
  if (growing) {
    if (s.once) { while (onceLeft > 0) { const p = newPetal(); p.y -= rnd(0, 220); petals.push(p); onceLeft--; } }
    else if (petals.length < want && Math.random() < dt * (petals.length < want / 2 ? 3 : 1.2)) petals.push(newPetal());
  }
  const deep = fx.at('c');
  if (deep && now - cardsAt > 600) { cardsAt = now; readCards(); }
  let keep = 0;
  for (let i = 0; i < petals.length; i++) {
    const p = petals[i];
    p.ph += dt * p.sp;
    if (!growing && (p.a -= dt * .13) <= 0) continue;      // 沒人在看了：慢慢淡掉
    const y0 = p.y;
    p.px *= 1 - Math.min(1, dt * 1.8); p.py *= 1 - Math.min(1, dt * 1.8);
    if (deep && finger) {
      const dx = p.x - finger.x, dy = p.y - finger.y, d2 = dx * dx + dy * dy;
      if (d2 < 8100 && d2 > 1) { const d = Math.sqrt(d2), f = (1 - d / 90) * 900 * dt; p.px += dx / d * f; p.py += dy / d * f; }
    }
    p.x += (p.vx + wind * (.5 + p.z) + Math.cos(p.ph) * p.sway + p.px) * dt;
    p.y += (p.vy + Math.sin(p.ph * 2) * 9 + p.py) * dt - kick * (.12 + p.z * .28);
    p.rot += (p.vr + wind * .01 + p.px * .01) * dt;
    if (deep && p.z > .25 && p.z < .8 && y0 < p.y && land(p, y0)) continue;
    if (p.y > H + 30 || p.x < -40 || p.x > W + 90 || p.y < -400) {
      if (growing && petals.length <= want) Object.assign(p, newPetal()); else continue;
    }
    const flip = Math.cos(p.ph * p.tw);
    const c = Math.cos(p.rot) * p.s * dpr, n = Math.sin(p.rot) * p.s * dpr;
    const sy = .28 + .72 * Math.abs(flip);
    g.setTransform(c, n, -n * sy, c * sy, p.x * dpr, p.y * dpr);
    g.globalAlpha = p.a;
    g.drawImage(sprites[p.tone], -22, -22, 44, 44);
    petals[keep++] = p;
  }
  petals.length = keep;
  g.globalAlpha = 1;
  return keep;
}

function rain(s, dt, growing, kick) {
  if (growing) while (drops.length < s.drops) drops.push(newDrop(true));
  const deep = fx.at('c');
  g.strokeStyle = dark() ? 'rgba(190,214,222,.34)' : 'rgba(84,116,128,.34)';
  g.lineWidth = 1;
  g.beginPath();
  let keep = 0;
  for (const d of drops) {
    d.y += d.v * dt - kick * .5;
    d.x -= d.v * .13 * dt;
    if (d.y > H * (deep ? .55 + d.z * .45 : 1.05)) {
      if (deep && rings.length < 14 && d.y < H + 20) rings.push({ x: d.x, y: d.y, t: 0 });
      if (!growing) continue;
      Object.assign(d, newDrop());
    }
    g.moveTo(d.x, d.y); g.lineTo(d.x + d.len * .13, d.y - d.len);
    drops[keep++] = d;
  }
  drops.length = keep;
  g.stroke();
  if (!deep) return;
  let k = 0;
  for (const r of rings) {
    r.t += dt / .6;
    if (r.t >= 1) continue;
    g.globalAlpha = (1 - r.t) * .8;
    g.beginPath(); g.ellipse(r.x, r.y, 2 + r.t * 13, 1 + r.t * 4.5, 0, 0, 6.29); g.stroke();
    rings[k++] = r;
  }
  rings.length = k;
  g.globalAlpha = 1;
}

/* ---------- 華麗版：竹葉停在卡片上 ---------- */
// 停下來的竹葉換成掛在卡片上的小元素，之後跟著卡片一起捲，不用畫布追位置
function readCards() {
  cards = [];
  document.querySelectorAll('#outlet .card, #outlet .day-header, #outlet .today-tips').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.top > 120 && r.top < H - 40 && r.width) cards.push({ el, l: r.left + 14, r: r.right - 14, t: r.top });
  });
}
function land(p, y0) {
  const hit = cards.find(c => y0 < c.t && p.y >= c.t && p.x > c.l && p.x < c.r);
  if (!hit || Math.random() > .5 || !hit.el.isConnected) return false;
  const r = hit.el.getBoundingClientRect();
  if (Math.abs(r.top - hit.t) > 3 || document.querySelectorAll('.rest-petal').length >= CARDS_MAX) return false;
  const i = document.createElement('i');
  i.className = 'rest-petal';
  i.dataset.t = p.tone;
  i.style.cssText = `left:${Math.round(p.x - r.left - 8)}px;--r:${Math.round(rnd(-70, 70))}deg;--s:${(.7 + p.z * .4).toFixed(2)};--w:${rnd(5, 11).toFixed(1)}s`;
  i.addEventListener('animationend', (e) => { if (e.animationName === 'petal-go') i.remove(); });
  hit.el.append(i);
  return true;
}

/** 竹葉雨：搖手機、滿願、蓋章時用。n 片從 (x,y) 噴出來；沒給位置就從右上吹進來 */
export function flurry(n = 60, at = null) {
  if (!fx.at('a') || document.hidden) return;
  if (!fx.at('b')) n = Math.min(n, 10);
  else if (!fx.at('c')) n = Math.min(n, 26);
  if (!raf) start();
  spawnUntil = Math.max(spawnUntil, performance.now() + (at ? 1500 : 6000));
  for (let i = 0; i < n; i++) {
    const p = newPetal();
    p.z = Math.random(); p.s = .24 + p.z * .5;
    if (at) {
      const a = rnd(0, 6.28), v = rnd(60, 330);
      p.x = at.x; p.y = at.y; p.px = Math.cos(a) * v; p.py = Math.sin(a) * v - 120;
    } else { p.x = rnd(.1, 1.4) * W; p.y = rnd(-260, -10); p.px = -rnd(60, 260); p.py = rnd(40, 220); }
    petals.push(p);
  }
  if (!at) buzz([14, 40, 14]);
}
