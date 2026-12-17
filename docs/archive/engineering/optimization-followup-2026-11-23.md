> 歷史紀錄，已有落差。請查閱[現行文件](../../README.md)與[封存說明](../README.md)。

# 剩餘優化項目處理紀錄（2026-11-23）

後續的執行期間、公開資料讀取及桌面位移修正，請見 runtime-optimization-2026-11-24.md。

本輪承接「全改」：處理套件安全、圖片備援、隔離資料庫驗收、登入／PWA 回歸、慢速網路與短期記憶體量測。僅在本機進行，沒有推送或部署。

## 已實作

- Nuxt 3.21.11 → 4.6.4；保留根目錄結構與原有深層資料反應行為。
- Vue Router 5.5.1、Pinia 3.0.4、@pinia/nuxt 0.11.3、@vite-pwa/nuxt 2.0.4 相容升級。保留既有 TypeScript 索引檢查設定，沒有將遷移擴展為全專案型別重構。
- PWA 使用新版 generateSW 設定，線上導航使用網路，網路失敗才取離線頁；所有 Supabase REST 讀取採 NetworkOnly。舊 API 回應快取由 PWA 啟用／更新時清理，收藏與登入資料不在清理範圍。
- SEO 標籤補齊改用 Unhead plugin，並將其與 Hookable 一併打包，避免不同相依版本在伺服器輸出被扁平化而無法啟動。
- npm audit 全部相依套件掃描已降至 0（含開發相依套件）。特定轉接套件覆寫版本記錄在 package.json；已通過完整編譯與下列瀏覽器回歸。
- npm 的 Nuxt、測試及本機驗收指令可選用專案內 Node 24.15.0。最低版本為 Node 22.22.3（22.x）、24.15.0（24.x）或 26+。沒有更改系統 Node 安裝。
- 共用圖片依序嘗試縮圖候選、原尺寸代理及公開原圖；共用圖片與個體主圖每次等待上限 8 秒。首頁熱門、個體推薦及燈箱也可在代理故障時改用原圖。
- 原圖保留網址編碼及簽章參數，拒絕憑證、不安全通訊協定及本機／私有網路來源；切換來源後忽略舊圖片錯誤。

## 效能量測後追加修正

慢速網路初測發現手機首頁等待客戶端才出現主要內容，且會載入不需要的桌面 3D 相依程式。首頁改為 SSR 直接提供原有靜態導覽；Canvas、粒子、Bloom 與 3D Logo 僅在桌面需要時延遲載入。商城初始骨架改為 SSR 可見、照片正方形且資訊高度匹配。後續量測追出商城分類選單在手機先展開再收合，已加入 SSR 寬度預設，保留桌面展開行為。Nitro 靜態資源加入 gzip／Brotli 預壓縮。

記憶體比較先暖機一次，避免把首次載入的模組與 Shader 快取誤認成洩漏；量測六輪 SPA 切換及離頁後 Canvas 回收。

## 隔離資料庫驗證

執行既有並發競標案例 18 項通過。調整的僅是暫存測試資料庫連線容量，正式資料庫設定未改動。

新增 verify-public-data-permissions.mjs，直接在獨立 PostgreSQL 執行公開投影與分類管理的專案遷移，6 項通過：公開欄位／狀態白名單、原表阻擋、Google 管理身分、RLS、並發版本衝突、不合法資料回滾。

資料庫內只有虛構的帳號與測試資料，沒有連線正式交易庫。結果記錄遷移及匯出函式定義的 SHA-256；不代表正式資料庫已套用同一遷移，也不代替 Supabase Auth 或 LINE 網路實測。

## 驗證指令

- npm test
- npm run typecheck
- npm run build
- npm run audit:content
- npm run verify:database
- npm run verify:experience -- --config playwright.optimization.config.ts
- npm run verify:experience -- --config playwright.release.config.ts
- npm run verify:experience -- --config playwright.ui.config.ts
- npm run verify:experience -- --config playwright.security.config.ts
- npm run verify:experience -- --performance

