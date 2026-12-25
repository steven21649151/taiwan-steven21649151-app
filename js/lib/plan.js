// 行程版本：☀️ 一般版（預設）／🌧 雨天版
// data/days.json ＝ 一般版（完整三天）；data/days_rain.json ＝ 雨天版，只放不一樣的天，沒放的天兩版共用。雨天版 items 裡的 { "ref": "<id>" } ＝ 直接沿用晴天版同 id 的項目。
import { store } from './store.js';
export const PLAN_KEY = 'plan';

export function getPlan() {
  try { return store.getItem(PLAN_KEY) === 'rain' ? 'rain' : 'sunny'; }
  catch { return 'sunny'; }
}
export function setPlan(plan) {
  try { store.setItem(PLAN_KEY, plan === 'sunny' ? 'sunny' : 'rain'); } catch { /* 無痕模式等 */ }
}

const clone = (x) => JSON.parse(JSON.stringify(x));

// plan === 'rain' 且雨天版有這天 → { ...晴天那天, title, summary, costEstimate, tipIds, items: 展開後的 items }
// 其他天（或晴天版）原封不動
export function applyPlan(sunnyDays, rainFile, plan) {
  const days = sunnyDays || [];
  if (plan !== 'rain' || !rainFile || !Array.isArray(rainFile.days)) return days;

  // ref 要在「所有晴天版天數」裡找
  const byId = new Map();
  for (const d of days) for (const it of d.items || []) byId.set(it.id, it);

  const rainByN = new Map(rainFile.days.map(d => [d.n, d]));
  return days.map(sd => {
    const rd = rainByN.get(sd.n);
    if (!rd) return sd;
    const items = [];
    for (const it of rd.items || []) {
      if (it && it.ref != null) {
        const base = byId.get(it.ref);
        if (!base) { console.error(`雨天版找不到要沿用的項目：${it.ref}`); continue; }
        items.push(clone(base));
      } else {
        items.push(clone(it));
      }
    }
    return {
      ...sd,
      title: rd.title ?? sd.title,
      summary: rd.summary ?? sd.summary,
      costEstimate: rd.costEstimate ?? sd.costEstimate,
      tipIds: rd.tipIds ?? sd.tipIds,
      items,
    };
  });
}

// 手帳照片可以連到「行程卡」（不只景點）：只對這天以後的行程開放，之前的天維持原本只連景點
export const CARD_LINK_FROM = '2027-01-27';
export const canLinkCard = (date) => !!date && String(date) >= CARD_LINK_FROM;

// 在目前版本裡找第一個有這個 spotId 的天；找不到才用 fallback
export function findSpotDay(days, spotId, fallback = null) {
  for (const d of days || []) {
    if ((d.items || []).some(it => it.spotId === spotId)) return d.n;
  }
  return fallback;
}
