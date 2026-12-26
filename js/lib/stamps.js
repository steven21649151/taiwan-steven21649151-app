// 集章本：走過一站，在行程卡左邊的「印」蓋一枚印章；點蓋好的印會打開大張的紀念頁。
//
// - 存在 store 的 "stamps"（以景點 id 為鍵，值是蓋章時間），晴天版、雨天版共用
// - 出發前蓋的是「試蓋」，另外存在 "stamps.trial"、顏色比較淡，1/27 起自動作廢，正式的集章本從空白開始
// - 住宿沒有印
import { store } from './store.js';
import { escapeHtml } from './md.js';
import { fx, buzz } from './fx.js';
import { flurry } from './scene.js';
import { todayISO, TRIP_START } from './nowitem.js';
import { toast, shareFiles, withLock } from './ui.js';

const KEY = 'stamps', TRIAL = 'stamps.trial';

// seal：印面兩個字；shape：c 圓（廟）s 方（吃）p 花磚 h 六角（館、城）o 橢圓（動物、自然）
// brush：大張紀念頁的大字，| 只是分段，顯示時接成一行；note：最上面的小字
const TEMPLE = '參拜', FOOD = '好吃', HERE = '到此一遊';
export const STAMPS = {
  'wenzhang':       { seal: '牛湯', shape: 's', note: FOOD, brush: '文章|牛肉湯' },
  'anping-treehouse': { seal: '樹屋', shape: 'o', note: HERE, brush: '安平樹屋' },
  'anping-fort':    { seal: '古堡', shape: 'h', note: HERE, brush: '安平古堡' },
  'anping-street':  { seal: '老街', shape: 'h', note: HERE, brush: '安平老街' },
  'literature-museum': { seal: '文學', shape: 'h', note: HERE, brush: '臺灣|文學館' },
  'lihexing':       { seal: '蜜餞', shape: 'p', note: HERE, brush: '百年|蜜餞' },
  'xuejia':         { seal: '擔仔', shape: 's', note: FOOD, brush: '薛家|擔仔麵' },
  'dayu':           { seal: '大魚', shape: 'o', note: HERE, brush: '大魚的|祝福' },
  'hayashi':        { seal: '林百', shape: 'p', note: HERE, brush: '林百貨' },
  'zhuxinju':       { seal: '台菜', shape: 's', note: FOOD, brush: '筑馨居' },
  'yiweipin':       { seal: '碗粿', shape: 's', note: FOOD, brush: '一味品|碗粿' },
  'wonglaishan':    { seal: '鳳梨', shape: 'p', note: HERE, brush: '旺萊山' },
  'confucius':      { seal: '孔廟', shape: 'c', note: TEMPLE, brush: '台南孔廟' },
  'shennong':       { seal: '神農', shape: 'h', note: HERE, brush: '神農街' },
  'cicheng':        { seal: '米粿', shape: 's', note: FOOD, brush: '七誠|米粿' },
  'gukeng-tunnel':  { seal: '綠隧', shape: 'o', note: HERE, brush: '古坑|綠色隧道' },
  'chicken35-lugu': { seal: '甕雞', shape: 's', note: FOOD, brush: '甕缸雞' },
  'sunlinksea':     { seal: '杉林', shape: 'o', note: HERE, brush: '杉林溪' },
  'monster-village': { seal: '妖怪', shape: 'p', note: HERE, brush: '妖怪村' },
  'monster-dinner': { seal: '青山', shape: 's', note: FOOD, brush: '青山食堂' },
  'jiji':           { seal: '集集', shape: 'h', note: HERE, brush: '集集車站' },
  'checheng':       { seal: '車埕', shape: 'h', note: HERE, brush: '車埕' },
  'afengshi':       { seal: '合菜', shape: 's', note: FOOD, brush: '阿豐師' },
  'shuishe':        { seal: '日月', shape: 'o', note: HERE, brush: '日月潭' },
  'xiangshan':      { seal: '向山', shape: 'h', note: HERE, brush: '向山' },
  'haizhiwei':      { seal: '海味', shape: 's', note: FOOD, brush: '海之味' },
  'fault-park':     { seal: '斷層', shape: 'h', note: HERE, brush: '車籠埔|斷層' },
  'gushen':         { seal: '香菇', shape: 's', note: FOOD, brush: '菇神' },
};

