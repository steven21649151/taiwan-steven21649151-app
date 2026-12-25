// 長卷的小插圖（內嵌 SVG，細墨線＋柔和色）。顏色走 CSS 變數，深色模式（山夜）跟著換。
// - bambooTip()：每日頭卡右上斜出的竹枝（約 120×70）
// - dayArt(n)：每天最下面的小插圖（1 燈籠、2 杉木林、3 龜山島）

// 一叢竹葉：三片，往下散開。(x,y) 是葉柄的位置，r 決定大小
const leaves = (x, y, r, young = false) => `<g class="lf${young ? ' young' : ''}" transform="translate(${x} ${y}) scale(${(r / 7).toFixed(2)})">${
  [58, -8, -66].map((d, i) => `<path d="M0 0C-4 5 -3.6 12 0 ${i === 1 ? 21 : 18}C3.6 12 4 5 0 0z" transform="rotate(${d})"/>`).join('')}</g>`;

export function bambooTip() {
  return `<svg class="bam-tip" viewBox="0 0 120 70" width="120" height="70" aria-hidden="true" focusable="false">
    <path class="branch" d="M119 5C92 9 60 14 26 32"/><path class="node" d="M97 5.6l1 5.6M71 10.6l1.6 5.4M46 19l2.4 5"/>
    <path class="twig" d="M97 9q-3 5 -3 9M72 14q-4 5 -4 10M47 22q-4 4 -4 9M26 32q-5 2 -8 6"/>
    ${leaves(94, 18, 6)}${leaves(68, 24, 7, true)}${leaves(43, 31, 6.5)}${leaves(18, 38, 5.5, true)}
  </svg>`;
}

const ART = {
  // 燈籠（台南老街）
  1: `<path class="ln" d="M30 4v6M24 10h12"/><rect class="f-red" x="16" y="10" width="28" height="38" rx="12"/><path class="ln" d="M16.5 22h27M16.5 36h27M24 48v4h12v-4M30 52v5"/><path class="ln thin" d="M30 14v30"/>`,
  // 杉木林
  2: `${[14, 31, 47].map((x, i) => `<path class="f-green" d="M${x} ${6 + i % 2 * 6}l10 18h-5l8 14H${x - 13}l8-14h-5z"/><path class="ln" d="M${x} ${6 + i % 2 * 6}l10 18h-5l8 14H${x - 13}l8-14h-5zM${x} ${38 + i % 2 * 6}v${16 - i % 2 * 6}"/>`).join('')}<path class="ln" d="M4 55h52"/>`,
  // 龜山島
  3: `<circle class="f-gold" cx="46" cy="14" r="6"/><circle class="ln-only" cx="46" cy="14" r="6"/><path class="f-green" d="M8 38c3-3 6-4 9-3 4-9 12-13 20-10 7 2 11 8 14 13z"/><path class="ln" d="M8 38c3-3 6-4 9-3 4-9 12-13 20-10 7 2 11 8 14 13zM4 45c5-3 10-3 15 0s10 3 15 0 10-3 15 0 5 2 7 2M10 53c5-3 9-3 14 0s9 3 14 0 9-3 14 0"/>`,
};

export function dayArt(n) {
  const body = ART[n] || ART[1];
  return `<svg class="day-art" viewBox="0 0 60 60" width="56" height="56" aria-hidden="true" focusable="false">${body}</svg>`;
}

/**
 * 會長葉子的竹枝：open 叢已經長出來（最多 12 叢），其餘是新芽。
 * knots：結在枝上的好籤 [{ label, luck, trial }]，最多 6 支。
 * 打包清單（完成越多長越多）和集章本共用。
 */
const BUDS = [[34, 58, 7], [62, 44, 8], [86, 60, 6.5], [108, 34, 8], [132, 52, 7], [158, 26, 8.5], [180, 46, 7], [206, 30, 8], [230, 50, 7], [254, 24, 8], [278, 40, 7], [300, 18, 8.5]];
const KNOTS = [[60, 54], [109, 43], [156, 38], [205, 34], [254, 30], [298, 19]];   // 最多掛六支
export const LEAF_MAX = BUDS.length;
export function bambooGrow({ open = 0, pop = -1, knots = [] } = {}) {
  const tall = knots.length ? 104 : 78;
  return `<svg class="bam-grow" viewBox="0 0 320 ${tall}" aria-hidden="true" focusable="false">
    <path class="branch" d="M2 66C40 60 70 50 104 44S170 36 206 34S280 28 318 10M62 53C60 49 61 47 62 44M104 44C105 40 107 37 108 34M150 38C154 34 156 30 158 26M206 34v-4M250 31C252 28 253 26 254 24M34 61v-3M86 48C86 53 86 57 86 60M130 41C132 45 132 48 132 52M178 36C180 40 180 43 180 46M228 33C230 40 230 45 230 50M276 27C278 32 278 36 278 40"/>
    ${BUDS.map(([x, y, r], i) => (i < open
      ? `<g class="pg-b${i === pop ? ' pop' : ''}" style="transform-origin:${x}px ${y}px">${leaves(x, y - 4, r, i % 3 === 1)}</g>`
      : `<circle class="bud" cx="${x}" cy="${y}" r="2.6"/>`)).join('')}
    ${knots.slice(-6).map((k, i) => { const [x, y] = KNOTS[i]; return `<g class="pg-k${k.trial ? ' trial' : ''}" style="transform-origin:${x}px ${y}px"><path d="M${x - 6} ${y - 4}l12 6-1 5-12-6zM${x + 6} ${y - 4}l-12 6 1 5 12-6z"/><path d="M${x - 3} ${y + 5}l-4 20 6 1 3-20zM${x + 2} ${y + 5}l3 21 6-1-5-20z"/><text x="${x}" y="${y + 40}">${k.label}</text></g>`; }).join('')}
  </svg>`;
}
/** 完成比例 → 長幾叢：有做就至少一叢，全部做完才長滿 */
export const bambooOpen = (done, total) => (!done || !total ? 0 : done >= total ? LEAF_MAX : Math.min(LEAF_MAX - 1, Math.max(1, Math.floor(done / total * LEAF_MAX))));