本機驗收可使用唯讀公開資料快照，未指定的展場設定與競標列表為隔離預設；各測試自己的故障／交易回應優先。不把隔離案例視為正式交易或實機驗收。

## 仍需實際提供或本人操作

- iPhone／Android 真機、LINE 跨 App 及安裝版 PWA 登入與更新。
- 院所是否收診、值班醫師與時段的實際聯絡核實。
- 工作室實際體重、進食、親本紀錄，以及客戶授權案例。
- 照護與基因內容的專業複核。

慢速網路及記憶體報告為本機 Chrome 合成量測，不能用來宣稱真實使用者 CWV、手機耗電或長期穩定性。

第一輪追加修改後的 12 組慢網路量測已完成。手機首頁 LCP 單次由 11,332ms 至 3,736ms，但互動就緒仍約 11.6 秒；其他資料頁面 TTFB 約 4.9–10.6 秒，且桌面仍有較大版面位移，尚未達到全面效能收斂。唯讀快照隔離的是瀏覽器 API，SSR 資料讀取仍可能受外部服務延遲影響，這些數字不能當成固定改善比例。

桌面 3D 暖機後六輪 SPA 切換，離頁 Canvas 均已移除、沒有執行錯誤；GC 後 JS heap 仍由 11.46 MB 至 16.68 MB。這是待追蹤的增長，不能稱為無記憶體洩漏。原始資料保存在 output/performance-validation/after-first-delivery-optimization.json；分類選單修正另外做商城針對性量測。

## 最終驗證結果

- 框架升級後：432 項單元測試、型別檢查通過。
- 完整商城／內容／醫院回歸：139 項通過。
- 完整發布回歸：140 項通過，1 項僅桌面適用而在手機略過。
- LINE 回程／安裝模式／登出恢復／PWA 離線與快取：9 項通過，均為隔離模擬。
- 隔離資料庫：18 項競標、6 項公開投影／RLS／分類交易通過。
- 追加手機首屏、骨架與壓縮後：432 項單元測試與型別檢查再次通過；編譯及相關瀏覽器回歸另記於下方。
- 追加修改後編譯成功；專項驗收 15 項全部通過，包含不啟用 JavaScript 的首屏／商城骨架、實際 gzip 回應、原圖備援及逾時處理。
- 34 個頁面 × 390／768／1440px，共 102 組版面檢查，執行錯誤及版面問題均為 0。
- 地圖連續操作 60 秒、81 次操作，執行錯誤為 0；短期堆積記憶體由 12.83 MB 至 16.47 MB，不能據此宣稱長期無洩漏。

最後分類選單修正的型別檢查與完整編譯通過。Windows 編譯第一次遇到 sharp 輸出目錄的暫時 EPERM，原設定重試成功，沒有更改系統權限。

## 升級依據

- [Nuxt 升級指南](https://nuxt.com/docs/4.x/getting-started/upgrade)
- [Nuxt 安全修補版本](https://github.com/nuxt/nuxt/security/advisories/GHSA-mjrq-cffv-q4qc)
- PWA 的 generateSW、離線 fallback 與新版 Unhead plugin API 依安裝套件型別／原始碼對照，並以實際瀏覽器回歸驗證。

## 最後針對性驗收

- 分類選單修正後，手機 SSR 收合、桌面展開與 gzip 共 2 項驗收通過。
- 商城 390px 的 CLS 單次由 0.43516 降至 0.0001085；1440px 仍為 0.42217，主要位移來源為全站外框及導覽，不能宣稱所有版面位移已消除。
- 商城手機 LCP 約 12.52 秒、TTFB 約 7.04 秒，仍受資料讀取／本機慢網路測試條件影響。桌面 3D 六輪切換後仍有約 4.87 MB 的 JS heap 增長，列為後續深入剖析項目。
- 結果保存於 output/performance-validation/results.json；完整 12 組量測保留在 after-first-delivery-optimization.json。
- git diff --check 通過。
