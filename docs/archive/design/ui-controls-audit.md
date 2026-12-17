# GENCKO 互動元件盤點｜六批實作全數完工

2026-12-16 更新。前四批已驗收，第五、六批已整合。以下數量與行號保留原始盤點基準，實機驗收與正式部署另計。

依 DESIGN.md、docs/design-rule.md 與 docs/ui-upgrade-inventory.md，檢查 app.vue、error.vue、pages 與 components 內 109 個 Vue 檔。下表涵蓋 41 個相關 Vue 檔。模板節點各計一次，含預覽與備援分支，迴圈不按資料筆數倍增。這是實作前的原始碼盤點，尚未量測裝置效能。

## 完工範圍與驗收重點

### 1. 已完成 · 聚焦與錯誤

25 檔共 57 個欄位，含 36 個文字、搜尋、數字或日期輸入，15 個 select 與 6 個 textarea。另有 1 個檔案選擇器。先做證書搜尋、商城價格與競標上架。

- 在 assets/css/style.css 擴充共用樣式。外框用品牌橘，外側 3px 淡橘光暈，日夜主題分別校準對比。邊色與光暈採共用 160ms。複合搜尋框用 focus-within，只畫一圈，保留鍵盤描邊。
- 送出失敗只讓第一個無效欄位在 240ms 內橫移 3px、反向 2px、回正。錯誤文字、aria-invalid 與 aria-describedby 保持可讀。輸入途中、唯讀備援、網路錯誤不晃動。商城價格若只做即時篩選，顯示就地錯誤即可。

### 2. 已完成 · 勾選、問卷與選擇器

14 個 checkbox、2 個 switch、8 個 range，無原生 radio。沿用準備清單的原生 input 與 SVG 勾號，勾號由 0.88 回到 1，沿用 --ui-settle 和 --ui-spring。選項外框與淡橘底用 160ms，不改尺寸、點按區或 0.96 按壓。停用與強制色彩模式保留可辨識狀態。

- /qs 選取後立即換題，按下即亮框，回看時顯示已選答案。不要為播放打勾延後換題。/health 保留嚴重程度色點，橘框只代表選取。
- /calculator 現有物種選單、親代選擇、基因與 Het 等按鈕，沒有數值滑桿。補觸發器焦點、開啟方向與選取狀態，保留鍵盤和既有計算邏輯。
- 8 個 range 均屬品牌動畫、預覽或設備光源。本輪保留場景。若另案調整滑桿，只改原生軌道填色與高光滑塊，拖動即時同步，不做延遲插值。既有 ThemeSwitch 只驗證。

### 3. 已完成 · 折疊與展開

11 個原生 details，另有 14 個 aria-expanded 觸發器，後者包含選單、抽屜及場景控制。

- 沿用 assets/css/style.css 的 .ui-disclosure。格線由 0fr 到 1fr，展開 240ms、收合 160ms。FAQ 的正負號改為單一箭頭同步旋轉，沿用 inert。醫院清單同步箭頭與內容。計算機說明與 LINE QR 區補齊收合過渡。
- 原生 details 保留 summary 與鍵盤操作，漸進增強高度過渡。商城基因搜尋大量自動展開時立即呈現。照護與基因正文保持直接可讀，避免為了動畫增加操作。

### 4. 已完成 · 彈窗、抽屜與燈箱

10 個原生 dialog 和 1 個 role=dialog。一般介面共 7 個，包括安裝提示、底部導覽、燈箱、商城兩個面板、商品與競標分享圖。另 4 個位於品牌展覽、預覽、設備模擬和櫃體選單，維持原互動。

- 共用遮罩與面板樣式，僅在確認無 3D 的背景啟用單層固定模糊，以 opacity 改變景深，不逐幀改模糊半徑。全域元件依當前畫面判定，地圖、WebGL、未知背景與不支援環境採半透明實色。
- 一般面板以觸發點為原點由 0.97 回到 1，無觸發點時置中。底部抽屜由下方進場。手勢位移與內層縮放分開。檢查 composables/useNativeModal.ts、composables/useHistoryModal.ts、composables/useVerticalSpring.ts，沿用既有拖曳速度、返回與焦點邏輯。只有缺少觸發點資料時才擴充。
- 原生提示替換見第六批。系統安裝提示保留原生。

