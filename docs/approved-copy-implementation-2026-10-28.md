# 核准文案套用與基因版面修正

日期：2026-10-28。來源為使用者貼上的文字，備存於 `docs/approved-site-copy-2026-10-28.txt`。本輪為本機修改，未提交、未推送、未部署。

## 套用範圍

- 21 個固定頁面的搜尋標題、簡介、Open Graph／X 分享文字；醫院頁另外保留縣市篩選的動態標題。
- 全站備用品牌簡介、品牌結構化介紹與標語、App 安裝簡介、頁尾文字。
- 桌機導覽分組與跨裝置功能入口名稱。頁尾的「基與工具」按漏字修正為「基因工具」，已在執行前說明；頁尾「新手知識」與桌機「新手必看」依使用者指定分開。
- 個體摘要移除基因列表，只呈現指定的品系、性別／孵化溫度、生日與售價，再接購買確認文字；商品原有基因資料與價格紀錄仍保留。
- 個體頁標題緊接性別符號；證書頁籤用「個體證書」，分享仍用使用者指定的「個體血統證書」。
- 基因簡介範本由「繁育注意事項」改「選育注意事項」。
- AI 導覽中的工作室介紹改為「選育工作室」，FAQ 仍使用原共用來源。
- 404 說明套用使用者新文字。
- 使用者未修改的文章、競標狀態、RSS、手機底部五項名稱與其他既有內容維持原規則。

「沿用全站簡介」「與搜尋簡介相同」「本機待部署版為……」作為套用規則處理，不會把這些編輯註記顯示在網站。

## 基因詳情正文寬度

問題：無圖片的基因條目套用了 `.gene-layout--text-only .gene-text-content { max-width: 75ch; }`。1920px 桌機實測，內容區 1600px，正文卻僅 666px，造成右側大片留白。

修正：將該規則改成 `max-width: none`，讓沒有圖片的正文使用既有內容區寬度。有圖片時的圖文配置規則不變。

驗證寬度：320px、390px、1440px、1920px；檢查正文與容器同寬且文件沒有水平溢出。對照與截圖位於 `output/approved-copy-gene-before.json`、`output/approved-copy-gene-before.png`、`output/approved-copy-gene-*.png`。

## 驗證

- 核准文字對照：`tests/fixtures/approved-site-copy-2026-10-28.json`。
- 單元測試：53 項通過，`output/approved-copy-unit.log`。
- 最終正式建置完成，結束碼 0：`output/approved-copy-build-final.log`。
- 最終瀏覽器回歸 93 項全數通過，結束碼 0：`output/approved-copy-browser-final.log`，包含 30 項核准文案與版面驗證，以及 63 項既有 SEO、選購、種群、首頁與競標回歸。
- Prettier 檢查與 `git diff --check` 通過：`output/approved-copy-format-final.log`。

本輪沒有更改 Supabase 資料、建立場次、送出出價或發送訊息。瀏覽器回歸中的上架測試使用既有測試攔截資料。
