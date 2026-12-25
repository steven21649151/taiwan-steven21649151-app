// 每日天氣預報（12/25 A1 C）：Open-Meteo 免費預報（不用金鑰），最多 16 天。
// - 出發前 16 天起（約 1/12），行程頁每天頭卡多一條：天氣、最高／最低溫、降雨機率
// - 降雨機率 ≥ 60%：有雨天版的天多一顆「切到雨天版」；其他天提醒帶傘
// - 已經是雨天版、降雨機率 ≤ 30%：多一顆「切回一般版」
// - 抓到的存在 store（tw3d.wx.cache），離線顯示最後一次的資料和「幾小時前」
// 畫面：itinerary.js 在頭卡放 <div class="wx-slot" data-…>，這裡填內容；背景抓到新資料就把畫面上所有 slot 重填。
import { store } from './store.js';
import { ic } from './icons.js';
import { escapeHtml } from './md.js';
import { todayISO } from './nowitem.js';

const LS_CACHE = 'wx.cache';            // { fetchedAt(ISO), byLoc: { tainan: { '2027-01-27': { hi, lo, pop, code } } } }
const MAX_AGE  = 3 * 3600 * 1000;       // 3 小時內抓過就不再抓
const TIMEOUT  = 6000;
export const WINDOW_DAYS = 15;          // 今天＋15 天＝Open-Meteo 的 16 天
export const RAIN_ON = 60;              // ≥ 這個 % 建議雨天版
const RAIN_OFF = 30;                    // 雨天版時 ≤ 這個 % 建議切回

// 每天看哪個城市的預報（D1 台南，D2 溪頭、D3 日月潭）
const LOCS = {
  tainan: { lat: 22.99, lon: 120.20, name: '台南' },
  xitou:  { lat: 23.67, lon: 120.80, name: '溪頭' },
  sunmoon: { lat: 23.86, lon: 120.91, name: '日月潭' },
};
const DAY_LOC = { 1: 'tainan', 2: 'xitou', 3: 'sunmoon' };
const LOC_KEYS = Object.keys(LOCS);

// 還沒有預報時顯示的歷年一月平均（中央氣象署 1991–2020 月平均；溪頭沒有測站，用高度差不多的日月潭站）
const NORMALS = {
  1: { place: '台南', hi: 23, lo: 15, wet: 4, wear: '白天薄外套，晚上加一件' },
  2: { place: '溪頭（用日月潭站）', hi: 19, lo: 11, wet: 8, wear: '厚外套、帽子；杉林溪再少 3–4 度（估計）' },
  3: { place: '日月潭', hi: 19, lo: 11, wet: 8, wear: '外套穿著。晚上到宜蘭約 14 度，常下雨，帶傘' },
};
function normalInner(n) {
  const v = NORMALS[n];
  if (!v) return '';
  return `
    <div class="wx-strip normal" role="group" aria-label="${v.place}歷年一月平均天氣">
      <span class="wx-ic">${ic('sun', 'sm')}</span>
      <span class="wx-main"><b>一月平均</b><span class="num">${v.hi}° / ${v.lo}°</span><span class="wx-pop">一個月約 ${v.wet} 天下雨</span></span>
      <span class="wx-wear">${v.wear}</span>
      <span class="wx-src">${v.place}，不是預報。中央氣象署 1991–2020 年平均，1/12 起換成真正的預報</span>
    </div>`;
}

// WMO 天氣代碼 → 文字＋圖示
function describe(code) {
  const c = Number(code);
  if (c === 0) return { text: '晴', icon: 'sun' };
  if (c <= 2) return { text: '晴時多雲', icon: 'sun' };
  if (c === 3) return { text: '陰', icon: 'sun' };
  if (c === 45 || c === 48) return { text: '霧', icon: 'sun' };
  if (c >= 51 && c <= 57) return { text: '毛毛雨', icon: 'rain' };
  if (c >= 61 && c <= 67) return { text: c >= 65 ? '大雨' : '雨', icon: 'rain' };
  if (c >= 71 && c <= 77) return { text: '雪', icon: 'rain' };
  if (c >= 80 && c <= 82) return { text: '陣雨', icon: 'rain' };
  if (c === 85 || c === 86) return { text: '陣雪', icon: 'rain' };
  if (c >= 95) return { text: '雷雨', icon: 'rain' };
  return { text: '—', icon: 'sun' };
}

const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
// 這天在不在預報範圍內（今天到 15 天後；已經過去的天不顯示）
export const inWindow = (date, today = todayISO()) => {
  const d = dayDiff(today, date);
  return d >= 0 && d <= WINDOW_DAYS;
};

function readCache() {
  try {
    const o = JSON.parse(store.getItem(LS_CACHE) || 'null');
    return o && o.byLoc ? o : null;
  } catch { return null; }
}
function writeCache(o) { try { store.setItem(LS_CACHE, JSON.stringify(o)); } catch { /* 無痕模式等 */ } }

