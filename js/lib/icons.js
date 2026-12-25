// 長卷版的圖示：全部是內嵌 SVG 線條圖示（Lucide 風格，24×24、線寬 1.75、圓角端點）
// - ic(name, cls)：回傳 <svg> 字串，放在模板字串裡用
// - iconize(root)：把畫面上殘留的 emoji 換成同一套圖示（舊頁面、資料裡的 ⚠ 🟡 之類）
//   「文A」是文字不是 emoji，不會被換掉。輸入框、選單選項、使用者自己寫的文字（[data-raw]）不動。
// 圖形參考 Lucide（ISC License）；鳥居、花磚、鹿等是自己畫的。
import { keepTogether } from './nobreak.js';

const P = {
  map: '<path d="M14.1 5.1 9 3 3 5v16l6-2 6 2 6-2V3z" stroke-linejoin="round"/><path d="M9 3v16M15 5v16"/>',
  pin: '<path d="M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  camera: '<path d="M14.5 4h-5L7.5 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3.5z"/><circle cx="12" cy="13" r="3.5"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  yen: '<path d="M12 2v20M17 6.5C16 5 14.3 4.5 12 4.5c-2.8 0-4.8 1.2-4.8 3.5 0 5 10 2.5 10 7.5 0 2.5-2.2 4-5.2 4-2.5 0-4.5-.8-5.5-2.5"/>',
  banknote: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  wallet: '<path d="M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2"/><path d="M3 6v12a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-3"/>',
  addyen: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="M9 9v6M7 12h4M19 9v6M16 12h6"/>',
  coins: '<circle cx="8" cy="8" r="6"/><path d="M18.1 10.4A6 6 0 1 1 10.3 18M7 6h1v4M16.7 13.9l.7.7-2.8 2.8"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"/><path d="M13 5v2M13 17v2M13 11v2"/>',
  bulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5A6 6 0 1 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6M10 22h4"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  train: '<rect x="4" y="3" width="16" height="16" rx="3"/><path d="M4 11h16M12 3v8M8 19l-2 3M16 19l2 3M8 15h.01M16 15h.01"/>',
  subway: '<rect x="5" y="3" width="14" height="15" rx="4"/><path d="M5 10h14M9 14h.01M15 14h.01M8 18l-2 4M16 18l2 4M9 6.5h6"/>',
  tram: '<rect x="4" y="5" width="16" height="13" rx="2"/><path d="M4 11h16M12 5v6M9 2l3 3 3-3M8 18l-2 4M16 18l2 4"/>',
  shinkansen: '<path d="M3 16h14a4 4 0 0 0 4-4c0-3-4-6-10-6H3z"/><path d="M3 11h17M6 20l-1 2M16 20l1 2M3 20h18"/>',
  bus: '<path d="M8 6v6M16 6v6M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>',
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  ship: '<path d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1 .6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M19.4 17.9 21 13l-9-4-9 4 1.6 4.9M12 9V3M8 5h8"/>',
  walk: '<circle cx="13" cy="4" r="2"/><path d="m9 21 2.5-6-3-3 1.2-5 4.3 3.5 3 .5M8.5 12 6 15"/>',
  food: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>',
  bowl: '<path d="M3 11h18a9 9 0 0 1-18 0z"/><path d="M8 7c0-1.5 1.5-1.5 1.5-3M13 7c0-1.5 1.5-1.5 1.5-3"/>',
  fish: '<path d="M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6z"/><path d="M18 12v.5M7 10.7C5.2 9.2 3 9 2 9c0 1 .4 2.6 1.5 3-1.1.4-1.5 2-1.5 3 1 0 3.2-.2 5-1.7"/>',
  bento: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14M3 12h9"/><circle cx="16.5" cy="10" r="1.5"/>',
  hill: '<path d="m2 20 7-13 4.5 8L16 11l6 9z"/><circle cx="18" cy="5" r="2"/>',
  home: '<path d="m3 11 9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  wc: '<circle cx="7" cy="4.5" r="2"/><path d="M5 21v-6H3.5L5.5 9h3l2 6H9v6M12.5 3v18"/><circle cx="18" cy="4.5" r="2"/><path d="M16.5 21v-7H15V9h6v5h-1.5v7"/>',
  fuel: '<path d="M3 21h12M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M4 10h10M14 12h2a2 2 0 0 1 2 2v3a1.5 1.5 0 0 0 3 0V9l-3-3"/>',
  torii: '<path d="M3 5c6 1.4 12 1.4 18 0l-.8 3H3.8z"/><path d="M5 11.5h14M7 8v13M17 8v13"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
  bed: '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  alarm: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M5 3 2 6M22 6l-3-3"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4"/>',
  swap: '<path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>',
  alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.5 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3z"/><path d="M12 9v4M12 17h.01"/>',
  siren: '<path d="M7 18v-6a5 5 0 1 1 10 0v6M5 21a1 1 0 0 1-1-1v-1a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1zM21 12h1M18.5 4.5 18 5M2 12h1M12 2v1M4.9 4.9l.7.7M12 12v6"/>',
  hospital: '<path d="M12 6v4M14 14h-4M14 18h-4M14 8h-4"/><path d="M18 12h2a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h2"/><path d="M18 22V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v18"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z"/>',
  speech: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/>',
  volume: '<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6M19.4 18.4a9 9 0 0 0 0-12.8"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/>',
  passport: '<rect x="4" y="2" width="16" height="20" rx="2"/><circle cx="12" cy="10" r="3.5"/><path d="M9 17h6"/>',
  backpack: '<path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M8 10h8M8 18h8M8 22v-6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v6M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>',
  luggage: '<path d="M6 20a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2"/><path d="M8 18V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14M10 20h4"/><circle cx="16" cy="20" r="2"/><circle cx="8" cy="20" r="2"/>',
  chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16M18 17V9M13 17V5M8 17v-3"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zM22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  seal: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z"/><path d="M8.5 8.5h7M12 8.5v8M8 16.5h8M12 12h3"/>',
  gear: '<path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  checkbox: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m9 12 2 2 4-4"/>',
  ring: '<circle cx="12" cy="12" r="8"/>',
  dot: '<circle cx="12" cy="12" r="5" fill="currentColor" stroke="none"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  right: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  left: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  chevdown: '<path d="m6 9 6 6 6-6"/>',
  chevright: '<path d="m9 18 6-6-6-6"/>',
  sub: '<path d="M4 4v7a4 4 0 0 0 4 4h12M15 10l5 5-5 5"/>',
  enter: '<path d="M20 4v7a4 4 0 0 1-4 4H4M9 10l-5 5 5 5"/>',
  undo: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  shuffle: '<path d="m18 14 4 4-4 4M18 2l4 4-4 4M2 18h1.97a4 4 0 0 0 3.3-1.7l5.47-8.6a4 4 0 0 1 3.3-1.7H22M2 6h1.97a4 4 0 0 1 3.3 1.7l.53.8M22 18h-5.96a4 4 0 0 1-3.3-1.7l-.53-.8"/>',
  pen: '<path d="M21.2 6.8a2.8 2.8 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8L2 22l5-1.3a2 2 0 0 0 .8-.5z"/><path d="m15 5 4 4"/>',
  sign: '<path d="M12 20h9M16.4 3.6a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2M10 11v6M14 11v6"/>',
  save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7M7 3v4a1 1 0 0 0 1 1h7"/>',
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13"/>',
  puzzle: '<path d="M15.4 19.4a1 1 0 0 1 .5.9 2.4 2.4 0 1 1-3.9-1.9c.3-.2.4-.6.3-.9a1 1 0 0 0-.7-.5L4 15.5a1 1 0 0 1-.8-1.2l1.3-6.8a1 1 0 0 1 1.2-.8l1.9.4a1 1 0 0 0 1-.4 2.4 2.4 0 1 1 3.7.7 1 1 0 0 0-.3 1l1.5.3a1 1 0 0 1 .8 1.2l-.4 1.9a1 1 0 0 0 .4 1 2.4 2.4 0 1 1-.7 3.7 1 1 0 0 0-1-.3"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  clip: '<path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l8.6-8.6a4 4 0 0 1 5.7 5.7l-8.6 8.6a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  star: '<path d="M11.5 2.3a.5.5 0 0 1 1 0l2.3 4.7a2 2 0 0 0 1.5 1.1l5.2.8a.5.5 0 0 1 .3.9l-3.8 3.7a2 2 0 0 0-.6 1.8l.9 5.2a.5.5 0 0 1-.8.6l-4.6-2.5a2 2 0 0 0-1.9 0l-4.6 2.5a.5.5 0 0 1-.8-.6l.9-5.2a2 2 0 0 0-.6-1.8L2.2 9.8a.5.5 0 0 1 .3-.9l5.2-.8a2 2 0 0 0 1.5-1.1z"/>',
  clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 12h6M9 16h4"/>',
  battery: '<rect x="2" y="7" width="16" height="10" rx="2"/><path d="M22 11v2M6 11v2M10 11v2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
  rain: '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2M16 14v6M8 14v6M12 16v6"/>',
  sparkle: '<path d="M9.9 15.5A2 2 0 0 0 8.5 14l-6.1-1.6a.5.5 0 0 1 0-1L8.5 9.9A2 2 0 0 0 9.9 8.5l1.6-6.1a.5.5 0 0 1 1 0l1.6 6.1a2 2 0 0 0 1.4 1.4l6.1 1.6a.5.5 0 0 1 0 1L15.5 14a2 2 0 0 0-1.4 1.4l-1.6 6.1a.5.5 0 0 1-1 0z"/>',
  palette: '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2a10 10 0 0 0 0 20 1.7 1.7 0 0 0 1.7-1.7c0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1a1.7 1.7 0 0 1 1.6-1.6h2A5.6 5.6 0 0 0 22 11c0-5-4.5-9-10-9z"/>',
  archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/>',
  cone: '<path d="M9.3 6.2 4.5 20h15L14.7 6.2a2.8 2.8 0 0 0-5.4 0z"/><path d="M7.5 12h9M3 20h18"/>',
  shrimp: '<path d="M11 12h.01M13 22c.5-.5 1.1-1 2.5-1-1.4 0-2-.5-2.5-1M14 2a3.3 3.3 0 0 1-3 3"/><path d="M18 2c-6.5 0-12.8 4-13 11a6.3 6.3 0 0 0 6.6 7.9c.4 0 .9 0 1.4-.1M22 8.8C21.8 13 17.7 17 12.9 17h-.9"/><path d="M5.3 9.2C7 10.2 9 11 12 11c3.5 0 6.4-1.3 9-3.3"/>',
  ume: '<circle cx="12" cy="6.2" r="3.2"/><circle cx="17.5" cy="10.2" r="3.2"/><circle cx="15.4" cy="16.6" r="3.2"/><circle cx="8.6" cy="16.6" r="3.2"/><circle cx="6.5" cy="10.2" r="3.2"/><circle cx="12" cy="12" r="1.6"/>',
};