### 5. 已完成 · 數字與狀態

- 3 個進度條維持 scaleX，240ms 從目前進度接續。問卷總分與計算機機率使用等寬數字，直接顯示精確值，只淡入變動處。正向結果依完整名稱與說明識別，反向依候選基因與子代名稱識別，避免排序後呈現錯誤對應。風險警示、致死標記與 pages/auction/index.vue 的倒數不延遲。
- 10 個 Vue 檔共 12 處寫入已接 useCopyFeedback 與 TheToast。涵蓋綁定、領標、櫃體分享與清單、競標管理與分享、比較、健康報告、登入接續碼、設備需求、商品分享與詢價。勾號進場 240ms、退出 160ms。保留原頁指引，失敗不搶焦點，過期或舊請求不覆寫狀態。

### 6. 已完成 · 品牌確認與全站收尾

- TheBrandDialog 沿用第四批浮層。出價、直購、管理端棄標等待 Promise。取消、Esc、遮罩與離頁中止，重入拒絕，連點只結算一次。原清單未發現原生刪除確認。登入、登出、安裝備援與圖片生成提示一併處理。
- 已檢查全站 Vue 及共用樣式。數字只淡入變動處，進度不重建容器，畫布及地圖上停用導覽模糊。減少動態時本批回饋立即呈現。完整規則見 [DESIGN.md](../../../DESIGN.md)。

## 2026-12-16 收尾驗證

- Nuxt 正式建置、TypeScript、109 個 Vue 單檔元件編譯與 81 個測試檔的 474 項單元測試均通過。
- Chromium 桌面與手機模擬分組回歸。出價及後台棄標驗證取消、Esc、遮罩零寫入與確認連點只送一次。競標故障套件含 20 個情境。另測登入回復、延遲複製、焦點保護、320／390／1440px 清單、問卷、健康評估與計算機 44px 操作區。
- 靜態掃描 246 個前端與共用來源檔。12 處剪貼簿寫入皆已整合，未找到原生 alert／confirm、明寫 transition: all 或背景模糊半徑過渡。模擬測試涵蓋畫布背景與減少動態。實機 Safari、輔助朗讀和 3D 幀率留待部署前抽測。

## 上輪保留項與已處理項

| 原始位置 | 本輪建議 |
|---|---|
| pages/qs.vue 555、574、615、701 | 574 已有輕按，補選中狀態。555 只做換題內容交接。615、701 風險資訊不浮起。 |
| pages/health.vue 856、873、972、1022、1087 | 873 已有輕按，補橘框與勾號。856 只強調漏答。972、1087 更新結果摘要。1022 疾病說明保持靜態。 |
| pages/calculator.vue 949、1177、1232 | 親代區標明目前編輯對象，反向配對只標記已套用項。結果區只更新變動數字。 |
| pages/shop/curate.vue 584、610 | 封面與分類成員分開表示選取，卡片內操作保持獨立。 |
| pages/hospital.vue 561、573、611 | 外框固定，箭頭與內容同步，避免地圖與列表一起位移。 |

## 逐檔清單（原始位置與處理範圍）

行號對應本次快照。共用樣式能覆蓋的欄位只需驗證，無需逐頁複製 CSS。每批最多 10 個 Vue 檔，批後做 Vue 編譯與 TypeScript 檢查。最後跑單元測試、完整建置，再驗證日夜模式、鍵盤、觸控、快速切換及減少動態。減少動態時不位移、晃動或縮放，保留顏色與最終狀態。

