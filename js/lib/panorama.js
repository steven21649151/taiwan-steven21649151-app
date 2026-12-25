// 頁首的「三日全景長卷」：一張連續的長卷，三天各一段，換天時整張橫移到當天的景。
// 全部是手畫的內嵌 SVG（細墨線＋柔和色，跟 art.js 同一套畫法），顏色走 css/pano.css 的變數，山夜會換成夜景。
//
// 分成四層（後面的走慢、前面的走快，做出遠近）：far 遠山、mist 山霧、main 地標、front 近景茶園。
// 每一層的間距都照自己的速度排，所以停在任何一天時構圖都一樣，只有移動中看得出遠近差。
// 適中版四層同速（只有一個合成層，比較省電）。
//
// 會動、可以點的東西（車子、提燈）另外拆成小圖 SPRITES，
// 疊在地標層上面：動畫只動小圖，不會讓整張長卷重畫。

export const SCENE_W = 420;
export const SCENE_H = 200;
const G = 188;              // 地平線
export const SCENES = 3;
export const SPEED = { far: .35, mist: .62, main: 1, front: 1.22 };
const r1 = (n) => Math.round(n * 10) / 10;

/* ---------- 小工具 ---------- */
const at = (x, y, body, s = 1, extra = '') => `<g transform="translate(${r1(x)} ${r1(y)})${s !== 1 ? ` scale(${s})` : ''}${extra}">${body}</g>`;
const rect = (x, y, w, h, c, rx = 0) => `<rect class="${c}" x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}"${rx ? ` rx="${rx}"` : ''}/>`;
const path = (d, c) => `<path class="${c}" d="${d}"/>`;
const dot = (x, y, r, c) => `<circle class="${c}" cx="${r1(x)}" cy="${r1(y)}" r="${r}"/>`;

// 入母屋屋頂：cx 中心、y 屋脊高、rw 屋脊寬、ew 屋簷寬、h 高、l 簷角翹起
const roofD = (cx, y, rw, ew, h, l = 3) => {
  const a = rw / 2, b = ew / 2, k = (ew - rw) / 2;
  return `M${r1(cx - a)} ${r1(y)}H${r1(cx + a)}C${r1(cx + a + k * .2)} ${r1(y + h * .55)} ${r1(cx + a + k * .62)} ${r1(y + h * .88)} ${r1(cx + b)} ${r1(y + h - l)}`
    + `Q${r1(cx + b * .55)} ${r1(y + h + 1)} ${r1(cx)} ${r1(y + h + 1)}Q${r1(cx - b * .55)} ${r1(y + h + 1)} ${r1(cx - b)} ${r1(y + h - l)}`
    + `C${r1(cx - a - k * .62)} ${r1(y + h * .88)} ${r1(cx - a - k * .2)} ${r1(y + h * .55)} ${r1(cx - a)} ${r1(y)}Z`;
};
const roof = (cx, y, rw, ew, h, l, c = 'z-roof') => path(roofD(cx, y, rw, ew, h, l), c);
// 屋瓦的幾條淡線
const tiles = (cx, y, rw, ew, h, n = 5) => {
  let d = '';
  for (let i = 1; i < n; i++) { const t = i / n - .5; d += `M${r1(cx + t * rw)} ${r1(y + 1)}Q${r1(cx + t * (rw + ew) / 2)} ${r1(y + h * .6)} ${r1(cx + t * ew * .92)} ${r1(y + h - .5)}`; }
  return path(d, 'z-thin');
};
const pillars = (x, y, w, h, n, c = 'z-pil') => {
  let d = '';
  for (let i = 0; i <= n; i++) d += `M${r1(x + w * i / n)} ${r1(y)}v${r1(h)}`;
  return path(d, c);
};

