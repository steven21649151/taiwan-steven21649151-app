// 今日好籤：搖手機或點籤筒，每天一支，附一個當天的小任務；抽完結在集章本的竹枝上。
//
// - 沒有「凶」；純粹好玩，不影響行程
// - 任務都跟當天真的會去的地方有關（資料裡查過的事實），雨天版沒去的地方不會出現
// - 存在 store 的 "omikuji"：{ "2027-01-27": { i 第幾支, m 任務編號, done } }；出發前抽的是「試抽」
import { store } from './store.js';
import { escapeHtml } from './md.js';
import { fx, buzz } from './fx.js';
import { flurry } from './scene.js';
import { ic } from './icons.js';
import { toast } from './ui.js';
import { todayISO, TRIP_START, TRIP_END } from './nowitem.js';
import { onShake, shakeNeedsAsk, askShake } from './shake.js';

const KEY = 'omikuji';

// brush＝籤運；poem 兩句；go 旅途、eat 吃的、sky 天氣、lost 找東西
const SLIPS = [
  { brush: '大吉', poem: ['山開雲散', '一路向晴'], go: '國道一路順順開', eat: '隨手挑的店就是好店', sky: '傘放車上，最安心', lost: '在另一個口袋' },
  { brush: '中吉', poem: ['老街慢走', '不急自達'], go: '繞一點路反而好', eat: '湯頭讓人安靜三秒', sky: '早晚涼，多帶一件', lost: '在車門的置物格' },
  { brush: '小吉', poem: ['竹影輕搖', '心靜聞風'], go: '早十分鐘出門就全順', eat: '跟著排隊的當地人', sky: '山上有風，帽子壓好', lost: '先坐下來再找' },
  { brush: '大吉', poem: ['神木千年', '好事先到'], go: '會遇到計畫外的小風景', eat: '第一口就知道點對了', sky: '日頭剛剛好', lost: '回頭走十步就看到' },
  { brush: '吉', poem: ['一池山水', '倒影成雙'], go: '多等一下，人就散了', eat: '留一點胃給下午', sky: '傍晚的光最好看', lost: '在背包最底層' },
  { brush: '中吉', poem: ['樹屋老牆', '日光可親'], go: '多休息一站，更快到', eat: '甜的鹹的各來一份', sky: '雲多，拍照反而柔和', lost: '在外套內袋' },
  { brush: '平安', poem: ['霧裡看山', '越近越清'], go: '山路開慢一點就好', eat: '先問人多不多再排', sky: '起霧就開霧燈', lost: '早就收好了，只是忘了' },
  { brush: '小吉', poem: ['山水煎茶', '慢慢才香'], go: '下車歇十分鐘不虧', eat: '熱茶配鳳梨酥剛剛好', sky: '中午最暖', lost: '在今天第一站' },
  { brush: '大吉', poem: ['金雞報喜', '財源自來'], go: '該到的時候就會到', eat: '今天有一餐會特別難忘', sky: '夜裡的星星很亮', lost: '有人會幫你撿起來' },
  { brush: '吉', poem: ['橋上回望', '山色正好'], go: '回頭看的那一眼最美', eat: '小店的老闆很親切', sky: '薄外套剛好', lost: '在上一張照片裡' },
  { brush: '中吉', poem: ['山村入夜', '萬事皆安'], go: '今天可以早點休息', eat: '熱的東西最對味', sky: '入夜偏冷，外套帶著', lost: '在民宿桌上' },
  { brush: '吉', poem: ['出了隧道', '就是大海'], go: '走散了就約在車子旁', eat: '試吃的那個最好吃', sky: '記得抬頭看天空', lost: '找到之前先喝口水' },
];

// 任務：spot 有寫的，當天行程（目前的晴雨版本）真的有去才會出現
const MISSIONS = [
  { n: 1, spot: 'anping-treehouse', text: '在樹屋找一條長得最像龍的榕樹根，拍下來' },
  { n: 1, spot: 'anping-fort', text: '找到古堡那面老紅磚牆，全家合照一張' },
  { n: 1, spot: 'dayu', text: '走進大鯨魚的肚子，抬頭找到彩色玻璃拼的台灣' },
  { n: 1, spot: 'hayashi', text: '在林百貨頂樓找到小神社，許一個平安的願望' },
  { n: 1, spot: 'judicial-museum', text: '站在圓頂正下方，抬頭拍一張對稱的照片' },
  { n: 2, spot: 'wonglaishan', text: '跟大鳳梨合照，順便比較誰的頭髮比較像' },
  { n: 1, spot: 'confucius', text: '在孔廟大成殿找一塊最喜歡的匾額，唸出上面的字' },
  { n: 2, spot: 'gukeng-tunnel', text: '站在綠色隧道正中間，拍一張全家背影' },
  { n: 2, spot: 'fault-park', text: '站在斷層前面，找出地層錯開的那條線' },
  { n: 2, spot: 'sunlinksea', text: '在瀑布前面深呼吸三次，聽水聲三十秒' },
  { n: 2, spot: 'monster-village', text: '找一隻長得最像家人的妖怪' },
  { n: 3, spot: 'jiji', text: '在集集車站門口，拍一張像老照片的全家合照' },
  { n: 3, spot: 'checheng', text: '在車埕找一樣最想搬回家的木頭東西' },
  { n: 3, spot: 'xiangshan', text: '在向山看湖，全家一起安靜三十秒' },
  { n: 3, text: '出雪山隧道的那一刻，看誰先看到蘭陽平原' },
];
const BEFORE = [
  { text: '出發前的待辦，今天劃掉一件', href: '#/tools/packing' },
  { text: '看一次第三天沿路要停哪幾個休息站', href: '#/tools/rest' },
  { text: '翻一翻三天行程，選出最期待的一站', href: '#/day/2' },
  { text: '打開手帳，試拍一張照片', href: '#/tools/journal' },
];
const AFTER = [{ text: '翻翻手帳，挑一張最喜歡的照片', href: '#/tools/journal' }];

