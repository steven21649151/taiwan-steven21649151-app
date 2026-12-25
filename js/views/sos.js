// 出事了頁：照著做的步驟。電話一律 tel: 連結。
import { mapsUrl, nearbyUrl } from '../lib/maps.js';

const tel = (num, label) => `<div class="sos-line">${label} <a class="tel" href="tel:${num.replace(/[^\d]/g, '')}">${num}</a></div>`;
const ext = (href, label) => `<div class="sos-line"><a class="btn" href="${href}" target="_blank" rel="noopener">${label}</a></div>`;

export async function render(root) {
  root.innerHTML = `
    <div class="wrap">
      <div class="topnav"><a class="back" href="#/tools">← 回小工具</a></div>
      <h1 class="page-title">🚨 出事了</h1>
      <p class="small faint" style="margin-bottom:12px">照著上面往下做。<b>電話點下去會直接撥。</b></p>

      <section class="sos-card">
        <div class="sos-h">🚗 車子壞了、出車禍</div>
        <ol class="sos-steps">
          <li><b>先確定人平安。</b>有人受傷馬上打 119，再打 110。
            ${tel('119', '救護車')}${tel('110', '警察')}</li>
          <li><b>開警示燈，擺三角警示牌。</b>在高速公路上，人要<b>離開車子，站到護欄外面</b>，不要站在車子後面。</li>
          <li><b>在國道上</b>打 1968，可以叫拖吊、問路況。
            ${tel('1968', '國道客服')}</li>
          <li><b>車禍先拍照再移車</b>：兩台車的位置、車牌、損傷、路面。先不要私下簽和解。</li>
          <li><b>打給車險公司的道路救援。</b>電話在保單或保險卡上，出發前先存進手機。</li>
        </ol>
      </section>

      <section class="sos-card">
        <div class="sos-h">🏥 生病或受傷</div>
        <ol class="sos-steps">
          <li><b>很不舒服、胸痛、手腳突然沒力</b>：不要自己開車，直接叫救護車。
            ${tel('119', '救護車')}</li>
          <li><b>還好、可以走</b>：找最近的醫院急診，帶<b>健保卡</b>和平常吃的藥。
            ${ext(nearbyUrl('醫院 急診'), '找附近的急診 →')}</li>
          <li><b>在杉林溪、溪頭</b>：先找園區服務人員，他們最清楚怎麼下山最快。離醫院比較遠，早一點決定。
            ${ext(mapsUrl('竹山秀傳醫院'), '導航到竹山秀傳醫院 →')}</li>
          <li><b>在日月潭、車埕</b>：找埔里的大醫院。
            ${ext(mapsUrl('埔里基督教醫院'), '導航到埔里基督教醫院 →')}</li>
        </ol>
      </section>

      <section class="sos-card">
        <div class="sos-h">⛰ 山上沒訊號、起大霧</div>
        <ol class="sos-steps">
          <li><b>手機沒訊號也可以試 112</b>，只要附近有任何一家的訊號就打得通。
            ${tel('112', '緊急電話')}</li>
          <li><b>霧很濃</b>：開近光燈和霧燈，慢慢開到可以停的地方等。不要停在彎道，也不要開遠光燈。</li>
          <li><b>走散了</b>：約在停車的地方，不要兩邊同時找。</li>
        </ol>
      </section>

      <section class="sos-card">
        <div class="sos-h">💳 錢包、證件不見了</div>
        <ol class="sos-steps">
          <li><b>先打回剛剛去的店或服務區</b>，多半是忘在那裡。</li>
          <li><b>信用卡、提款卡馬上掛失</b>，打卡片背面的客服電話（出發前先存進手機）。</li>
          <li><b>身分證不見</b>：打 1996 掛失，回家再去戶政事務所補辦。
            ${tel('1996', '內政服務熱線')}</li>
        </ol>
      </section>
    </div>`;
}