// 一個圖示：size 預設 18（按鈕內），小標籤用 'sm'（14px）
export function ic(name, cls = '') {
  const body = P[name] || P.ring;
  return `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}
export const hasIcon = (name) => Object.prototype.hasOwnProperty.call(P, name);

// 行程類別 → 圖示、中文
export const KIND_ICON = {
  transit: 'car', meal: 'bowl', sight: 'hill',
  conference: 'mic', shopping: 'bag', hotel: 'bed', free: 'clock',
};
// 交通方式 → [中文, 圖示]
export const MODE = {
  walk: ['步行', 'walk'], subway: ['地鐵', 'subway'], train: ['電車', 'train'], bus: ['公車', 'bus'],
  taxi: ['計程車', 'car'], boat: ['船', 'ship'], car: ['開車', 'car'],
};

// emoji → 圖示（殘留在舊頁面字串或資料裡的）
const EMOJI = {
  '🗺': 'map', '📍': 'pin', '📷': 'camera', '🖼': 'image', '💴': 'banknote', '💰': 'coins', '👛': 'wallet',
  '🎯': 'target', '💳': 'card', '📱': 'phone', '🧾': 'receipt', '🎫': 'ticket', '🎟': 'ticket', '💡': 'bulb',
  '✈': 'plane', '🚇': 'subway', '🚆': 'train', '🚄': 'shinkansen', '🚋': 'tram', '🚌': 'bus', '🚕': 'car',
  '🚗': 'car', '⛴': 'ship', '🚶': 'walk', '🍽': 'food', '🍣': 'fish', '🍱': 'bento', '🚻': 'wc', '⛽': 'fuel', '🏠': 'home', '⛰': 'hill', '🛍': 'bag',
  '🏨': 'bed', '🕐': 'clock', '⏰': 'alarm', '🎤': 'mic', '💱': 'swap', '⚠': 'alert', '🚨': 'siren',
  '🏥': 'hospital', '🗣': 'speech', '💬': 'chat', '🔊': 'volume', '🌐': 'globe', '🛂': 'passport', '🎒': 'backpack',
  '🧳': 'luggage', '📊': 'chart', '📋': 'clipboard', '⚙': 'gear', '✅': 'checkbox', '✓': 'check', '✕': 'x',
  '▾': 'chevdown', '↳': 'sub', '↵': 'enter', '↺': 'undo', '🔀': 'shuffle', '✍': 'sign', '✎': 'pen',
  '🗑': 'trash', '💾': 'save', '📤': 'share', '🧩': 'puzzle', '📅': 'calendar', '🗓': 'calendar', '📎': 'clip',
  '🔎': 'search', '🔗': 'link', '🔒': 'lock', '⭐': 'star', '🔋': 'battery', '☀': 'sun', '🌧': 'rain',
  '🆕': 'sparkle', '✨': 'sparkle', '🎨': 'palette', '🗄': 'archive', '🚧': 'cone', '🦐': 'shrimp', '🟡': 'dot', '⭘': 'ring',
};
const FLAGS = { '🇯🇵': '日', '🇬🇧': '英', '🇺🇸': '英', '🇹🇼': '中' };
const KEYS = Object.keys(EMOJI).sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const RE = new RegExp(`(${Object.keys(FLAGS).join('|')}|${KEYS.join('|')})[\\uFE0E\\uFE0F]?`, 'gu');
// 先用便宜的範圍篩掉絕大多數沒有 emoji 的文字，再跑上面那條長的
const MAYBE = /[\u2190-\u2BFF\uD83C-\uDBFF]/;
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'svg', 'SVG', 'CANVAS', 'TITLE']);

function hasEmoji(text) {
  if (!MAYBE.test(text)) return false;
  RE.lastIndex = 0;
  return RE.test(text);
}
const isSmall = (el) => { try { return parseFloat(getComputedStyle(el).fontSize) < 14; } catch { return false; } };

function replaceIn(node, small) {
  const text = node.nodeValue;
  const parent = node.parentNode;
  if (!parent) return;
  // 下拉選單的選項放不了 SVG：拿掉 emoji 就好
  if (parent.nodeName === 'OPTION' || parent.nodeName === 'OPTGROUP') {
    node.nodeValue = text.replace(RE, '').replace(/^\s+/, '');
    return;
  }
  const frag = document.createDocumentFragment();
  let last = 0;
  RE.lastIndex = 0;
  text.replace(RE, (m, key, idx) => {
    if (idx > last) frag.appendChild(document.createTextNode(text.slice(last, idx)));
    if (FLAGS[key]) {
      const s = document.createElement('span');
      s.className = 'flag-txt';
      s.textContent = FLAGS[key];
      frag.appendChild(s);
    } else {
      const tpl = document.createElement('template');
      tpl.innerHTML = ic(EMOJI[key], `${small ? 'sm ' : ''}em em-${EMOJI[key]}`);
      frag.appendChild(tpl.content);
    }
    last = idx + m.length;
    return m;
  });
  if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
  parent.replaceChild(frag, node);
}

function skipEl(el) {
  for (let e = el; e && e.nodeType === 1; e = e.parentNode) {
    if (SKIP.has(e.nodeName) || e.isContentEditable || e.hasAttribute('data-raw')) return true;
  }
  return false;
}

/** 把一批節點裡的 emoji 換成圖示，再一起修換行。
    要問瀏覽器的樣式先全部問完才開始改畫面：一問一改交錯的話，瀏覽器每次都要重算一遍 */
export function iconize(...roots) {
  const texts = [];
  const todo = new Set();
  const seen = new Map();   // 同一個父元素只往上爬一次
  const skip = (el) => { let v = seen.get(el); if (v === undefined) { v = skipEl(el); seen.set(el, v); } return v; };
  for (const root of roots) {
    if (!root) continue;
    if (root.nodeType === 3) {
      // 標籤之間的換行空白不處理，不然每一個都會讓整個容器重跑一次
      if (!root.nodeValue.trim() || !root.parentNode || skip(root.parentNode)) continue;
      texts.push(root); todo.add(root.parentNode);
      continue;
    }
    if (root.nodeType !== 1 || skip(root)) continue;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (skip(n.parentNode) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) texts.push(n);
    todo.add(root);
  }
  texts.filter(n => hasEmoji(n.nodeValue)).map(n => [n, isSmall(n.parentNode)]).forEach(([n, small]) => replaceIn(n, small));
  if (todo.size) keepTogether(...todo);
}

let flushNow = () => {};
/** 剛放好新畫面、接著就要量位置或捲動時先呼叫：把排隊中的圖示和換行修正做完，瀏覽器只要排版一次 */
export function settleIcons() { flushNow(); }

// 整份文件：之後畫出來的新節點也一起換（底部面板、浮層、提示條）
export function watchIconize(target = document.body) {
  iconize(target);
  let queued = new Set();
  let scheduled = false;
  const flush = () => {
    scheduled = false;
    const q = queued; queued = new Set();
    // 整棵一起加進來時，只處理最外層；裡面的節點不用再各跑一次
    // iconized：建頁面的人已經自己換好了（滑動換日先建好的那一頁）
    iconize(...[...q].filter(n => n.isConnected && !n.iconized && !hasQueuedParent(n, q)));
    observer.takeRecords();   // 自己剛剛換出來的圖示和 <span> 不用再處理一輪
  };
  const collect = (muts) => {
    for (const m of muts) {
      if (m.type === 'characterData') queued.add(m.target);
      else m.addedNodes.forEach(n => queued.add(n));
    }
  };
  const observer = new MutationObserver((muts) => {
    collect(muts);
    if (!scheduled) { scheduled = true; queueMicrotask(flush); }
  });
  flushNow = () => { collect(observer.takeRecords()); if (queued.size) flush(); };
  observer.observe(target, { childList: true, subtree: true, characterData: true });
}
function hasQueuedParent(n, q) {
  for (let e = n.parentNode; e; e = e.parentNode) if (q.has(e)) return true;
  return false;
}
