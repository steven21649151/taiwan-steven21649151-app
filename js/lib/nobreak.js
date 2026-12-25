// 不當換行修正：把不該被拆開的短字串包成 <span class="nb">（white-space: nowrap）
// 1. 數字和單位、金額、日期時間、短括號：「約 35 分」「NT$2,000–3,000」「1/27 18:00」「（截圖）」
// 2. 段落最後 5 個字包在一起，最後一行不會只剩一兩個字（例如「…正 ⏎ 對面。」）
// 只動畫面上的 DOM，不改 data/*.json。icons.js 的 iconize（含 MutationObserver）換完 emoji 後會呼叫這裡。

const MONEY = String.raw`(?:約\s?|≈\s?)?(?:NT\$|\$)\s?[\d,]+(?:\s?[–~〜-]\s?[\d,]+)?`;
const DATETIME = String.raw`\d{1,2}\/\d{1,2}(?:\s?[–~〜-]\s?\d{1,2}(?:\/\d{1,2})?)?(?:\s\d{1,2}:\d{2}(?:\s?[–~〜-]\s?\d{1,2}:\d{2})?)?`;
const TIME = String.raw`(?:約\s?)?\d{1,2}:\d{2}(?:\s?[–~〜-]\s?\d{1,2}:\d{2})?`;
const UNIT = String.raw`(?:約\s?)?\d+(?:[.,]\d+)?(?:\s?[–~〜-]\s?\d+(?:[.,]\d+)?)?\s?(?:分鐘|小時|公尺|公里|品種|萬|分|天|晚|號|站|名|座|株|樓|個|張|次|人|年|歲|種|段|條|折|元|円|點|頭|間|km|kg|㎡|cm|m|F|%)(?![A-Za-z])`;
// 短括號：全形 1–10 字、半形 1–12 字
const PAREN = String.raw`（[^（）\n]{1,10}）|\([^()\n]{1,12}\)`;
const RE = new RegExp(`(${PAREN}|${MONEY}|${DATETIME}|${TIME}|${UNIT})`, 'gu');

const SKIP_SEL = 'script,style,textarea,input,select,option,svg,.nb,.script-page,[data-raw],[contenteditable]';

// 一次處理期間的快取：同一個元素的 display、是否跳過、屬於哪個區塊只算一次。
// （原本每個文字節點都往上爬、每層都問 getComputedStyle，換一天要多花一百多毫秒）
// 只在 keepTogether 執行中有效：過程中只會插入 <span>，不會改變既有元素的 display。
let displays = null;
let skips = null;
let owners = null;
function displayOf(el) {
  if (el.className === 'nb' || el.className === 'nb nb-tail') return 'inline';     // 自己包的 span，不用問
  let d = displays?.get(el);
  if (d === undefined) { d = getComputedStyle(el).display; displays?.set(el, d); }
  return d;
}
function isSkipped(el) {
  let v = skips?.get(el);
  if (v === undefined) { v = !!el.closest(SKIP_SEL); skips?.set(el, v); }
  return v;
}
const isInline = (el) => displayOf(el).startsWith('inline');

function makeNb(t, cls = 'nb') {
  const s = document.createElement('span');
  s.className = cls;
  s.textContent = t;
  return s;
}

// 1. 數字單位、金額、日期時間、短括號
function wrapText(node) {
  let raw = node.nodeValue;
  if (!raw || !raw.trim()) return;
  const parent = node.parentNode;
  if (!parent || parent.nodeType !== 1 || isSkipped(parent)) return;
  // flex／grid 容器裡直接放的字會變成一個個項目，插 span 會把一行字拆成好幾塊，所以不動
  if (/flex|grid/.test(displayOf(parent))) return;
  // 「約 」「≈」後面緊接著已經包好的數字（.nw／.nb）時，把這個字搬進去，不要被斷開
  const nx = node.nextSibling;
  const pre = raw.match(/(約\s?|≈\s?|NT\$)$/);
  if (pre && nx && nx.nodeType === 1 && (nx.classList.contains('nw') || nx.classList.contains('nb'))) {
    node.nodeValue = raw.slice(0, raw.length - pre[0].length);
    nx.insertBefore(document.createTextNode(pre[0]), nx.firstChild);
    raw = node.nodeValue;
  }
  if (raw.length < 3) return;
  const matches = [];
  RE.lastIndex = 0;
  for (let m; (m = RE.exec(raw));) { if (m[0].length >= 3) matches.push([m.index, m.index + m[0].length]); }
  if (!matches.length) return;
  const frag = document.createDocumentFragment();
  let last = 0;
  for (const [a, b] of matches) {
    if (a > last) frag.appendChild(document.createTextNode(raw.slice(last, a)));
    frag.appendChild(makeNb(raw.slice(a, b)));
    last = b;
  }
  if (last < raw.length) frag.appendChild(document.createTextNode(raw.slice(last)));
  parent.replaceChild(frag, node);
}

// 2. 段尾孤字：把段落最後約 5 個字（中日文一字、英數一個詞算一個）包在一起，
//    可以跨過前面的短元素（例如已經包好的「17:35」），最後一行不會只剩一兩個字。
const TOKEN = /[A-Za-z0-9$.,:/%+\-–]+|\s+|\S/gu;
const LEAD_PUNCT = /^[\s，。、：；！？）」』】〕,.;:!?)]+/u;
const WANT = 5;
const countTokens = (t) => (t.match(TOKEN) || []).filter(x => x.trim()).length;

