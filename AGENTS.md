# Gencko Studio

## 文件入口與適用範圍

- 先讀[現行文件索引](docs/README.md)。歷史提案、驗收快照及舊工作票不得覆蓋現行規範。遇到規則與實作不一致，保留原決策，列出差異與驗證方式。
- 框架與執行環境以 package.json、鎖檔和 nuxt.config.ts 為準。Nuxt 4 沿用根目錄 pages、components 與 composables。
- 多視窗協作先確認修改範圍。根路由與 3D 預覽共用 StudioLanding，改任一共用依賴都可能影響兩者。只在獲授權時部署，明列檔案，避免將其他工作的變更一起送出。

## 🎨 頂級開源 UI / 3D 特效資源庫與移植準則 (Top-Tier UI & 3D Resources)

為了確保專案視覺達到一線水準，且程式碼優美不混亂，當使用者要求「酷炫、現代、3D」效果時，**絕對禁止 AI 憑空亂捏醜陋的 CSS/JS**。

請優先從以下**完全免費且可適應 Vue 3 / Nuxt 4** 的神級 UI 庫中尋找靈感，並進行完美移植：

### ⚠️ 執行前必讀

若有本機 docs/design-rule.md 請先閱讀（若無則先依下方規範執行，不要因連不上 GitHub 而中斷）

### 1. 核心免費資源庫清單 (Approved Free Libraries)

- **[Vue 原生首選] Inspira UI**：Vue 版本的 Aceternity UI，請作為首選，直接使用其組件邏輯。

- **[頂級視覺] Aceternity UI / Magic UI**：這兩者極度適合現代科技感。雖然原生是 React，但請你展現強大的翻譯能力，將其「無縫移植」為 Vue 3 `<script setup>` 語法。

- **[3D 開發王者] TresJS**：Vue 專屬的 3D 庫（Three.js 的 Vue 封裝）。當使用者要求真正的 3D 場景（粒子、模型、流體）時，必須使用 TresJS 實作，保持 Vue 的宣告式寫法。

- **[免寫 Code 3D] Spline (Free Tier)**：當需要高質感且互動的 3D 物件，且不想寫複雜 WebGL 時，請指導使用者在 Spline 拉好模型，並使用 `@splinetool/vue-spline` 嵌入。

- **[微互動與純 CSS] Uiverse.io / UI Initiative (僅限免費開源 Demo)**：作為輔助，提取高品質的按鈕、純 CSS 3D 翻牌或 Swiper 炫酷特效。

### 2. 完美移植鐵律 (Strict Porting Rules)

當你從 React (Aceternity) 或 Vanilla JS 移植特效到本 Vue 專案時，必須遵守：

1.  **Vue 3 最佳實踐**：只使用 Composition API (`<script setup>`)，依賴 `ref`, `computed`, `watch`。

2.  **避免直接操作 DOM**：使用 Vue 的 `Template Refs` (`const el = ref(null)`) 代替 `document.querySelector`。

3.  **動畫降級與清理**：如果使用 JS 驅動動畫（如 GSAP 或 `requestAnimationFrame`），必須在 `onUnmounted` 中徹底清除，避免 Memory Leak。

---

## 📱 UI/UX 響應式與動畫開發鐵律 (Strict UI/UX & Animation Rules)

在實作任何 UI 元件、特效（特別是上述的 3D 特效與現代 UI）時，請你務必嚴格遵守「優雅降級（Graceful Degradation）」原則。你必須清楚區分「有滑鼠的設備（Desktop）」與「觸控設備（Mobile）」，並套用以下限制：

### `/` 品牌動畫的跨裝置同級規則

- `/` 的手機、觸控裝置與桌面共用同一套 3D 場景、模型精度、粒子上限、材質、光影、後製與 DPR 上限。螢幕尺寸用於調整取景和排版，輸入能力用於選擇操作方式。在此路由以本節及 `docs/design-rule.md` 為準。
- 桌面用游標懸停預覽展卡、點擊開啟。觸控以一次點按觸發同等的 3D 回饋並開啟內容。各裝置都能用捲動沿同一條路線前進及回捲。
- 以指定手機及桌面實機跑完整段動畫，驗收目標為 60 fps。若任一裝置未達標，優化共用場景與特效後一起重測。相容性條件與極簡備援遵循 `docs/design-rule.md`。