/* ---------- 讀寫 ---------- */
function load() { try { return JSON.parse(store.getItem(KEY) || '{}') || {}; } catch { return {}; } }
function save(v) { try { store.setItem(KEY, JSON.stringify(v)); } catch { /* 無痕模式等 */ } }
const isTrial = () => todayISO() < TRIP_START;
export const todayKuji = () => load()[todayISO()] || null;
/** 結在竹枝上的籤：旅行開始後只留旅行期間的 */
export function kujiHistory() {
  const all = load();
  return Object.keys(all).sort().filter(d => isTrial() || d >= TRIP_START).slice(-6).map(d => ({ date: d, ...all[d], luck: SLIPS[all[d].i]?.brush || '' }));
}

let ctx = null;
function missionPool() {
  const t = todayISO();
  if (t < TRIP_START) return BEFORE;
  if (t > TRIP_END) return AFTER;
  const day = ctx.data.days.find(d => d.date === t);
  const ids = new Set((day?.items || []).map(it => it.spotId).filter(Boolean));
  const list = MISSIONS.filter(m => m.n === day?.n && (!m.spot || ids.has(m.spot)));
  return list.length ? list : AFTER;
}
function draw() {
  const all = load();
  const used = Object.keys(all).sort().slice(-4).map(d => all[d].i);     // 最近四天抽過的先不出
  const left = SLIPS.map((_, i) => i).filter(i => !used.includes(i));
  const pool = missionPool();
  const rec = { i: left[Math.floor(Math.random() * left.length)], m: Math.floor(Math.random() * pool.length), done: false };
  all[todayISO()] = rec;
  save(all);
  return rec;
}
function setDone(on) {
  const all = load();
  const rec = all[todayISO()];
  if (!rec) return;
  rec.done = on;
  save(all);
}

/* ---------- 行程頁最下面、集章本裡的入口 ---------- */
export const kujiTube = (w = 26) => `<svg class="kj-mini" viewBox="0 0 26 32" width="${w}" height="${Math.round(w * 32 / 26)}" aria-hidden="true" focusable="false"><path class="kt-stick" d="M12 9L14 1h2.4L14.6 9z"/><path class="kt-a" d="M5 9h16l1.5 20H3.5z"/><path class="kt-b" d="M5 9l3-3h10l3 3z"/><path class="kt-l" d="M10.5 9.5L10 28.5M15.5 9.5L16 28.5"/></svg>`;
function kujiStatus() {
  const k = todayKuji();
  if (!k) return isTrial() ? '搖一支看看（試抽）' : '還沒抽，搖一支看看';
  return `${SLIPS[k.i].brush}・${k.done ? '任務完成' : '小任務還沒完成'}`;
}
export function kujiButton() {
  return `<button type="button" class="kuji-go" data-kuji>${kujiTube()}<span class="kg-t"><b>今日好籤</b><span class="kg-s">${kujiStatus()}</span></span>${ic('chevright', 'sm')}</button>`;
}
function refresh() {
  document.querySelectorAll('.kuji-go .kg-s').forEach(el => { el.textContent = kujiStatus(); });
  window.dispatchEvent(new CustomEvent('kuji'));
}

export function initOmikuji(c) {
  ctx = c;
  document.addEventListener('click', (e) => { if (e.target.closest?.('[data-kuji]')) { e.preventDefault(); openKuji(); } });
}

/* ---------- 籤筒 ---------- */
const NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const tube = () => `<svg viewBox="0 0 150 210" width="150" height="210" aria-hidden="true" focusable="false">
  <path class="kt-b" d="M30 40L52 24H98L120 40z"/><ellipse class="kt-h" cx="75" cy="33" rx="9" ry="3.2"/>
  <path class="kt-a" d="M30 40H120L126 196H24z"/><path class="kt-c" d="M30 40H54L50 196H24zM96 40H120L126 196H100z"/>
  <path class="kt-l" d="M54 40L50 196M96 40L100 196M28 62H122M25 178H125"/>
  <rect class="kt-p" x="56" y="74" width="38" height="92" rx="2"/>
  <text class="kt-t" x="75" y="100">好</text><text class="kt-t" x="75" y="128">運</text><text class="kt-t" x="75" y="156">籤</text></svg>`;