// 山霧：幾個扁橢圓疊在一起，邊緣柔軟、沒有框線
const fog = (x, y, puffs, o = .8) => `<g class="z-mist" opacity="${o}">${puffs.map(([dx, dy, rx, ry]) => `<ellipse cx="${r1(x + dx)}" cy="${r1(y + dy)}" rx="${rx}" ry="${ry}"/>`).join('')}</g>`;
// 茶園：一排一排圓圓的茶樹
const hedge = (x, y, n, w = 26, h = 11) => {
  let d = '';
  for (let i = 0; i < n; i++) d += `M${r1(x + i * w * .8)} ${r1(y + h)}v${r1(-h * .4)}q0 ${r1(-h * .6)} ${r1(w / 2)} ${r1(-h * .6)}t${r1(w / 2)} ${r1(h * .6)}v${r1(h * .4)}z`;
  return path(d, 'z-hedge');
};

// 榕樹：樹冠圓、氣根垂下來（台南到處都是）
const banyan = (x, y, s = 1) => at(x, y, `
  ${path('M-3 0C-2 -9 -5 -13 -8 -19M3 0C2 -10 5 -13 9 -19M0 0V-20', 'z-trunk')}
  ${path('M-20 -18c-6-1-7-9-1-11 0-7 8-10 12-7 4-6 14-6 17 0 6-2 12 2 11 8 6 2 5 10-1 10z', 'z-pine')}
  ${path('M-15 -18v9M-10 -18v6M12 -18v8M16 -18v5', 'z-thin2')}`, s);

const bamboo = (x, y, h, w, c) => {
  let d = '';
  for (let i = 1; i < 7; i++) d += `M${r1(x - w / 2)} ${r1(y - h * i / 7)}h${w}`;
  return rect(x - w / 2, y - h, w, h, c, 1.5) + path(d, 'z-line');
};
// 杉木
const cedar = (x, y, h, c = 'z-pine') => {
  let d = '';
  for (let i = 0; i < 4; i++) { const t = y - h + i * h * .2, w = 7 + i * 4.5; d += path(`M${r1(x)} ${r1(t)}L${r1(x + w)} ${r1(t + h * .3)}Q${r1(x)} ${r1(t + h * .24)} ${r1(x - w)} ${r1(t + h * .3)}z`, c); }
  return path(`M${r1(x)} ${r1(y)}V${r1(y - h * .2)}`, 'z-trunk') + d;
};

/* ---------- 第一天：台南，安平古堡、孔廟大成殿、老街的提燈 ---------- */
function scene1(x) {
  const fort = at(x + 206, G, `
    ${path('M-40 0V-20H40V0z', 'z-r')}${path('M-40 -13H40M-40 -6H40M-28 -20v7M-10 -20v7M8 -20v7M26 -20v7M-34 -13v7M-18 -13v7M0 -13v7M18 -13v7M34 -13v7', 'z-thin')}
    ${rect(-13, -62, 26, 42, 'z-w')}${path('M-5 -52h10M-5 -40h10M-5 -28h10', 'z-win')}
    ${path('M-17 -62h34l-4 -7h-26z', 'z-r')}${rect(-9, -82, 18, 13, 'z-w')}${path('M-12 -82L0 -98 12 -82z', 'z-r')}${path('M0 -98v-10', 'z-line')}`);
  const tower = (cx) => `<g transform="translate(0 9) scale(1.42 1.18)">${rect(cx - 25, -44, 50, 22, 'z-w')}${pillars(cx - 25, -44, 50, 22, 5, 'z-pilr')}${roof(cx, -59, 40, 68, 15, 6, 'z-tr')}${tiles(cx, -59, 40, 68, 15, 6)}
    ${rect(cx - 16, -69, 32, 10, 'z-w')}${pillars(cx - 16, -69, 32, 10, 4, 'z-pilr')}${roof(cx, -87, 22, 50, 18, 7, 'z-tr')}${tiles(cx, -87, 22, 50, 18, 5)}</g>`;
  const confucius = at(x + 330, G, `${path('M-64 0V-22H64V0z', 'z-r')}${path('M-64 -15H64M-64 -8H64M-48 -22v7M-24 -22v7M0 -22v7M24 -22v7M48 -22v7M-36 -15v7M-12 -15v7M12 -15v7M36 -15v7', 'z-thin')}${tower(0)}`);
  return [path(`M${x + 232} 118C${x + 250} 138 ${x + 270} 138 ${x + 290} 118`, 'z-line'), fort, confucius, banyan(x + 258, G, .72), banyan(x + 406, G + 2, .95)].join('');
}