/* ---------- 讀寫 ---------- */
export const isTrial = () => todayISO() < TRIP_START;
function load(key) { try { return JSON.parse(store.getItem(key) || '{}') || {}; } catch { return {}; } }
function save(key, v) { try { store.setItem(key, JSON.stringify(v)); } catch { /* 無痕模式等 */ } }
export function allStamps() {
  if (isTrial()) return load(TRIAL);
  try { if (store.getItem(TRIAL)) store.removeItem(TRIAL); } catch { /* 同上 */ }     // 出發了：試蓋的作廢
  return load(KEY);
}
function putStamp(id, on) {
  const all = allStamps();
  if (on) all[id] = new Date().toISOString(); else delete all[id];
  save(isTrial() ? TRIAL : KEY, all);
}

/** 某一天可以蓋的站（照行程順序、不重複） */
export function stopsOfDay(day) {
  const seen = new Set();
  return (day.items || []).filter(it => it.spotId && STAMPS[it.spotId] && !seen.has(it.spotId) && seen.add(it.spotId)).map(it => it.spotId);
}

/** 地方小（格子下面、紀念頁）時用的短名：去掉括號與「、」後面的補充 */
export const shortName = (s) => String(s).replace(/（.*?）|\(.*?\)/g, '').split(/[・｜、「]/)[0].trim();

/* ---------- 印章的圖 ---------- */
const PATHS = {
  c: 'M32 3a29 29 0 1 1 0 58a29 29 0 1 1 0-58z',
  s: 'M10 5h44q5 0 5 5v44q0 5-5 5H10q-5 0-5-5V10q0-5 5-5z',
  h: 'M32 3l26 14.5v29L32 61 6 46.5v-29z',
  o: 'M32 8c17 0 29 10 29 24S49 56 32 56 3 46 3 32 15 8 32 8z',
  p: 'M32 4C41 4 47 10 47 17C54 17 60 23 60 32S54 47 47 47C47 54 41 60 32 60S17 54 17 47C10 47 4 41 4 32S10 17 17 17C17 10 23 4 32 4z',
};
const INNER = { c: .86, s: .84, h: .84, o: .85, p: .82 };
function rng(id) { let h = 7; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296); }
export const tiltOf = (id) => Math.round((rng(id)() * 18 - 9) * 10) / 10;
const solid = (d) => d.note !== FOOD;                     // 廟、景點＝紅底白字；吃的＝白底紅字

// 印泥沒沾勻的小白點：多半在邊緣，每一枚固定長一樣
function flecks(id) {
  const r = rng(id + '印');
  return Array.from({ length: 10 }, () => { const a = r() * 6.28, d = 19 + r() * 9; return [32 + Math.cos(a) * d, 32 + Math.sin(a) * d * .82, .4 + r() * .9].map(v => Math.round(v * 10) / 10); });
}
// 印文兩個字的字級與上下位置
const FACE = { c: [22, 31, 53], s: [23, 30, 53.5], h: [21, 31, 52], o: [19, 30.5, 49.5], p: [18, 32, 50] };
export function sealSvg(id, size = 40) {
  const d = STAMPS[id];
  if (!d) return '';
  const k = INNER[d.shape];
  const [fs, y1, y2] = FACE[d.shape];
  return `<svg class="seal${solid(d) ? ' solid' : ''}" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" focusable="false">
    <path class="sl-a" d="${PATHS[d.shape]}"/><path class="sl-b" d="${PATHS[d.shape]}" transform="translate(${32 - 32 * k} ${32 - 32 * k}) scale(${k})"/>
    <text class="sl-t" x="32" y="${y1}" font-size="${fs}">${d.seal[0]}</text><text class="sl-t" x="32" y="${y2}" font-size="${fs}">${d.seal[1]}</text>
    ${flecks(id).map(([x, y, r]) => `<circle class="sl-f" cx="${x}" cy="${y}" r="${r}"/>`).join('')}</svg>`;
}

