// 點得到的小插圖：頁首長卷裡的提燈、車子、竹林、瀑布…，還有每天最下面的小圖。
// 點一下會動、會講一句話。只是好玩，不影響任何行程資料。樣子在 css/toys.css。
import { fx, buzz } from './fx.js';
import { flurry } from './scene.js';

const star = (x, y, s, d) => `<path class="tf-star" style="--d:${d}ms;transform-origin:${x}px ${y}px" d="M${x} ${y - s}l${s * .24} ${s * .76} ${s * .76} ${s * .24} ${-s * .76} ${s * .24} ${-s * .24} ${s * .76} ${-s * .24} ${-s * .76} ${-s * .76} ${-s * .24} ${s * .76} ${-s * .24}z"/>`;
const svg = (w, h, body) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${body}</svg>`;

// say 照順序輪流講；over 是疊上去的小動畫（座標＝那張小圖自己的左上角起算）
const stars = (w, h) => svg(w, h, star(w * .5, 8, 9, 0) + star(w * .22, h * .35, 7, 140) + star(w * .8, h * .33, 7, 260) + star(w * .5, h * .55, 6, 380));
const TOYS = {
  car:      { say: { 1: ['中午車來了！', '往安平出發'], 2: ['上山囉，慢慢開', '會暈車的坐前面'], 3: ['回宜蘭老家！', '過雪隧前先上廁所'] } },
  lantern:  { say: ['亮', '點亮了'], act: (el) => el.classList.toggle('lit') },
  fort:     { say: ['我看得到海喔', '紅磚牆最好拍'], over: () => stars(70, 120) },
  chihkan:  { say: ['早上人比較少', '這裡以前叫普羅民遮城'], over: () => stars(110, 90) },
  fall:     { say: ['嘩啦啦…', '山上涼，外套穿好'], over: () => svg(60, 120, [10, 24, 38, 50].map((x, i) => `<circle class="tf-drop" style="--d:${i * 80}ms;--x:${(i - 1.5) * 12}px" cx="${x}" cy="100" r="${2 + i % 2}"/>`).join('')) },
  tunnel:   { say: ['樹好高喔', '走一走，活動一下'], over: () => svg(120, 80, [20, 40, 60, 80, 100].map((x, i) => `<path class="tf-leaf" style="--d:${i * 130}ms;--x:${-10 - i * 4}px" d="M${x} ${16 + i % 2 * 9}c5-1 9 1 12 5-5 1-9 0-12-5z"/>`).join('')) },
  bamboo:   { say: ['沙沙…', '沙沙沙…'], over: () => svg(44, 168, [4, 14, 24, 34, 10, 30].map((x, i) => `<path class="tf-leaf" style="--d:${i * 130}ms;--x:${-16 - i * 7}px" d="M${x} ${14 + i * 9}c5-1 9 1 12 5-5 1-9 0-12-5z"/>`).join('')) },
  station:  { say: ['集集車站到了', '嘟嘟，小火車'], over: () => stars(110, 60) },
  turtle:   { say: ['龜山島！', '看到我就快到家了'] },
};
const DAY_TOY = { 1: 'lantern', 2: 'fall', 3: 'turtle' };
const taps = {};

export function initToys() {
  document.addEventListener('click', (e) => {
    const pz = e.target.closest?.('.pz[data-toy]');
    if (pz) return playPano(pz);
    const art = e.target.closest?.('[data-dayart]');
    if (art) playArt(art);
  });
}

function next(id, toy, n) {
  const list = Array.isArray(toy.say) ? toy.say : toy.say[n] || [''];
  const k = taps[id] = (taps[id] ?? -1) + 1;
  return [list[k % list.length], k];
}
function restart(el, cls, ms) {
  el.classList.remove(cls);
  void el.offsetWidth;                     // 重新點的時候讓動畫從頭開始
  el.classList.add(cls);
  clearTimeout(el.playTimer);
  el.playTimer = setTimeout(() => el.classList.remove(cls), ms);
}

function playPano(el) {
  const toy = TOYS[el.dataset.toy];
  if (!toy) return;
  const [line, k] = next(el.dataset.id, toy, Number(el.dataset.n));
  restart(el, 'play', 1900);
  toy.act?.(el);
  buzz(10);
  const html = toy.over?.(k);
  if (html) {
    el.querySelector('.tf')?.remove();
    const o = document.createElement('span');
    o.className = `tf tf-${el.dataset.toy}`;
    o.innerHTML = html;
    el.append(o);
    setTimeout(() => o.remove(), 2000);
  }
  if (el.dataset.toy === 'bamboo' && fx.at('c')) { const b = el.getBoundingClientRect(); flurry(10, { x: b.left + b.width / 2, y: b.top + 40 }); }
  say(el, line, toy.lift);
}

// 對話泡泡：貼著那個小圖，靠邊時自動往內縮
let bubble = null, bubbleTimer = 0;
function say(el, text, lift = 0) {
  const hero = document.getElementById('hero');
  const box = hero.getBoundingClientRect(), r0 = el.getBoundingClientRect();
  bubble?.remove();
  bubble = document.createElement('span');
  bubble.className = 'toy-say';
  bubble.setAttribute('role', 'status');
  bubble.textContent = text;
  hero.append(bubble);
  const w = bubble.offsetWidth, h = bubble.offsetHeight;
  const cx = r0.left - box.left + r0.width / 2;
  const x = Math.max(8, Math.min(box.width - w - 8, cx - w / 2));
  // 上面放得下就放上面，不行就放在小圖的下緣
  const above = r0.top - box.top - h - 8 - lift;
  bubble.style.left = `${x}px`;
  bubble.style.top = `${above > 4 ? above : Math.min(box.height - h - 40, r0.top - box.top + 26)}px`;
  bubble.style.setProperty('--tail', `${Math.max(12, Math.min(w - 12, cx - x))}px`);
  bubble.classList.toggle('below', above <= 4);
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => { bubble?.remove(); bubble = null; }, 1900);
}

// 每天最下面的小圖：對話框的字換成牠講的話，兩秒後換回來
function playArt(btn) {
  const n = Number(btn.dataset.dayart);
  const toy = TOYS[DAY_TOY[n]];
  const p = btn.parentElement.querySelector('.bubble');
  if (!toy || !p) return;
  const [line] = next(`art${n}`, toy, n);
  restart(btn, 'play', 1200);
  buzz(10);
  p.dataset.was ??= p.textContent;
  p.style.minHeight = `${p.offsetHeight}px`;   // 句子變短也不要讓頁面跳一下
  p.textContent = line;
  restart(p, 'pop', 400);
  clearTimeout(p.backTimer);
  p.backTimer = setTimeout(() => { p.textContent = p.dataset.was; delete p.dataset.was; p.style.minHeight = ''; }, 2200);
  if (fx.at('b')) { const b = btn.getBoundingClientRect(); flurry(6, { x: b.left + b.width / 2, y: b.top + 10 }); }
}