/* ---------- 第二天：古坑綠色隧道、杉林溪的瀑布與杉木林 ---------- */
function scene2(x) {
  // 兩排老樹在路的上方接起來
  const tunnel = at(x + 216, G, `${path('M-22 6C-12 -6 -6 -18 -4 -34H4C6 -18 12 -6 22 6z', 'z-stone')}${path('M0 2V-6M0 -12V-18M0 -23V-27', 'z-line')}
    ${path('M-46 2C-42 -22 -44 -34 -36 -50M46 2C42 -22 44 -34 36 -50M-30 0C-28 -18 -28 -28 -20 -42M30 0C28 -18 28 -28 20 -42', 'z-trunk')}
    ${path('M-62 -34C-70 -46 -60 -56 -52 -56C-52 -70 -34 -76 -24 -70C-16 -82 14 -82 22 -70C34 -76 52 -70 52 -56C60 -56 70 -46 62 -34C52 -28 44 -34 38 -38C30 -30 24 -34 18 -40C10 -46 -10 -46 -18 -40C-24 -34 -30 -30 -38 -38C-44 -34 -52 -28 -62 -34z', 'z-pine')}
    ${path('M-44 -52q8 -6 16 0M-10 -62q9 -6 18 0M26 -54q8 -6 16 0', 'z-thin')}`);
  const cliff = path(`M${x + 296} ${G}C${x + 300} 130 ${x + 306} 92 ${x + 322} 76H${x + 362}C${x + 378} 96 ${x + 384} 140 ${x + 390} ${G}z`, 'z-stone')
    + path(`M${x + 332} 77C${x + 330} 110 ${x + 326} 150 ${x + 322} ${G}H${x + 364}C${x + 358} 150 ${x + 354} 110 ${x + 352} 77z`, 'z-sea')
    + path(`M${x + 337} 82C${x + 336} 116 ${x + 333} 150 ${x + 331} 184M${x + 343} 80V186M${x + 348} 84C${x + 349} 116 ${x + 352} 150 ${x + 354} 184`, 'z-wave');
  return [cedar(x + 280, G, 84), cedar(x + 302, G, 112, 'z-g'), cliff, path(`M${x + 306} ${G + 2}c14-8 62-8 76 0 5 5 5 9 0 12h-76c-6-4-6-8 0-12z`, 'z-b0'),
    cedar(x + 386, G + 2, 118), cedar(x + 408, G + 4, 92, 'z-g'), tunnel].join('');
}

/* ---------- 第三天：集集的木造車站、竹林、宜蘭外海的龜山島 ---------- */
function scene3(x) {
  const leaf = (a, b) => path(`M${x + a} ${b}c-4 -4 -9 -5 -15 -3c3 4 9 6 15 3z`, 'z-leaf');
  return [
    path(`M${x + 296} ${G - 14}H${x + 430}V${SCENE_H}H${x + 286}z`, 'z-sea'),
    path(`M${x + 306} ${G - 6}q9-3 18 0t18 0M${x + 350} ${G}q9-3 18 0t18 0M${x + 384} ${G - 8}q8-3 16 0t16 0M${x + 320} ${G + 6}q9-3 18 0t18 0`, 'z-wave'),
    path(`M${x + 318} ${G - 14}c5-6 11-8 17-6 8-16 24-24 38-18 14 5 21 15 29 24z`, 'z-pine'),
    // 木造車站＋鐵軌
    path(`M${x + 140} ${G + 3}H${x + 286}M${x + 140} ${G + 8}H${x + 286}`, 'z-line'),
    path(Array.from({ length: 12 }, (_, i) => `M${x + 146 + i * 12} ${G + 1}v9`).join(''), 'z-line'),
    at(x + 214, G - 2, `${rect(-46, -30, 92, 30, 'z-t')}${path('M-46 -20H46M-46 -10H46', 'z-thin')}${rect(-10, -24, 20, 24, 'z-door')}${rect(-38, -24, 18, 12, 'z-w')}${rect(20, -24, 18, 12, 'z-w')}${path('M-29 -24v12M29 -24v12M-38 -18h18M20 -18h18', 'z-thin')}
      ${roof(0, -50, 60, 112, 22, 3)}${tiles(0, -50, 60, 112, 22, 8)}${path('M-20 -29L0 -48L20 -29z', 'z-w')}${path('M-23 -28L0 -50L23 -28', 'z-line')}${dot(0, -36, 4, 'z-y')}`),
    bamboo(x + 290, G + 8, 176, 7, 'z-g'), bamboo(x + 302, G + 8, 190, 7.5, 'z-gl'), bamboo(x + 314, G + 8, 184, 7, 'z-g'),
    leaf(288, 70), leaf(289, 88), leaf(304, 52), leaf(298, 104),
  ].join('');
}