/** 蓋印位：行程卡時間下面的小格；big＝集章本裡的大格 */
const EMPTY = '<span class="st-e" aria-hidden="true">印</span>';
export function stampSlot(id, name, { big = false } = {}) {
  if (!STAMPS[id]) return '';
  const on = !!allStamps()[id];
  const cls = ['stamp-slot', big && 'big', on && 'on', isTrial() && 'trial'].filter(Boolean).join(' ');
  return `<button type="button" class="${cls}" data-stamp="${escapeHtml(id)}" data-name="${escapeHtml(name || '')}" style="--tilt:${tiltOf(id)}deg" aria-label="${on ? '看印章' : '蓋印章'}：${escapeHtml(name || '')}">${on ? sealSvg(id, big ? 60 : 40) : EMPTY}</button>`;
}

/* ---------- 蓋章 ---------- */
let ctx = null;
export function initStamps(c) {
  ctx = c;
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-stamp]');
    if (!b) return;
    e.preventDefault();
    const id = b.dataset.stamp;
    if (allStamps()[id]) openPage(id); else press(b, id);
  });
}

function press(btn, id) {
  putStamp(id, true);
  btn.classList.add('on', 'is-new');
  btn.setAttribute('aria-label', `看印章：${btn.dataset.name || ''}`);
  btn.innerHTML = sealSvg(id, btn.classList.contains('big') ? 60 : 40);
  setTimeout(() => btn.classList.remove('is-new'), 900);
  buzz([0, 90, 22]);
  const r = btn.getBoundingClientRect();
  const row = btn.closest('.tl-row')?.querySelector('.card');
  if (row && fx.at('b')) { row.classList.add('thump'); setTimeout(() => row.classList.remove('thump'), 500); }
  setTimeout(() => flurry(fx.at('c') ? 16 : 7, { x: r.left + r.width / 2, y: r.top + r.height / 2 }), fx.at('b') ? 170 : 60);

  const day = (ctx.data.days || []).find(d => stopsOfDay(d).includes(id));
  const stops = day ? stopsOfDay(day) : [];
  const all = allStamps();
  const full = stops.length && stops.every(s => all[s]);
  let first = false;
  try { first = isTrial() && !store.getItem('stamps.hint'); if (first) store.setItem('stamps.hint', '1'); } catch { /* 同上 */ }
  if (full) setTimeout(() => { flurry(70); toast(`滿願！第 ${day.n} 天的 ${stops.length} 枚都蓋好了`, 3000); }, 700);
  else if (first) toast('試蓋成功！1/27 出發那天會自動清空，正式開始', 3200);
  window.dispatchEvent(new CustomEvent('stamped', { detail: { id, on: true } }));
}

function remove(id) {
  putStamp(id, false);
  document.querySelectorAll(`[data-stamp="${CSS.escape(id)}"]`).forEach(b => {
    b.classList.remove('on');
    b.setAttribute('aria-label', `蓋印章：${b.dataset.name || ''}`);
    b.innerHTML = EMPTY;
  });
  window.dispatchEvent(new CustomEvent('stamped', { detail: { id, on: false } }));
}

/* ---------- 大張紀念頁 ---------- */
const dateText = (iso) => { const d = new Date(iso); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };

function openPage(id) {
  const d = STAMPS[id];
  const at = allStamps()[id];
  const spot = (ctx.data.spots || []).find(s => s.id === id);
  const name = spot?.nameZh || spot?.name || '';
  const title = d.brush.replace('|', '');
  const dlg = document.createElement('dialog');
  dlg.className = `goshuin${isTrial() ? ' trial' : ''}`;
  dlg.setAttribute('aria-label', `${name} 的紀念印`);
  dlg.innerHTML = `
    <div class="gs-paper" style="--n:${title.length}">
      <div class="gs-note">${d.note}</div>
      <div class="gs-seal" style="--tilt:${tiltOf(id)}deg">${sealSvg(id, 168)}</div>
      <div class="gs-name">${title}</div>
      <div class="gs-date">${dateText(at)}　台灣三日</div>
    </div>
    <p class="gs-cap">${escapeHtml(shortName(name))}${isTrial() ? '・試蓋' : ''}<br><span>這是 App 裡的紀念印，存在這支手機裡。</span></p>
    <div class="gs-acts">
      <button type="button" class="btn btn-primary" data-a="save">存成圖片</button>
      <button type="button" class="btn" data-a="off">收回這枚印</button>
      <button type="button" class="btn" data-a="x">關閉</button>
    </div>`;
  document.body.append(dlg);
  dlg.showModal();
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (e.target === dlg || a === 'x') dlg.close();
    else if (a === 'off') { remove(id); dlg.close(); }
    else if (a === 'save') withLock(e.target.closest('button'), () => savePage(id, d, at, name));
  });
}