export function forecastFor(n, date) {
  const c = readCache();
  const f = c && c.byLoc[DAY_LOC[n] || 'xitou'];
  const v = f && f[date];
  return v ? { ...v, fetchedAt: c.fetchedAt, loc: LOCS[DAY_LOC[n] || 'xitou'].name } : null;
}

function ago(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  if (!(ms >= 0)) return '';
  const h = Math.floor(ms / 3600000);
  if (h < 1) return '剛更新';
  if (h < 24) return `${h} 小時前更新`;
  return `${Math.floor(h / 24)} 天前更新`;
}

// 一條天氣列（沒資料或不在範圍內回 ''）。opts：{ plan:'sunny'|'rain', rainable:boolean }
export function wxInner(n, date, { plan = 'sunny', rainable = false } = {}) {
  if (!date || dayDiff(todayISO(), date) < 0) return '';
  const f = inWindow(date) ? forecastFor(n, date) : null;
  if (!f) return normalInner(n);
  const d = describe(f.code);
  const pop = Number.isFinite(f.pop) ? f.pop : null;
  const wet = pop != null && pop >= RAIN_ON;
  let act = '';
  if (wet && rainable && plan !== 'rain') {
    act = `<button type="button" class="wx-act" data-wx-plan="rain">${ic('rain', 'sm')}切到雨天版</button>`;
  } else if (wet && !rainable) {
    act = `<span class="wx-note">記得帶傘、開慢一點</span>`;
  } else if (rainable && plan === 'rain' && pop != null && pop <= RAIN_OFF) {
    act = `<button type="button" class="wx-act sunny" data-wx-plan="sunny">${ic('sun', 'sm')}切回一般版</button>`;
  }
  return `
    <div class="wx-strip${wet ? ' wet' : ''}" role="group" aria-label="${escapeHtml(f.loc)}天氣預報">
      <span class="wx-ic">${ic(d.icon, 'sm')}</span>
      <span class="wx-main"><b>${escapeHtml(d.text)}</b><span class="num">${Math.round(f.hi)}° / ${Math.round(f.lo)}°</span>${pop != null ? `<span class="wx-pop num">降雨 ${pop}%</span>` : ''}</span>
      ${act}
      <span class="wx-src">${escapeHtml(f.loc)}預報 · ${escapeHtml(ago(f.fetchedAt))}</span>
    </div>`;
}

export function wxSlot(day, ctx) {
  const rainable = (ctx.data.rainDayNums || []).includes(day.n);
  const plan = ctx.data.plan === 'rain' ? 'rain' : 'sunny';
  return `<div class="wx-slot" data-wx-n="${day.n}" data-wx-date="${escapeHtml(day.date || '')}" data-wx-plan-now="${plan}" data-wx-rainable="${rainable ? 1 : 0}">${wxInner(day.n, day.date, { plan, rainable })}</div>`;
}

export function repaint() {
  document.querySelectorAll('.wx-slot[data-wx-n]').forEach(el => {
    el.innerHTML = wxInner(Number(el.dataset.wxN), el.dataset.wxDate, {
      plan: el.dataset.wxPlanNow, rainable: el.dataset.wxRainable === '1',
    });
  });
}

// 背景更新：有任何一天進入預報範圍、在線上、超過 3 小時沒抓才抓。失敗就安靜地用舊資料
let pending = null;
export function refreshWeather(dates) {
  if (pending) return pending;
  const today = todayISO();
  if (!(dates || []).some(d => inWindow(d, today))) return Promise.resolve(false);
  const c = readCache();
  if (c && Date.now() - new Date(c.fetchedAt).getTime() < MAX_AGE) return Promise.resolve(false);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve(false);
  const q = new URLSearchParams({
    latitude: LOC_KEYS.map(k => LOCS[k].lat).join(','),
    longitude: LOC_KEYS.map(k => LOCS[k].lon).join(','),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: 'Asia/Taipei',
    forecast_days: '16',
  });
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), TIMEOUT);
  pending = fetch(`https://api.open-meteo.com/v1/forecast?${q}`, { signal: ac.signal, cache: 'no-store' })
    .then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
    .then(json => {
      const list = Array.isArray(json) ? json : [json];
      const byLoc = (c && c.byLoc) || {};
      LOC_KEYS.forEach((k, i) => {
        const dly = list[i] && list[i].daily;
        if (!dly || !Array.isArray(dly.time)) return;
        const m = byLoc[k] || {};
        dly.time.forEach((date, j) => {
          m[date] = {
            hi: dly.temperature_2m_max?.[j], lo: dly.temperature_2m_min?.[j],
            pop: dly.precipitation_probability_max?.[j] ?? null, code: dly.weather_code?.[j],
          };
        });
        byLoc[k] = m;
      });
      writeCache({ fetchedAt: new Date().toISOString(), byLoc });
      repaint();
      return true;
    })
    .catch(() => false)
    .finally(() => { clearTimeout(t); pending = null; });
  return pending;
}