/* ---------- 遠山、山霧、近景茶園 ---------- */
function farLayer(W) {
  const ridge = (y, amp, step, seed) => {
    let d = `M-300 ${SCENE_H}V${y}`;
    let x = -300, i = 0;
    while (x < W + 600) {
      const a = Math.sin(seed + i * 1.9) * amp, b = Math.cos(seed * 2 + i * 1.3) * amp;
      d += `C${r1(x + step * .3)} ${r1(y - amp + a)} ${r1(x + step * .6)} ${r1(y - amp * .6 + b)} ${r1(x + step)} ${r1(y + a * .4)}`;
      x += step; i++;
    }
    return d + `V${SCENE_H}z`;
  };
  return path(ridge(132, 20, 176, 1.1), 'z-m1') + path(ridge(154, 15, 132, 2.7), 'z-m2');
}
// 山霧：每一天一組，間距＝這一層一天走的距離
function mistLayer(step) {
  let s = '';
  for (let i = -2; i <= SCENES + 1; i++) {
    const x = i * step + 20;
    s += fog(x + 190, 108, [[0, 0, 70, 7], [46, -5, 62, 8], [-30, 6, 48, 5]], .7);
    s += fog(x + 330, 56, [[0, 0, 58, 6], [40, 6, 52, 5]], .6);
  }
  return s;
}
// 近景：茶園，左下角墊「預計總花費」，右下角收邊
function frontLayer(step) {
  let s = '';
  for (let i = -1; i <= SCENES; i++) {
    const x = i * step;
    s += hedge(x - 26, 176, 7) + hedge(x - 40, 183, 11);
    s += hedge(x + 352, 181, 5);
  }
  return s;
}

/* ---------- 會動、可以點的小圖 ----------
   n 第幾天；x、y、w、h 是在那一天場景裡的位置（左上角與大小）；toy 對到 js/lib/toys.js */
const spr = (vb, w, h, body) => `<svg viewBox="${vb}" width="${w}" height="${h}" aria-hidden="true" focusable="false">${body}</svg>`;

// 一家人的車（面向右）
const carBody = `${path('M2 20C2 14 6 13 12 12L20 4H42L52 12C60 13 64 15 64 21V25H2z', 'z-r')}${path('M17 12L23 6.5H31V12zM34 12V6.5H41L47 12z', 'z-w')}${rect(18, 0, 24, 4, 'z-t', 1)}${path('M31 13v12M8 18h5', 'z-thin2')}${dot(61, 18, 1.8, 'z-y')}${dot(16, 25, 5.5, 'z-dark')}${dot(16, 25, 2.2, 'z-w')}${dot(50, 25, 5.5, 'z-dark')}${dot(50, 25, 2.2, 'z-w')}`;
const car = (n, x, y) => ({ n, id: `car${n}`, cls: 'pz-car', toy: 'car', x, y, w: 50, h: 24, svg: spr('0 -1 66 32', 50, 24.2, carBody) });

// 山夜才看得到的燈光（一團暖光，疊在建築上）
const glow = (n, id, cx, cy, w, h) => ({ n, id: `glow-${id}`, cls: 'pz-glow', x: cx - w / 2, y: cy - h / 2, w, h, svg: '' });