| 檔案 | 節點與行號 | 建議範圍 |
|---|---|---|
| app.vue | dialog 298 | 已完成 |
| components/AuctionAdminWorkflow.vue | input 239 · details 311 | 已完成 |
| components/AuctionLineContact.vue | textarea 233 · 複製 23 | 保留手動複製與後續指引 |
| components/AuctionListingForm.vue | input 207、261、271、288、292、313 · select 281、305、317 · textarea 331 | 已完成 |
| components/AuctionWinnerClaim.vue | textarea 237 · 複製 100 | 保留手動複製與後續指引 |
| components/HeroDnaGecko.vue | dialog 523 | 只驗證 |
| components/HeroScrollProgress.vue | range 319 | 只驗證 |
| components/LineLoginResume.vue | input 78 | 已完成 |
| components/OfficialLineHandoff.vue | aria-expanded 67 | 已完成 |
| components/ShopFilters.vue | checkbox 68、80、88、131、139、148、161、187 · input 102、114、172 · details 174、196 | 已完成 |
| components/TheBottomNav.vue | aria-expanded 176 · dialog 195 | 已完成 |
| components/TheLightbox.vue | dialog 156 | 已完成 |
| components/ThemeSwitch.vue | switch 7 | 只驗證 |
| components/TheNavbar.vue | aria-expanded 137 | 只驗證 |
| components/TheToast.vue | 狀態 8 | 已完成 |
| components/cabinet/CabinetSelect.vue | select 85 · aria-expanded 95 · dialog 109 | 只驗證 |
| components/cabinet/CabinetWorkspace.vue | aria-expanded 1089、1503 · input 1270、1301、1366、1601 · checkbox 1397 · switch 1434 · range 1527、1549 · 複製 1023、1036 | 只驗證 |
| components/care/HabitatExplorer.vue | checkbox 116 | 只驗證 |
| components/content/PreparationChecklist.vue | progressbar 22 · checkbox 38 | 已完成 |
| components/content/TemperatureExplorer.vue | 溫度選項 27 | 已完成 |
| components/hero-preview/PreviewPage.vue | details 375、394 · range 379、384、389、400、460 · dialog 480 | 只驗證 |
| components/hospital/HospitalMap.client.vue | input 563 · select 574、622 | 只驗證 |
| components/hospital/HospitalUnifiedMap.client.vue | input 1103 · details 1193 | 只改獨立表單及清單 |
| pages/auction-management.vue | input 341 · select 345 · details 353、476 · 複製 285 | 已完成 |
| pages/breeders.vue | input 242 | 優先套共用聚焦樣式 |
| pages/calculator.vue | aria-expanded 775、807、843、852 · 狀態 1242 | 已完成 |
| pages/certificates.vue | input 41 | 已完成 |
| pages/compare.vue | input 396 · 複製 200 | 保留手動複製與後續指引 |
| pages/faq.vue | input 202 · aria-expanded 263 | 已完成 |
| pages/health.vue | progressbar 829 · textarea 1080 · 複製 638 · 狀態 877 | 已完成 |
| pages/hospital.vue | details 431 · select 454、489 · checkbox 505 · aria-expanded 573 | 只改獨立表單及清單 |
| pages/line-login-return.vue | input 144 · 複製 102 | 保留手動複製與後續指引 |
| pages/profile.vue | file 385 | 只驗證 |
| pages/qs.vue | progressbar 527 · 狀態 578、661、691 | 已完成 |
| pages/articles/index.vue | input 333 · select 353 | 優先套共用聚焦樣式 |
| pages/auction/[id].vue | input 1138、1212、1226 · dialog 1373 · 原生提示 680、689、696、700、705、709、714、718、750、771、794、917 · 複製 827 | 已完成 |
| pages/genes/index.vue | input 252 | 優先套共用聚焦樣式 |
| pages/merch/index.vue | dialog 235 · input 374、378、386、394 · textarea 402、412 · 複製 144 | 只改獨立表單及清單 |
| pages/product/[id].vue | input 863 · details 933 · dialog 1034 · 複製 505、559 · 原生提示 650 | 已完成 |
| pages/shop/all.vue | details 573 · select 616、661 · aria-expanded 628、640 · dialog 775、864 | 已完成 |
| pages/shop/curate.vue | input 392、464、508 · select 403、468、533 · checkbox 475、610 | 已完成 |