### 📱 手機端與觸控設備的 3D 品質 (Mobile 3D Quality)

在其他路由，當設備寬度低於 `md` (768px)，或是沒有精確游標 (`pointer: coarse` / no hover) 時：

1. **保留必要的 3D**：允許載入 Hero 3D 與必要的 WebGL 場景。手機與觸控裝置應限制 DPR、減少粒子數，並視場景使用低階模型、簡化材質或停用高負載特效。保留必要的觸控與捲動操作。

2. **關閉裝飾性游標互動**：手機端不註冊 `@mousemove`、`@mouseenter`、`@mouseleave` 等滑鼠追蹤監聽器，也不啟用游標視差、裝飾性 Tilt 或 Hover 發光。重要資訊預設可見，或可透過點擊展開。

3. **靜態備援條件**：僅在裝置無法使用所需的 WebGL，或啟用 `prefers-reduced-motion: reduce` 時，切換到可操作的靜態備援。裝置寬度與游標能力用於選擇渲染品質。

### ✨ 電腦端「允許」的特效 (Desktop Capabilities)

當設備寬度大於等於 `md` (768px)，且具備精確游標 (`pointer: fine` & `hover: hover`) 時：

1. 允許實作各種複雜的游標互動（如：卡片發光邊框、磁吸按鈕、真正的 3D 滑鼠連動翻轉）。

2. 允許加載 TresJS / Spline 等 WebGL 畫布與高複雜度的進場動畫。

### 🛠️ 技術實作規範 (Tech Implementation Guidelines)

為了達成上述限制，你在寫 Vue 3 / Nuxt 4 程式碼時，必須遵守以下寫法：

1. **CSS 判定**：請善用 CSS Media Queries (`@media (hover: hover)`) 或 Tailwind 的 `md:` 來控制特效區塊的顯示與隱藏。

2. **JS/邏輯判定**：使用 `@vueuse/core` 的 `useMediaQuery` 判定裝置寬度與游標能力。`/` 依同級規則調整取景、排版與輸入方式，其他路由可依各場景需求調整品質。掛載 3D 場景前，另外確認所需的 WebGL 可用且未啟用 `prefers-reduced-motion: reduce`。

3. **非必要特效的替代方案**：手機端的裝飾性動畫可採用輕量的滾動進入或 CSS 過渡，並遵守系統的減少動態效果設定。

## UI 與動態一致性規範

- 開發或修改任何官網頁面、UI 元件、互動或動態效果時，一律使用 `$website-ui`。優先讀取 `.agents/skills/website-ui/SKILL.md`，該路徑尚未就緒時，直接讀取 [專案的 website-ui 技能](codex-skills/website-ui/SKILL.md) 並依其規範執行。
- 優先複用 `components/` 中現有的共用 UI 元件（如按鈕與卡片）和 `assets/css/style.css` 的共用動態 tokens。禁止在頁面複製貼上零散樣式或自行定義獨立的按鈕樣式、動畫時間及曲線。
- 修改全站設計標準、介面規範或動態手感並拍板後，在同一變更同步更新根目錄的 `DESIGN.md`，記錄規則與原因。若文件尚未建立，先提議建立，並依現行的 `docs/design-rule.md` 開展工作。

## Agent skills

### Issue tracker

使用 `.scratch/` 下的本機 Markdown 追蹤規格與議題，詳見 [議題追蹤規則](docs/agents/issue-tracker.md)。

### Triage labels

議題的 `Status:` 使用 `needs-triage`、`needs-info`、`ready-for-agent`、`ready-for-human` 或 `wontfix`，詳見 [分流標籤](docs/agents/triage-labels.md)。

### Domain docs

採單一領域文件結構（single-context）。若已建立，讀取根目錄 `GLOSSARY.md` 與 `docs/adr/` 中相關決策，缺少時可直接繼續，詳見 [領域文件規則](docs/agents/domain.md)。
