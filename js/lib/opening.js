// 華麗版的開場：紙上寫「台灣三日」、蓋印，竹捲軸往兩邊打開。
// 每天第一次打開才播，約 1.7 秒；點一下就跳過。底下的 App 同時在載入，所以不會讓人多等。
import { store } from './store.js';
import { fx, buzz } from './fx.js';
import { todayISO } from './nowitem.js';

const TITLE = { brush: '台灣三日' };
const KEY = 'fx.opened';

export function playOpening() {
  if (!fx.at('c') || document.hidden) return;
  try {
    if (store.getItem(KEY) === todayISO()) return;
    store.setItem(KEY, todayISO());
  } catch { /* 無痕模式等：照播 */ }

  const cover = `<div class="op-in"><div class="op-t">${[...TITLE.brush].map(c => `<i>${c}</i>`).join('')}<span class="op-s"><i>冬</i><i>日</i></span></div></div>`;
  const el = document.createElement('div');
  el.className = 'opening';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<div class="op-h l">${cover}</div><div class="op-h r">${cover}</div><div class="em-rod l"><i></i></div><div class="em-rod r"><i></i></div>`;
  document.body.append(el);

  const all = (sel) => [...el.querySelectorAll(sel)];
  const ready = new Promise(res => { window.addEventListener('routed', res, { once: true }); setTimeout(res, 2600); });
  const wait = (ms) => new Promise(res => setTimeout(res, ms));
  let opened = false;

  const open = (ms = 780) => {
    if (opened) return;
    opened = true;
    const half = innerWidth / 2;
    const opt = { duration: ms, easing: 'cubic-bezier(.62,0,.2,1)', fill: 'forwards' };
    const run = (sel, to) => all(sel).map(x => x.animate({ transform: ['translateX(0)', `translateX(${to}px)`] }, opt));
    const a = [...run('.op-h.l', -half), ...run('.op-h.l .op-in', half), ...run('.op-h.r', half), ...run('.op-h.r .op-in', -half), ...run('.em-rod.l', -half - 12), ...run('.em-rod.r', half + 12)];
    el.classList.add('open');
    const end = () => el.remove();
    a[0].finished.then(end, end);
    setTimeout(end, ms + 200);
  };
  el.addEventListener('pointerdown', () => open(320));

  (async () => {
    await Promise.race([document.fonts.load('80px WenKaiTC', TITLE.brush).catch(() => {}), wait(600)]);
    if (opened) return;
    all('.op-t > i').forEach((x) => {
      const i = [...x.parentElement.children].indexOf(x);
      x.animate({ clipPath: ['inset(-10% -10% 110% -10%)', 'inset(-10% -10% -10% -10%)'], opacity: [0, 1] }, { duration: 230, delay: 60 + i * 130, easing: 'ease-out', fill: 'both' });
    });
    all('.op-s').forEach(x => x.animate(
      { transform: ['rotate(-18deg) scale(2.4)', 'rotate(-6deg) scale(.9)', 'rotate(-6deg) scale(1)'], opacity: [0, 1, 1], offset: [0, .6, 1] },
      { duration: 320, delay: 640, easing: 'ease-out', fill: 'both' },
    ));
    setTimeout(() => { if (!opened) buzz(22); }, 830);
    await Promise.all([wait(1020), ready]);
    open();
  })();
}
