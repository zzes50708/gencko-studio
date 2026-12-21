# 路由分工與實作差異

2026-12-17 核對 · 本機原始碼 · [返回索引](../README.md)

| 使用者目的 | 現行入口 | 實作 |
| --- | --- | --- |
| 品牌動畫 | / | [根頁](../../pages/index.vue) 使用 StudioLanding |
| 開發預覽 | /hero-lab-preview | [預覽頁](../../pages/hero-lab-preview.vue) 使用同一元件並傳入 standalone。非開發模式由 [Nuxt 設定](../../nuxt.config.ts) 移除路由 |
| 舊場景入口 | /hero-lab | [HeroLabPage](../../pages/hero-lab.vue) 僅供開發。正式版與 /hero-lab-preview 一樣回傳 404、noindex |
| 工作室資訊、熱門精選 | /home | [資訊首頁](../../pages/home.vue) 採可暫停的自動輪播 |
| 分類、個體列表、管理 | /shop、/shop/all、/shop/curate | [選購與會員](../business/shop.md) |
| 競標、場次、管理 | /auction、/auction/:id、/auction-management | [競標與登入](../business/auction.md) |
| 新手、飼養、購買、問答 | /start-here、/care、/buying-guide、/faq | 品牌及選購資訊由現有頁面承接 |
| 文章、基因 | /articles、/genes 及各自的 /:id | [內容與工具](../business/services.md) |
| 評估、工具與設備 | /qs、/health、/hospital、/calculator、/breeders、/merch | 分別承接準備度、健康、醫院、配對、種群與配置 |
| 會員、登入與證書 | /profile、/line-login-return、/certificates、/identity/:id | 登入返回與個體紀錄分開處理 |
| 個體、比較、錯誤復原 | /product/:id、/compare、錯誤頁 | 由 [error.vue](../../error.vue) 處理一般路由錯誤 |

## 舊入口

- /guide 以 301 轉到 /start-here#guide-species，錨點由 [site-constants.ts](../../utils/site-constants.ts) 維護。
- /why-gencko 以 301 轉往 /buying-guide。現行 pages 下沒有 /about、/stories 獨立頁面。
- [/calc](../../pages/calc.vue) 保留查詢參數和錨點轉往 /calculator。[/merch/:id](../../pages/merch/[id].vue) 轉往 /merch。兩者均為 301。
- /prototypes/home-exhibit 是原型。公開入口以 [導覽清單](../../utils/site-navigation.ts) 為準。

## 3D 交接與待驗收項目

[StudioLanding](../../components/hero-preview/StudioLanding.vue) 同時被根頁和開發預覽引用。預覽路由在正式建置移除，無法隔離共用元件的修改。另一視窗負責這些場景時，請勿修改它們。

[現行規範](../design-rule.md) 要求根頁各裝置共用模型精度、粒子上限、材質、光影、後製與 DPR 上限。[PreviewPage](../../components/hero-preview/PreviewPage.vue) 會依裝置傳入 compact，[PreviewCanvas](../../components/hero-preview/PreviewCanvas.vue) 各裝置共用 1.6 上限及相同的開場模型，畫面取景與操作可依裝置調整。正式站仍須在發布後核對資產與實機幀率。

[根頁備援](../../components/hero-preview/PreviewPage.vue) 在首幀前顯示一行狀態與 /home 出口。請核對 WebGL 2 不可用、減少動態、載入失敗或逾時、context 遺失與停用 JavaScript。開發預覽保留獨立的章節操作。完整來回 60 fps 是實機驗收目標，瀏覽器模擬測試無法代替實機量測。
