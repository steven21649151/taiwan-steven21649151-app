// 換頁動畫（行程 ↔ 景點 ↔ 小工具）：用瀏覽器內建的 View Transitions，不支援的手機就直接換頁。
// - 低調：淡入淡出
// - 適中：輕輕推移，行程卡的標題會「長大」變成景點頁的標題
// - 華麗：再加上從手指點的地方像墨一樣暈開
// 動畫的樣子寫在 css/motion.css；換一天（日期之間）不走這裡，在 emaki.js。
import { fx } from './fx.js';

let uaAnimated = false;      // iPhone 側滑返回，系統自己已經有動畫，不要再播一次
let tap = null;              // 最後一次點的位置，墨從這裡暈開
let running = null;
const PATIENCE = 250;        // 新的一頁最多等這麼久（毫秒）：瀏覽器在等的時候畫面是停住的
const STUCK = 500;           // 這麼久動畫還沒開始（手機太忙、畫面沒在更新）：不播了，點了一定要換得過去

window.addEventListener('popstate', (e) => { uaAnimated = !!e.hasUAVisualTransition; });
document.addEventListener('click', (e) => {
  tap = { x: e.clientX, y: e.clientY, at: performance.now(), card: e.target.closest?.('.card') || null };
}, true);

/** 動畫播到一半又點了別頁：直接跳到最後 */
export function endTurn() { running?.skipTransition(); }

/** paint() → { shown, done }，見 router.js */
export async function turnPage({ from, to, back }, paint) {
  const skip = uaAnimated;
  uaAnimated = false;
  if (!fx.at('a') || skip || document.hidden || !document.startViewTransition) return paint().done;

  const html = document.documentElement;
  html.dataset.turn = back ? 'back' : 'go';
  const names = [];
  const name = (el) => { if (el) { el.style.viewTransitionName = 'spot-title'; names.push(el); } };
  const inView = (el) => { const r = el?.getBoundingClientRect(); return r && r.bottom > 0 && r.top < innerHeight; };

  // 行程卡標題 → 景點頁標題
  if (fx.at('b') && to.view === 'spot' && tap?.card && performance.now() - tap.at < 1500) name(tap.card.querySelector('.title'));
  if (fx.at('b') && from.view === 'spot') name(document.querySelector('.spot-header .nameZh'));

  let page = null;
  const vt = document.startViewTransition(async () => {
    page = paint();
    // 資料還沒讀到（或又點了別頁）：畫面不要停住等它，動畫也不播了，讀到再直接換上去
    const ok = await Promise.race([page.shown, new Promise(res => setTimeout(res, PATIENCE, false))]);
    if (!ok) { vt.skipTransition(); return; }
    if (!fx.at('b') || !names.length) return;
    names.splice(0).forEach(el => { el.style.viewTransitionName = ''; });
    let el = null;
    if (to.view === 'spot') el = document.querySelector('.spot-header .nameZh');
    else if (from.view === 'spot') {
      const id = CSS.escape(`#/spot/${encodeURIComponent(from.params.id || '')}`);
      el = document.querySelector(`.card a.btn-primary[href="${id}"]`)?.closest('.card')?.querySelector('.title');
    }
    if (inView(el)) name(el);
  });
  running = vt;
  setTimeout(() => { if (!page) vt.skipTransition(); }, STUCK);
  vt.ready.catch(() => {});            // 轉手機方向、很快又點別頁時動畫會被取消，屬正常

  if (fx.at('c') && !back && tap && performance.now() - tap.at < 1500) {
    const { x, y } = tap;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    vt.ready.then(() => {
      html.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 460, easing: 'cubic-bezier(.3,.7,.2,1)', pseudoElement: '::view-transition-new(root)' },
      );
    }).catch(() => {});
    html.dataset.turn = 'ink';
  }

  vt.finished.catch(() => {}).finally(() => {
    names.forEach(el => { el.style.viewTransitionName = ''; });
    if (running === vt) { running = null; delete html.dataset.turn; }
  });
  // 只等內容換好，不等動畫播完：動畫播到一半就能捲、能點
  await vt.updateCallbackDone.catch(() => {});
  await page?.done;
}