function fixBlockTail(block) {
  if (!block || isSkipped(block) || /flex|grid/.test(displayOf(block))) return;
  if ((block.textContent || '').trim().length < 14) return;
  // 段落裡夾著區塊元素（例如 li 裡的說明文字後面接一排按鈕）時，每一段行內文字各自處理
  const kids = [...block.childNodes].filter(n => !(n.nodeType === 3 && !n.nodeValue.trim()) && n.nodeType !== 8);
  let run = [];
  const flush = () => {
    const len = run.map(n => n.textContent).join('').trim().length;
    if (len >= 14) tailIn(block, WANT, len, run);
    run = [];
  };
  for (const k of kids) {
    if (k.nodeType === 1 && !isInline(k)) flush(); else run.push(k);
  }
  flush();
}

// 在 container 的最後面收約 want 個字包起來；遇到很長的行內元素（例如粗體整句）就鑽進去收
function tailIn(container, want, fullLen, kidsIn) {
  const kids = kidsIn || [...container.childNodes].filter(n => !(n.nodeType === 3 && !n.nodeValue.trim()) && n.nodeType !== 8);
  if (!kids.length) return;
  const lastKid = kids[kids.length - 1];
  if (lastKid.nodeType === 1 && (lastKid.classList.contains('nb-tail') || !isInline(lastKid))) return;

  const items = [];      // 由後往前收的節點
  let have = 0;
  let split = null;      // 要從中間切開的文字節點與切點
  for (let i = kids.length - 1; i >= 0 && have < want; i--) {
    const k = kids[i];
    if (k.nodeType === 3) {
      const t = k.nodeValue.replace(/\s+$/, '');
      const toks = [...t.matchAll(TOKEN)];
      let need = want - have, cut = t.length;
      for (let j = toks.length - 1; j >= 0 && need > 0; j--) { cut = toks[j].index; if (toks[j][0].trim()) need--; }
      if (need > 0) { items.unshift(k); have += countTokens(t); continue; }
      // 不要以逗號、句號、空白開頭：標點留在前一行
      const lead = t.slice(cut).match(LEAD_PUNCT);
      if (lead) cut += lead[0].length;
      if (cut <= 0) { items.unshift(k); have = want; break; }
      if (cut < t.length) split = { node: k, cut };
      have = want;
      break;
    }
    if (k.nodeType !== 1 || !isInline(k)) break;
    if (k.nodeName === 'svg' && items.length) { items.unshift(k); have++; continue; }      // 小圖示跟著後面的字走，不要自己留在行尾
    if (k.closest(SKIP_SEL) && !k.classList.contains('nb') && !k.classList.contains('nw')) break;
    if (k.querySelector('img,button,input')) break;
    const len = (k.textContent || '').trim().length;
    if (len > 12) {
      // 長的行內元素：後面已收的都是標點或很短時，改在它裡面收
      if (have <= 1 && !k.classList.contains('nb') && !k.classList.contains('nw')) tailIn(k, want - have, fullLen);
      return;
    }
    items.unshift(k);
    have += Math.min(len, want);
  }
  if (!items.length && !split) return;
  let tailText = items.map(n => n.textContent).join('');
  if (split) tailText = split.node.nodeValue.slice(split.cut) + tailText;
  tailText = tailText.trim();
  if (tailText.length < 2 || tailText.length > 18 || tailText.length >= fullLen) return;
  if (!split && items.length === 1 && items[0].nodeType === 1 && items[0].classList.contains('nb')) return;

  // 項目之間的空白要一起搬，不然「金閣寺 · 東寺」會變成「金閣寺 ·東寺」
  const isGap = (n) => n?.nodeType === 3 && !n.nodeValue.trim();
  const move = items.flatMap((n, i) => (i && isGap(n.previousSibling) ? [n.previousSibling, n] : [n]));
  const wrap = document.createElement('span');
  wrap.className = 'nb nb-tail';
  if (split) {
    const v = split.node.nodeValue;
    const end = v.replace(/\s+$/, '').length;
    split.node.nodeValue = v.slice(0, split.cut);
    const after = split.node.nextSibling;
    split.node.parentNode.insertBefore(wrap, after);
    wrap.appendChild(document.createTextNode(v.slice(split.cut, end)));
    if (end < v.length) split.node.parentNode.insertBefore(document.createTextNode(v.slice(end)), after);
  } else {
    items[0].parentNode.insertBefore(wrap, items[0]);
  }
  move.forEach(n => wrap.appendChild(n));
}

function blockOf(n) {
  const start = n.parentElement;
  const hit = owners?.get(start);
  if (hit !== undefined) return hit;
  let e = start;
  while (e && e !== document.body && isInline(e)) e = e.parentElement;
  owners?.set(start, e);
  return e;
}

export function keepTogether(...roots) {
  displays = new Map(); skips = new Map(); owners = new Map();
  try { run(roots); }
  finally { displays = skips = owners = null; }
}

function run(roots) {
  const list = [];
  for (const root of roots) {
    if (root.nodeType !== 1 || root.closest(SKIP_SEL)) continue;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) list.push(n);
  }
  // 先把每個區塊和它裡面元素的 display 都問好，再開始包 <span>（一問一改交錯會讓瀏覽器一直重算）
  const blocks = new Set();
  list.forEach(n => { const b = n.parentNode && blockOf(n); if (b) blocks.add(b); });
  blocks.forEach(b => { if (!isSkipped(b)) for (const k of b.children) displayOf(k); });
  list.forEach(wrapText);
  blocks.forEach(fixBlockTail);
}
