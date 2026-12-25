// 動態效果的等級：off 關閉｜a 低調｜b 適中｜c 華麗
// 寫在 <html data-fx="…">，css/motion.css 和每個動畫模組都看這一個值，切換時立刻生效。
//
// 會自動往下調的情況：
// - 手機系統開了「減少動態效果」→ 一律 off
// - 電量低於 20% 而且沒在充電（只有 Android Chrome 讀得到）→ 最高只到 a
import { store } from './store.js';

const KEY = 'fx';
export const DEFAULT_LEVEL = 'b';
export const LEVELS = [
  { id: 'off', label: '關閉' },
  { id: 'a', label: '低調' },
  { id: 'b', label: '適中' },
  { id: 'c', label: '華麗' },
];
const RANK = { off: 0, a: 1, b: 2, c: 3 };

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let lowPower = false;
let current = 'off';
const listeners = new Set();

export function savedLevel() {
  try { const v = store.getItem(KEY); return v in RANK ? v : DEFAULT_LEVEL; }
  catch { return DEFAULT_LEVEL; }
}

export const fx = {
  get level() { return current; },
  /** 目前等級有沒有到 min 以上，例如 fx.at('b') */
  at: (min) => RANK[current] >= RANK[min],
  /** 為什麼跟選的不一樣：'reduce' 系統減少動態｜'battery' 低電量｜null */
  get reason() { return reduce.matches ? 'reduce' : (lowPower && RANK[savedLevel()] > RANK.a ? 'battery' : null); },
};

function apply() {
  let lv = savedLevel();
  if (reduce.matches) lv = 'off';
  else if (lowPower && RANK[lv] > RANK.a) lv = 'a';
  if (lv === current && document.documentElement.dataset.fx === lv) return;
  const prev = current;
  current = lv;
  document.documentElement.dataset.fx = lv;
  listeners.forEach(fn => { try { fn(lv, prev); } catch (e) { console.error(e); } });
}

export function setLevel(lv) {
  if (!(lv in RANK)) return;
  try { store.setItem(KEY, lv); } catch { /* 無痕模式等 */ }
  apply();
}

/** 等級改變時通知；回傳取消用的函式 */
export function onFx(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function initFx() {
  apply();
  reduce.addEventListener?.('change', apply);
  navigator.getBattery?.().then((b) => {
    const read = () => { lowPower = !b.charging && b.level <= 0.2; apply(); };
    b.addEventListener('levelchange', read);
    b.addEventListener('chargingchange', read);
    read();
  }).catch(() => {});
}

/** 輕輕震一下（只有 Android 支援；關閉動態時不震） */
export function buzz(pattern) {
  if (current === 'off' || navigator.userActivation?.hasBeenActive === false) return;     // 還沒碰過畫面時瀏覽器不准震
  try { navigator.vibrate?.(pattern); } catch { /* 不支援 */ }
}
