// 集章本：三天走過的每一站各一枚印，加上結在竹枝上的今日好籤
import { escapeHtml } from '../lib/md.js';
import { STAMPS, stopsOfDay, allStamps, isTrial, stampSlot, shortName } from '../lib/stamps.js';
import { kujiButton, kujiHistory } from '../lib/omikuji.js';
import { bambooGrow, bambooOpen } from '../lib/art.js';

export async function render(root, params, ctx) {
  const days = ctx.data.days || [];
  const name = (id) => { const s = ctx.data.spots.find(x => x.id === id); return s ? (s.nameZh || s.name || '') : ''; };
  const stops = days.map(d => stopsOfDay(d));
  const total = new Set(stops.flat()).size;

  root.innerHTML = `
    <div class="wrap">
      <div class="topnav"><a class="back" href="#/tools">← 回小工具</a></div>
      <h1 class="page-title">集章本</h1>
      <div class="stp-top">
        <div class="stp-branch" id="stpBranch"></div>
        <p class="stp-sum"><b class="num" id="stpDone">0</b><span class="num"> / ${total}</span> 枚${isTrial() ? '<span class="stp-trial">試蓋中・1/27 自動清空重新開始</span>' : ''}</p>
      </div>
      ${kujiButton()}
      <div class="stp-book">
        ${days.map((d, i) => `
          <section class="stp-day" data-n="${d.n}">
            <header>
              <span class="stp-k" aria-hidden="true">${escapeHtml(d.kanji)}</span>
              <span class="stp-t"><b>第 ${d.n} 天</b><span class="num">${escapeHtml(String(d.date).slice(5).replace('-', '/'))}</span></span>
              <span class="stp-c num"></span>
            </header>
            <ul>${stops[i].map(id => `<li>${stampSlot(id, name(id), { big: true })}<span>${escapeHtml(shortName(name(id)))}</span></li>`).join('')}</ul>
          </section>`).join('')}
      </div>
      <p class="small faint stp-foot">到了就點一下空格蓋印，再點一次看大張紀念頁，可以存成圖片。印章只存在這支手機裡，設定頁的「一鍵匯出」會一起備份。</p>
    </div>`;

  let shown = -1;
  const paint = () => {
    if (!root.querySelector('#stpBranch')) return;
    const all = allStamps();
    const done = Object.keys(all).filter(id => STAMPS[id] && stops.flat().includes(id)).length;
    const open = bambooOpen(done, total);
    root.querySelector('#stpDone').textContent = String(done);
    root.querySelector('#stpBranch').innerHTML = bambooGrow({
      open, pop: shown >= 0 && open > shown ? open - 1 : -1,
      knots: kujiHistory().map(k => ({ label: k.luck, trial: isTrial() })),
    });
    shown = open;
    stops.forEach((ids, i) => {
      const sec = root.querySelectorAll('.stp-day')[i];
      const n = ids.filter(id => all[id]).length;
      sec.classList.toggle('full', n === ids.length && n > 0);
      sec.querySelector('.stp-c').textContent = n === ids.length && n > 0 ? '滿願' : `${n} / ${ids.length}`;
    });
  };
  paint();
  window.addEventListener('stamped', paint);
  window.addEventListener('kuji', paint);
  window.addEventListener('hashchange', () => { window.removeEventListener('stamped', paint); window.removeEventListener('kuji', paint); }, { once: true });
}