// 畫成 1080×1620 的圖，分享或下載
async function savePage(id, d, at, name) {
  await Promise.all([
    document.fonts.load('700 60px WenKaiTC', d.seal + d.brush + d.note + '台灣三日'),
    document.fonts.load('600 40px OutfitLocal', '0123456789.'),
  ]).catch(() => {});
  const W = 1080, H = 1620;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#FFFBF3'; g.fillRect(0, 0, W, H);
  const r = rng(id);
  g.strokeStyle = 'rgba(160,130,100,.1)'; g.lineWidth = 2;                     // 紙的纖維
  for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * H, a = r() * 6.28, l = 20 + r() * 60; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5 + 8, y + Math.sin(a) * l * .5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  tileFrame(g, W, H, 54);
  g.strokeStyle = 'rgba(30,82,69,.35)'; g.lineWidth = 3; g.strokeRect(82, 82, W - 164, H - 164);
  drawSeal(g, id, W / 2, H * .42, 620, isTrial() ? .55 : .94);
  const title = d.brush.replace('|', '');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1E5245';
  g.font = '700 60px WenKaiTC, serif'; g.fillText([...d.note].join('　'), W / 2, 190);
  g.font = `700 ${Math.min(130, 800 / title.length)}px WenKaiTC, serif`; g.fillText(title, W / 2, H * .775);
  g.fillStyle = '#E0A32E'; g.fillRect(W / 2 - 75, H * .83, 150, 7);
  g.fillStyle = '#54665C'; g.font = '600 46px OutfitLocal, WenKaiTC, sans-serif'; g.fillText(`${dateText(at)}　台灣三日`, W / 2, H * .875);
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  const res = await shareFiles([new File([blob], `集章本_${name.replace(/[\\/:*?"<>|（）]/g, '_')}.png`, { type: 'image/png' })], { title: name });
  if (res === 'downloaded') toast('已存成圖片');
}
// 四邊的花磚條，跟 css/tokens.css 的 --tile-strip 同一個圖案
function tileFrame(g, W, H, t) {
  const one = (x, y) => {
    const h = t / 2, q = t * .21;
    const disc = (cx, cy, r) => { g.beginPath(); g.arc(cx, cy, r, 0, 6.29); g.fill(); };
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, t, t); g.clip();
    g.fillStyle = '#F6EFD9'; g.fillRect(0, 0, t, t);
    g.fillStyle = '#1E5245'; [[0, 0], [t, 0], [0, t], [t, t]].forEach(([a, b]) => disc(a, b, h));
    g.fillStyle = '#E7B43C'; [[0, 0], [t, 0], [0, t], [t, t]].forEach(([a, b]) => disc(a, b, q));
    g.fillStyle = '#B4472A'; disc(h, h, t * .14);
    g.restore();
  };
  for (let x = 0; x < W; x += t) { one(x, 0); one(x, H - t); }
  for (let y = t; y < H - t; y += t) { one(0, y); one(W - t, y); }
}
function drawSeal(g, id, x, y, size, alpha) {
  const d = STAMPS[id], k = size / 64, inner = INNER[d.shape];
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y); g.rotate(tiltOf(id) * Math.PI / 180); g.scale(k, k); g.translate(-32, -32);
  const p = new Path2D(PATHS[d.shape]);
  g.fillStyle = g.strokeStyle = '#B4472A';
  if (solid(d)) g.fill(p); else { g.lineWidth = 3; g.stroke(p); }
  g.save(); g.translate(32 - 32 * inner, 32 - 32 * inner); g.scale(inner, inner);
  g.lineWidth = 1.2; g.strokeStyle = solid(d) ? '#FFFBF3' : '#B4472A'; g.stroke(p); g.restore();
  g.fillStyle = solid(d) ? '#FFFBF3' : '#B4472A';
  const [fs, y1, y2] = FACE[d.shape];
  g.font = `700 ${fs}px WenKaiTC, serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillText(d.seal[0], 32, y1); g.fillText(d.seal[1], 32, y2);
  g.fillStyle = '#FFFBF3';
  flecks(id).forEach(([a, b, r]) => { g.beginPath(); g.arc(a, b, r, 0, 6.29); g.fill(); });
  g.restore();
}
