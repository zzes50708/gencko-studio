# 追加修正與優化（2026-11-30）

本輪完成前次列出的程式修正與自動驗收設定，更新本地預覽；沒有推送或部署。

## 修改結果

| 項目 | 最終處理 |
|---|---|
| Windows 開發模式 | 新增 `npm run verify:dev`：使用獨立編譯目錄與空閒 port 啟動真正的 Nuxt dev，驗證四個路由與本地模組打包，結束後清理自己的程序。CI 加入 Windows／Linux 矩陣。 |
| 舊首頁測試 | 手機／觸控改驗證靜態介紹與實際導覽；桌面公開流程改用 DOM 與鍵盤。材質、尺寸、影片等 inspector 診斷保留於獨立設定。預設 E2E 不重用不明服務，並為 Windows 冷啟動保留八分鐘上限。 |
| 商城資料與 SEO | SSR 失敗保留錯誤狀態，無 JavaScript 顯示無法確認數量；成功空分類有獨立說明。瀏覽器成功讀到空目錄時，JSON-LD 不再復活 SSR 舊商品。 |
| 醫院逾時／取消 | Nuxt handler 的 AbortSignal 傳入 SDK 與 SSR fetch；八秒逾時、重新讀取取消舊工作，最後一個使用者離頁時取消。保留最後成功名錄與重試入口，首次讀取失敗也有可見錯誤說明。 |
| 首頁載入 | 影片延至旅程 35%、胚胎模型延至 50% 請求；直接鍵盤跳轉也會觸發。SCROLL 提示由 SSR 提供，觸控模式隱藏。桌面場景沿用原有造型與素材。 |
| 醫院版面 | 共用首批 CSS 預留地圖與狀態兩列，讓 client-only 掛載空檔也能維持提示位置；另保留載入骨架和錯誤提示高度。 |
| LINE／PWA | 既有隔離回歸加入 CI，提供真機測試矩陣與通過條件。實際 iPhone／Android 跨 App 流程保持待驗收。 |

另外修正快速連按進度鍵遺失目標的問題：同一次鍵盤操作從最後要求值累加，wheel、blur、原生 input 與 bfcache 恢復時重設。GLB 使用場景專屬 LoadingManager，離頁取消下載；已解碼但晚到的模型會釋放幾何、材質與貼圖，不再附加至卸載場景。

## 驗證範圍與結果

| 驗證 | 結果 |
|---|---|
| 單元測試 | 80 個檔案、446 項通過。 |
| 型別與正式編譯 | 通過，包含最終共用 CSS 修正。 |
| 正式版本專項 | 27 項通過；再新增 2 項無 JavaScript 的地圖掛載空檔位置驗證，兩尺寸均通過。 |
| 桌面／觸控公開旅程 | 10 項通過，涵蓋替代入口、返回清理、進度操作與旋轉後靜態導覽。 |
| LINE／PWA 隔離模擬 | 9 項通過。 |
| 醫院互動 | 完整初輪 44 項通過；2 項補上初始定位完成等待後重測通過，保留輸入草稿前後嚴格不變的斷言。 |
| 開發場景診斷 | 胚胎尺寸與卡片影片／展覽內容重測 4 項通過；影片可見性與鍵盤展覽在開發輪也通過。 |
| Windows dev 啟動 | 實際啟動通過，API 200、未知公開投影 404、商城 200、醫院 200；公開讀取與逾時工具包含在生成伺服器中。 |
| 內容規則比對 | 提供的 12 篇文章、32 個基因紀錄沒有待複核差異。 |
| 切頁生命週期 | 12 輪通過；後六輪 DOM 611、監聽器 164，離頁 Canvas 0，heap 約 14.18 → 14.49 MB，沒有持續累加的節點／監聽器；診斷錯誤與 memoryFindings 為空。 |

首次 Windows 冷啟動與其他工作同時執行時超過五分鐘，驗收上限改成八分鐘；這是程序啟動上限，頁面與互動斷言仍維持各自要求。開發胚胎首次等待 inspector 逾時，在既有暖機服務重測約 26.6 秒通過，沒有據此保證任何硬體皆不會逾時。Linux CI 尚未推送執行。

## 最終合成量測

條件為本地 Chrome、100ms 延遲、1.6Mbps，觸控 CPU 四倍降速，瀏覽器使用唯讀公開快照並阻擋 Service Worker。JS 回應為 identity；數字不能外推到其他主機、壓縮方式或真實裝置。

| 首頁尺寸／操作方式 | 本輪基準 LCP | 最終 LCP | CLS | 主場景首個 WebGL draw |
|---|---:|---:|---:|---:|
| 390px 觸控 | 4,812ms | 3,636ms | 0 | 無 Canvas |
| 1024px 觸控 | 3,144ms | 3,364ms | 0 | 無 Canvas |
| 1440px 桌面 | 6,488ms | 3,048ms | 0 | 約 15,203ms |

以上為單次觀察，不保證固定加速比例；平板沒有呈現更快的 LCP。桌面 LCP 是 SCROLL 文字，不能當成完整 3D 模型就緒。首個 WebGL draw 也只表示開始繪製，後段模型與影片按需載入。

胚胎原檔 34,125,824 bytes、預覽影片 3,379,419 bytes，最終開場取樣均沒有請求這兩項。延後請求保留原始素材，不代表所有訪客原本都完整下載這些 bytes。

醫院第一次補測曾發現手機 CLS 0.0466，追出提示文字在 client-only 空檔跳回頂部；調整首批共用 CSS 與兩列空間後，同條件手機 CLS 為 0，桌面約 0.0000315，兩尺寸無水平溢出與執行錯誤。醫院 LCP 約 6,700／3,008ms，仍包含上游等待，沒有標示所有頁面皆已效能達標。

較短六輪切頁檢查離頁 Canvas 均清除且沒有執行錯誤，但 GC 後 heap 約 10.84 → 14.03 MB；較長的 12 輪診斷後六輪約 14.18 → 14.49 MB（約增加 0.31 MB），DOM 與監聽器固定、離頁 Canvas 0，沒有超出診斷門檻。這是短期合成觀察，不代表所有裝置長時間使用完全沒有記憶體成長。

## 重現與紀錄

- `npm test`
- `npm run typecheck`
- `npm run verify:dev`
- `npm run verify:experience -- --config playwright.optimization.config.ts`
- `npm run verify:experience -- --config playwright.hero-current.config.ts`
- `npm run verify:experience -- --config playwright.security.config.ts`
- `npm run verify:experience -- --config playwright.ui.config.ts hospital-sidebar`
- `npm run verify:experience -- --hero`
- `npm run verify:experience -- --diagnose`
- `npm run test:e2e:hero-debug`

正式專項：output/nov30-owned-acceptance-experience-results.json；掛載空檔：output/nov30-map-gap-experience-results.json；公開旅程：output/nov30-hero-current-final-experience-results.json。

效能原始資料：output/hero-loading/nov30-before.json、nov30-delivery-loading.json，以及 output/nov30-hospital-final-performance.json。開發驗收：output/nov30-dev-final.log、nov30-dev-diagnostics-retest.log；Windows 啟動的四個路由檢查已通過，附加場景診斷的初次失敗與重測結果分開保留。12 輪生命週期資料另保存為 output/nov30-runtime-final-results.json。

真機流程與記錄表見 device-acceptance-2026-11-30.md。實際手機、LINE 跨 App、長時間耗電及真實使用者指標都不由上述模擬結果代替。

本地預覽：http://127.0.0.1:3000/shop/all。已確認 200 隻個體、照片與控制項。原本 localhost 的 IPv6 開發程序保留。
