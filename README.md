# 台灣三日 · 隨身 App

2027/1/27–1/29 台南、溪頭、日月潭三天兩夜行程的離線 App。

## 怎麼打開

- 電腦上看：在這個資料夾按右鍵開 PowerShell，執行 `powershell -ExecutionPolicy Bypass -File .\serve.ps1`，再用瀏覽器開 `http://localhost:8080/`
- 直接點兩下 `index.html` 會開不起來，一定要用上面的方式
- 手機上用：要先放到網路上（例如 GitHub Pages），用手機開網址後選「加入主畫面」，之後沒訊號也能看

## 有什麼

- 行程：一般版和雨天版可以切換，開車那幾段有「這段想上廁所去哪」
- 休息站：每一段路可以停哪裡、開多久會到
- 記帳（新台幣）、打包和待辦、緊急電話、集章本、照片手帳

## 資料在哪裡

行程都在 `data/`，對應上一層的 `10_詳細行程_v4.md`。

| 檔案 | 內容 |
| --- | --- |
| `days.json`、`days_rain.json` | 每天行程、雨天版、預算 |
| `rest.json` | 每段路的休息站 |
| `spots.json` | 景點、餐廳、民宿 |
| `packing.json`、`tips.json`、`guides.json` | 待辦打包、提醒、說明 |
| `../photos/` | 景點照片，作者和授權在 `CREDITS.json`；只有餐點示意的會標「示意照」 |

記帳和照片只存在自己的手機裡。金額欄位是 `amt`（新台幣）。

## 改內容的時候

1. 改 `data/*.json`；有新的字要跑 `tools/subset_fonts.py` 重做字型
2. `sw.js` 的 `APP_VERSION` 加一號，`version.json` 的 `app` 改成一樣、`data` 填當下時間
3. 測離線：開 `http://localhost:8080/?sw=1`，再把網路關掉

網路上的版本任何人有網址就看得到，**不要把住家地址、訂房編號寫進來**。
