# GENCKO 專案文件

2026-12-17 依本機工作區核對。從這裡選擇要查的規則。正式站、雲端資料庫及實機驗收結果需另行確認。

## 先看哪一份

| 要做的事 | 主要依據 | 適用範圍 |
| --- | --- | --- |
| 接手專案 | [AGENTS.md](../AGENTS.md) · [開發設定](../package.json) · [Nuxt 設定](../nuxt.config.ts) | Node 24，版本範圍依 engines。Nuxt 4、Vue 3，沿用根目錄結構 |
| 找頁面 | [路由與共用範圍](architecture/routes.md) | 根頁、服務首頁、開發預覽、舊網址與備援差異 |
| 改版面 | [全站準則](design-rule.md) · [標題與間距](page-heading-standard.md) | 導覽、內容、響應式、無障礙與錯誤復原 |
| 改元件與動態 | [DESIGN.md](../DESIGN.md) · [官網工作流程](../codex-skills/website-ui/SKILL.md) | 先查共用元件及 [動態變數](../assets/css/style.css)，全站決策同步更新 DESIGN.md |
| 查資料與操作 | [商城與會員](business/shop.md) · [競標](business/auction.md) · [內容、工具與設備](business/services.md) | 依各流程連回資料來源與驗收情境 |
| 維護資料庫 | [Supabase](../supabase/README.md) · [跨專案待辦](auction-shared-data-access-followup.md) | 區分本機遷移紀錄與遠端狀態，跨專案變更先協調 |
| 跟進工作 | [議題](agents/issue-tracker.md) · [狀態](agents/triage-labels.md) · [領域文件](agents/domain.md) | .scratch 保存過程。ready-for-human 仍需人工確認。詞彙表及 ADR 按決策建立 |
| 發布 | [雲端權限與交易核對](production-access-review.md) · [部署程序](../codex-skills/deploy-gencko/SKILL.md) | 先預覽指定檔案，獲授權才發布 |

## 容易混淆的規則

- 服務頁使用品牌橘、明亮日間底色及黑色夜間底色。外層滿版，正文控制行長。日間避免黑底區塊與橘藍背景漸層。獨立操作目標至少 44px。
- 根頁的品牌動畫跨裝置同級。其他頁才按裝置調整渲染品質。觸控操作可獨立完成，減少動態時保留功能。3D 效能與備援仍有[待驗收項目](architecture/routes.md#3d-交接與待驗收項目)。
- 多視窗工作先核對分工，包括共用依賴。這輪改版按組檢查桌機 1440px、手機 390px、日夜模式及整頁分段。另見[裝置驗收紀錄](device-acceptance-2026-11-30.md)，過往截圖無法證明新版本已通過。
- 規範記錄已決定的行為，實作以當前程式為準。兩者有落差時，註明驗證方式及待處理項目。舊提案、報告與工作票只供追溯。

## 歷史資料

[封存索引](archive/README.md) 可依主題或原路徑搜尋。調整入口、業務限制或共用設計時，請同步修訂對應主文件和連結。需要保留舊結論時，再將舊版加入封存索引。