export const SPRITES = [
  glow(1, 'fort', 206, 142, 70, 80), glow(1, 'confucius', 330, 148, 140, 80),
  glow(3, 'station', 214, 166, 110, 50),
  ...[[238, 121, 1], [252, 129, 0], [266, 129, 1], [280, 122, 0]].map(([x, y, red], i) => (
    { n: 1, id: `lan${i}`, cls: 'pz-lan', toy: 'lantern', x: x - 9, y: y - 4, w: 18, h: 24, svg: spr('-9 -5 18 26', 18, 26, `${path('M0 -4v4', 'z-line')}${rect(-4, 0, 8, 2, 'z-k')}${path('M-4.4 2C-7 6 -7 12 -4.4 15.5H4.4C7 12 7 6 4.4 2z', red ? 'z-r lan-f' : 'z-w lan-f')}${path('M-6 6.6h12M-6 11h12', 'z-thin')}${rect(-4, 15.5, 8, 2, 'z-k')}`) })),
  { n: 1, id: 'fort', cls: 'pz-hit', toy: 'fort', x: 171, y: 80, w: 62, h: 108, svg: '' },
  { n: 1, id: 'confucius', cls: 'pz-hit', toy: 'confucius', x: 275, y: 98, w: 110, h: 90, svg: '' },
  { n: 2, id: 'tunnel', cls: 'pz-hit', toy: 'tunnel', x: 156, y: 108, w: 120, h: 80, svg: '' },
  { n: 2, id: 'fall', cls: 'pz-hit', toy: 'fall', x: 314, y: 74, w: 60, h: 114, svg: '' },
  { n: 3, id: 'station', cls: 'pz-hit', toy: 'station', x: 158, y: 134, w: 112, h: 56, svg: '' },
  { n: 3, id: 'bamboo', cls: 'pz-hit', toy: 'bamboo', x: 284, y: 14, w: 40, h: 168, svg: '' },
  { n: 3, id: 'turtle', cls: 'pz-hit', toy: 'turtle', x: 316, y: 142, w: 88, h: 34, svg: '' },
  car(1, 236, 170), car(2, 254, 170), car(3, 128, 168),
];

const SCENE_FN = [scene1, scene2, scene3];

// parallax＝true：四層各走各的速度（華麗版）；false：同速（適中版）
export function panoramaHtml({ parallax = false } = {}) {
  const W = SCENE_W * SCENES;
  const layer = (name, body) => `<div class="pano-l" data-l="${name}"><svg viewBox="-300 0 ${W + 900} ${SCENE_H}" width="${W + 900}" height="${SCENE_H}" aria-hidden="true" focusable="false">${body}</svg>${name === 'main' ? spritesHtml() : ''}</div>`;
  const step = (name) => SCENE_W * (parallax ? SPEED[name] : 1);
  const ground = path(`M-300 ${G}H${W + 600}V${SCENE_H + 10}H-300z`, 'z-ground');
  const main = SCENE_FN.map((f, i) => `<g>${f(i * SCENE_W)}</g>`).join('');
  return layer('far', farLayer(W)) + layer('mist', mistLayer(step('mist'))) + layer('main', ground + main) + layer('front', frontLayer(step('front')));
}

// 標題後面的白霧（不跟著長卷移動）：不管哪一天的地標走到這裡，字都看得清楚
export const brandCloud = () => `<svg class="brand-cloud" viewBox="0 0 270 78" width="270" height="78" aria-hidden="true" focusable="false">${fog(0, 0, [[70, 22, 150, 26], [90, 46, 165, 30], [60, 66, 130, 18]], .9)}</svg>`;

function spritesHtml() {
  return SPRITES.map((s, i) => `<span class="pz ${s.cls}" data-id="${s.id}"${s.toy ? ` data-toy="${s.toy}"` : ''} data-n="${s.n}" style="left:${(s.n - 1) * SCENE_W + s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px${/glow|lan/.test(s.cls) ? `;--fd:${-(i * 37 % 50) / 10}s` : ''}">${s.svg}</span>`).join('');
}