export function openKuji() {
  const dlg = document.createElement('dialog');
  dlg.className = 'kuji';
  dlg.setAttribute('aria-label', '今日好籤');
  document.body.append(dlg);
  let off = null, busy = false;
  const had = todayKuji();
  if (had) paper(dlg, had, false); else stage();
  dlg.showModal();
  dlg.addEventListener('close', () => { off?.(); dlg.remove(); refresh(); });
  dlg.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (e.target === dlg || a === 'x') dlg.close();
    else if (a === 'draw') shakeIt();
    else if (a === 'ask') { const ok = await askShake(); dlg.querySelector('[data-a="ask"]')?.remove(); if (ok) listen(); else toast('沒有開放也沒關係，點籤筒一樣能抽'); }
    else if (a === 'tie') tie();
    else if (a === 'go') dlg.close();                               // 連結照常跳頁
  });
  dlg.addEventListener('change', (e) => {
    if (!e.target.matches('[data-done]')) return;
    setDone(e.target.checked);
    if (e.target.checked) { buzz([12, 50, 20]); flurry(36); const r = e.target.closest('.kj-task'); r.classList.add('ok'); setTimeout(() => r.classList.remove('ok'), 900); }
  });

  function listen() { off?.(); off = onShake(shakeIt); }
  function stage() {
    dlg.innerHTML = `<div class="kj-box">
      <button type="button" class="kj-x" data-a="x" aria-label="關閉">${ic('x', 'sm')}</button>
      <button type="button" class="kj-tube" data-a="draw" aria-label="抽一支籤"><span class="kj-stick"><b></b></span>${tube()}</button>
      <p class="kj-hint">搖一搖手機，或點一下籤筒${isTrial() ? '<br><span>出發前是試抽，1/27 起正式一天一支</span>' : '<br><span>一天一支，抽到什麼就是什麼</span>'}</p>
    </div>`;
    listen();
    shakeNeedsAsk().then((need) => { if (need && !busy) dlg.querySelector('.kj-hint')?.insertAdjacentHTML('afterend', '<button type="button" class="btn" data-a="ask">開啟搖手機</button>'); });
  }
  function shakeIt() {
    if (busy) return;
    busy = true;
    off?.(); off = null;
    const rec = draw();
    const t = dlg.querySelector('.kj-tube');
    if (!t || !fx.at('a')) { paper(dlg, rec, false); return; }
    dlg.querySelector('[data-a="ask"]')?.remove();
    t.querySelector('.kj-stick b').textContent = NUM[rec.i];
    t.classList.add('go');
    dlg.querySelector('.kj-hint').textContent = '喀啦喀啦…';
    buzz([30, 60, 30, 60, 30, 60, 30, 220, 45]);
    setTimeout(() => { if (dlg.isConnected) paper(dlg, rec, true); }, fx.at('b') ? 1750 : 1000);
  }
  function tie() {
    const p = dlg.querySelector('.kj-paper');
    const done = () => { dlg.close(); toast('籤結在集章本的竹枝上了'); };
    if (!p || !fx.at('b')) { done(); return; }
    p.classList.add('tie');
    setTimeout(done, 520);
  }
}

function paper(dlg, rec, fresh) {
  const s = SLIPS[rec.i];
  const pool = missionPool();
  const m = pool[rec.m % pool.length];
  dlg.innerHTML = `<div class="kj-paper${fresh ? ' fresh' : ''}">
    <button type="button" class="kj-x" data-a="x" aria-label="關閉">${ic('x', 'sm')}</button>
    <div class="kj-head"><span>第${NUM[rec.i]}籤</span><b>${s.brush}</b><span>${isTrial() ? '試抽' : escapeHtml(todayISO().slice(5).replace('-', '/'))}</span></div>
    <p class="kj-poem">${s.poem.map(x => `<span>${x}</span>`).join('')}</p>
    <dl class="kj-list"><dt>旅途</dt><dd>${s.go}</dd><dt>食緣</dt><dd>${s.eat}</dd><dt>天氣</dt><dd>${s.sky}</dd><dt>失物</dt><dd>${s.lost}</dd></dl>
    <label class="kj-task"><input type="checkbox" data-done${rec.done ? ' checked' : ''}><span><b>今天的小任務</b>${escapeHtml(m.text)}</span></label>
    <div class="kj-acts">${m.href ? `<a class="btn btn-outline" data-a="go" href="${m.href}">去看看${ic('right', 'sm')}</a>` : ''}<button type="button" class="btn btn-primary" data-a="tie">結在竹枝上</button></div>
  </div>`;
  if (fresh) {
    buzz(18);
    if (s.brush === '大吉') setTimeout(() => flurry(60), 420);
  }
}
