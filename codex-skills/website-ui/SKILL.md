---
name: website-ui
description: 統一 Gencko Studio 多頁面 Nuxt 官網的 UI、互動與動態規範。處理任何官網頁面的建立、修改、原型或審查時使用，包括按鈕、卡片、導覽、彈窗、表單、元件外觀、Hero、進場動畫、手勢、手機觸控、版面位移和動畫效能。
---

# Gencko Studio 官網 UI 與動態

## 改動前先檢查

1. 讀取根目錄的 `AGENTS.md`、`DESIGN.md` 和現行設計準則 `docs/design-rule.md`。若 `DESIGN.md` 尚未建立，主動提議建立，先依現行準則繼續。遵守 `/` 品牌 3D 的跨裝置同級規則與既有備援條件。
2. 實作或修改按鈕、卡片、導覽列、彈窗或進場效果前，先查看 `components/` 與相關功能子目錄、`composables/` 和 `assets/css/style.css`。按鈕可先查 `GradientButton.vue`、`TheBackButton.vue` 與共用互動樣式，卡片可查 `CatalogSpecimenCard.vue`、`SkeletonCard.vue`，導覽和彈窗可查 `TheNavbar.vue`、`TheBottomNav.vue`、`useNativeModal.ts` 和 `useHistoryModal.ts`。依元件現有用途與語意選用。
3. 全站共用同一套基礎元件與動態 tokens。優先複用，需求有差異時擴充共用元件的變體或共用互動邏輯。禁止在頁面手寫獨立的 `<button>` 樣式、複製零散樣式，或散落動畫時間、延遲、stagger 間隔及 easing。先查 `assets/css/style.css` 的 `--motion-duration-*` 與 `--motion-ease-out`，新增全站級時序或曲線時集中管理，JS 驅動的 UI 動態也應引用共用定義。
4. 依下表選擇技能，實際讀取並遵守所有符合此次任務的 Emil `SKILL.md`。動手改 UI 前，簡短說明採用的技能與計畫複用的共用元件。若沒有合適元件，說明將新增或擴充的共用基礎。

## Emil 技能調度

優先使用技能清單中的 `emil:<名稱>`。需要從檔案讀取時，檢查專案 `.agents/skills/`、使用者 `~/.agents/skills/`、`~/.codex/skills/` 和 Emil 外掛快取 `~/.codex/plugins/cache/emilkowalski/emil/<版本>/skills/<名稱>/SKILL.md`。本機已確認的外掛版本為 `1.0.0`，以目前啟用版本為準。確認來源確實是 Emil，避免讀到同名技能。技能無法取得時說明缺項，依專案規範繼續。

| 情境 | 讀取的 Emil 技能 |
| --- | --- |
| 建立或打磨共用元件，例如按鈕 hover、按壓回饋、popover、tooltip | `emil-design-eng`、`animate` |
| 互動做法未定，需要多版本比較 | `prototype` |
| 選擇輪播、Toast、Drawer 等 UI 元件庫 | `pick-ui-library`，涉及 Sonner Toast 時另讀 `ask-sonner` |
| 頁面區塊進場、多元素依序出現（stagger）、Hero 進場編排 | `choreograph` |
| 拖曳、滑動、抽屜手勢及可中斷互動 | `gestures`、`interrupt-ui` |
| 盤點適合加動畫與應維持靜態的位置 | `find-animation-opportunities` |
| 全站盤點舊頁面的按鈕與動畫並規劃共用化 | `improve-animations` |
| 動畫過多、花俏或拖慢體驗，需要做減法 | `remove-animations` |
| 調整手機觸控、100vh、黏滯 hover 或捲動 | `mobile-native` |
| 修復載入位移（CLS）或動畫掉幀、卡頓 | `fix-layout-shift`、`animation-performance` |
| 用極端長文字、空資料或異常資料測試版面 | `break-ui` |
| 完成版面審查或上線把關 | `review-animations` |
| 拍板新的全站設計、互動或動態手感規範 | `learn-taste`，同一變更更新 `DESIGN.md`，記下已確認的規則與原因 |
| 不確定該選哪個技能 | 先讀 `ask-emil`，再讀選出的技能 |

本專案是網頁官網，禁止調用 `animate-expo` 和 `write-swift`。
