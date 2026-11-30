# 首頁資源與導覽穩定性優化（2026-11-24）

承接前輪仍偏慢的首頁與醫院導覽小幅位移。僅更新本地版本，沒有推送或部署。

## 修正內容

### 觸控首頁的隱性 3D 依賴

HeroScrollProgress 原本雖然沒有在觸控頁面掛載，靜態匯入仍將 Three.js 放入首屏依賴，下載約 723 KB 的未壓縮程式。改為非同步元件後，僅精確指標、可 hover 的寬桌面掛載。390px 手機及 1024px 觸控平板保留原有靜態品牌介紹與導覽。

桌面原有粒子、光暈、Logo 與進度條設計保留。

### Logo 資源

新增由原 PNG 轉碼的 hero-logo.webp，665,122 → 287,516 bytes，減少約 56.8%。解析度同為 748×748；逐像素驗證透明度與可見 RGB 差異均為 0。WebP 對完全透明區域的隱藏 RGB 做了最佳化，原 PNG 留存。

可用 `node scripts/optimize-hero-logo.mjs` 重現，驗證結果及來源 SHA-256 記錄於 output/hero-logo-lossless-verification.json。這是既有品牌圖的格式轉換，沒有生成或重畫圖案。

### 逐段載入的桌面導覽

1100px 以上的精確指標裝置使用三欄 Grid 固定導覽群組位置，避免右側控制區尚未解析時，中間選單先靠右、之後再移回中間。手機與觸控布局沿用原設定。

### 載入完成事件與使用者操作

新增互動驗收發現：初次 pageshow 晚到時，會把已經捲動或操作的進度歸零。現在掛載仍負責初始定位，pageshow 只在 persisted=true 的瀏覽器快取恢復時重設。使用者操作進度條會取消父子元件的短暫起始定位限制；非同步場景掛載後，也會同步當前捲動位置。

此項使用真實 DOM、鍵盤及可存取進度文字驗證，不依賴僅開發模式存在的 window.__hero。

## 量測方法與範圍

以同一個本地正式編譯服務，分別量測 390px 觸控、1024px 觸控、1440px 桌面。條件為 100ms 延遲、1.6Mbps，觸控 CPU 4 倍降速。資料使用唯讀公開快照，Service Worker 阻擋，避免快取掩蓋首次資源依賴。

檢查實際收到的 JS 回應，辨識 Three.js；同時記錄 LCP、CLS、Canvas、錯誤及資源回應編碼。此環境的 JS 回應為 identity；數字不能外推至已啟用壓縮或其他主機的使用者。LCP 也不代表 WebGL 動畫或全部 3D 模型已完成載入。

最終版本單獨重測結果（避免其他驗收同時執行的 CPU 影響）：

| 模式 | 修正前 LCP | 修正後 LCP | 修正前 Three.js | 修正後 Three.js |
|---|---:|---:|---|---|
| 390px 觸控 | 3,732ms | 3,244ms | 有 | 無 |
| 1024px 觸控 | 3,220ms | 3,156ms | 有 | 無 |
| 1440px 桌面 | 11,832ms | 6,480ms | 有 | 有 |

三種模式均無瀏覽器錯誤、水平溢出或 CLS。這是單次合成量測，不能用來保證固定加速比例。原始資料為 output/hero-loading/hero-before.json 與 hero-final-isolated.json。先前同時執行其他驗收的最終版本結果保留於 hero-final-loading.json，390px LCP 曾為 4,424ms，因此不宣稱手機 LCP 每次都更快；可確認的是移除了觸控模式不需要的 Three.js 下載。桌面本次 LCP 為 SCROLL 文字，觸控模式為靜態標題，不代表完整 3D 模型載入時間。

## 驗收

- 442 項單元測試、型別檢查及完整編譯通過。
- 21 項專項驗收通過，包括手機／平板未載入 Three.js，以及左右控制區缺席時桌面導覽位置差異小於 1px。
- 正式編譯版本以鍵盤 End、Home、PageUp 操作進度，驗證延遲普通 pageshow 不會覆蓋已操作進度，persisted=true 恢復時可重新起始，且恢復期間手動操作仍有效。離頁後 Canvas 歸零。
- 12 輪切頁診斷未出現節點或監聽器持續累加。後六輪節點介於 502～611，監聽器介於 160～172，回收後堆積記憶體約 13.5～14.4 MB；這代表本輪觀察範圍內保持有界，不代表所有裝置皆無任何記憶體成長。紀錄：output/runtime-diagnosis/results.json。
- 醫院頁兩種尺寸效能檢查通過，版面移動來源已沒有桌面導覽列；頁面仍有介紹與頁尾移動，CLS 約 0.0205／0.0120，不宣稱整頁 CLS 為零。
- 專項報告：output/hero-final-acceptance-experience-results.json；進度操作截圖：output/hero-loading/hero-journey-keyboard.png。

## 重現

單元測試使用 npm test，型別檢查使用 npm run typecheck。編譯使用 node scripts/run-nuxt.mjs build。

本地首頁資源量測使用 npm run verify:experience -- --hero，完整專項驗收設定為 playwright.optimization.config.ts。切頁診斷使用 npm run verify:experience -- --diagnose。Logo 轉換與可見像素驗證使用 node scripts/optimize-hero-logo.mjs。

本輪僅修改本地程式並提供預覽，沒有部署。

## Windows 開發模式路徑修正

後續本地開發發現 Nitro 將 utils/public-page-read.mjs 外部化為多層相對路徑，從 .nuxt/dev/index.mjs 解讀時錯指 D:/utils，導致 Cannot find module。nuxt.config.ts 的 nitro.externals.inline 現在精確比對這個本地模組與它的 request-deadline.js 依賴，讓它直接打包進開發及正式伺服器，而不是依賴生成檔位置。沒有修改自動產生的 .nuxt 檔案。

相關讀取邏輯 5 項測試與型別檢查通過；本機開發服務以相同專案重新啟動。

最終開發模式驗證：/api/server-time 回傳 200、公開資料 API 的未知種類回傳預期 404、/shop/all?group=black-night 回傳 200；原本 Chrome 錯誤分頁重新載入後已正常顯示選購頁。生成伺服器內已包含讀取與逾時工具，不再引用錯誤外部路徑。
