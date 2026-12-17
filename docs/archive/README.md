# 歷史文件索引

2026-12-17 整理，共 133 份。這裡保留當時的方案、測試結論與原路徑，引用的行號可能移動。請先讀[現行規則](../README.md)。

## 介面與設計（15）

- [核准文案套用與基因版面修正](design/approved-copy-implementation-2026-10-28.md) · `docs/approved-copy-implementation-2026-10-28.md`
- [前台文章發布與本機草稿預覽](design/article-preview-rules-2026-11-03.md) · `docs/article-preview-rules-2026-11-03.md`
- [Gencko Studio 競品與標竿網站優勢分析](design/competitive-benchmark-report-2026-08-28.md) · `docs/competitive-benchmark-report-2026-08-28.md`
- [Gencko 內容頁互動與動畫設計](design/content-interaction-design-2026-11-06.md) · `docs/content-interaction-design-2026-11-06.md` — 已有落差。舊路由盤點涉及已整併或移除的頁面。/guide 和 /why-gencko 已 301，/about、/stories 無獨立頁面。
- [客戶體驗排查修正紀錄](design/customer-experience-fixes-2026-11-20.md) · `docs/customer-experience-fixes-2026-11-20.md` — 已有落差。F14 桌機限定 WebGL 已與首頁規則衝突。另第 3 行引用的 customer-experience-audit-2026-11-20.md 未找到。
- [Gencko Studio 全站 UI/UX、資訊架構與導覽重構任務](design/gencko-fullsite-ui-ux-redesign-brief.md) · `docs/gencko-fullsite-ui-ux-redesign-brief.md` — 已有落差。第 5、17、194 行含舊 DPR、Nuxt 3.15 及首頁架構。現行為 Nuxt 4.6.4，根路由與預覽共用 StudioLanding。
- [Gencko 感官互動審查與核心重構](design/luxury-interaction-audit-2026-11-11.md) · `docs/luxury-interaction-audit-2026-11-11.md`
- [手機版標題與留白統一](design/mobile-heading-spacing-review.md) · `docs/mobile-heading-spacing-review.md` — 已有落差。第 8 行的手機頂部 8px 已與目前共用變數 6px 不同。
- [全站大標題與頂部留白](design/page-heading-standard.md) · `docs/page-heading-standard.md` — 已有落差。第 6–7、15 行及手機追加段的 74、26、10px 和 1600px 限寬不宜再套用。依 assets/css/page-headings.css 第 1–23、303–308 行。
- [十個閱讀與服務頁面的互動優化](design/service-pages-interaction-audit-2026-11-11.md) · `docs/service-pages-interaction-audit-2026-11-11.md` — 已有落差。舊路由盤點涉及已整併或移除的頁面。/guide 和 /why-gencko 已 301，/about、/stories 無獨立頁面。
- [選購分類與個體頁重構](design/shop-collections-redesign-2026-11-11.md) · `docs/shop-collections-redesign-2026-11-11.md`
- [選購頁返回定位與手機介面修正](design/shop-return-and-mobile-checkpoint.md) · `docs/shop-return-and-mobile-checkpoint.md` — 已有落差。第 5 行手機按鈕 24px 已與現行獨立觸控控制至少 44px 的基準衝突。
- [GENCKO 互動元件盤點｜六批實作全數完工](design/ui-controls-audit.md) · `docs/ui-controls-audit.md`
- [UI Redesign Progress](design/ui-redesign-progress.md) · `docs/ui-redesign-progress.md` — 已有落差。第 3 行仍停在 9 月計算機等待驗收，含多個已移除檔案。不可當作現行排程。
- [GENCKO 獨立介面待升級清單](design/ui-upgrade-inventory.md) · `docs/ui-upgrade-inventory.md` — 已有落差。原始行號與部分元件已失效。僅保留改版前基準，現行規格看 DESIGN.md。

## 功能提案（9）

- [管理頁直接上架與預約開標](plans/auction-management-listing.md) · `design-plans/auction-management-listing.md`
- [競標自行領標與人工核帳](plans/auction-manual-claim-workflow.md) · `design-plans/auction-manual-claim-workflow.md` — 已有落差。Google 可新出價的敘述已被取代。見 server/api/auctions/[id]/bid.post.ts:66–74 及競標詳情頁 1269 行。
- [3D 模擬器開燈偶發閃爍排查](plans/cabinet-led-flicker-2026-10-15.md) · `design-plans/cabinet-led-flicker-2026-10-15.md`
- [計算機完整使用者體驗方案](plans/calculator-experience-proposal.md) · `design-plans/calculator-experience-proposal.md`
- [證書銀灰金屬紙材質研究](plans/certificate-metallic-paper-material.md) · `design-plans/certificate-metallic-paper-material.md`
- [全站排查：2026-10-15](plans/fullsite-audit-2026-10-15.md) · `design-plans/fullsite-audit-2026-10-15.md` — 已有落差。舊路由盤點涉及已整併或移除的頁面。/guide 和 /why-gencko 已 301，/about、/stories 無獨立頁面。
- [全站版面九項修正與複驗](plans/layout-nine-fixes-2026-10-27.md) · `design-plans/layout-nine-fixes-2026-10-27.md`
- [LINE 競標與出價者聯絡驗證](plans/line-auction-bidder-verification-2026-10-16.md) · `design-plans/line-auction-bidder-verification-2026-10-16.md`
- [Gencko 官網逐頁完整盤點、修改與驗收計畫](plans/ui-page-by-page-acceptance-plan.md) · `design-plans/ui-page-by-page-acceptance-plan.md` — 已有落差。第 61、70、83 行列舊商城清單、guide 與 stories。以 pages、nuxt.config.ts 和實際導覽為準。

## 競標與登入（26）

- [Android 安裝版恢復 LINE App 自動登入（2026-10-21）](auction-login/android-line-native-restore-20261021.md) · `docs/android-line-native-restore-20261021.md`
- [Android 安裝版 LINE 登入與暱稱提醒（2026-10-21）](auction-login/auction-android-pwa-login-20261021.md) · `docs/auction-android-pwa-login-20261021.md` — 已有落差。第 17 行的出價前免傳官方 LINE 驗證訊息已被一次性驗證規則取代。登入返回紀錄仍可參考。
- [競標與管理端複驗（2026-10-19）](auction-login/auction-audit-20261019-followup.md) · `docs/auction-audit-20261019-followup.md`
- [競標完整複驗第二輪（2026-10-20）](auction-login/auction-audit-20261020-round2.md) · `docs/auction-audit-20261020-round2.md` — 已有落差。Google 可新出價的敘述已被取代。見 server/api/auctions/[id]/bid.post.ts:66–74 及競標詳情頁 1269 行。
- [競標與管理複驗第三輪（2026-10-20）](auction-login/auction-audit-20261020-round3.md) · `docs/auction-audit-20261020-round3.md`
- [競標與管理持續複驗第四輪（2026-10-20）](auction-login/auction-audit-20261020-round4.md) · `docs/auction-audit-20261020-round4.md`
- [競標與管理持續複驗第五輪（2026-10-20）](auction-login/auction-audit-20261020-round5.md) · `docs/auction-audit-20261020-round5.md`
- [競標與管理持續複驗第六輪（2026-10-20）](auction-login/auction-audit-20261020-round6.md) · `docs/auction-audit-20261020-round6.md`
- [競標與管理持續複驗第七輪（2026-10-20）](auction-login/auction-audit-20261020-round7.md) · `docs/auction-audit-20261020-round7.md`
- [競標與管理端複驗（2026-10-20）](auction-login/auction-audit-20261020.md) · `docs/auction-audit-20261020.md`
- [客人登入與官方 LINE 驗證排查（2026-10-21）](auction-login/auction-auth-contact-audit-20261021.md) · `docs/auction-auth-contact-audit-20261021.md` — 已有落差。第 16 行 manual_claim 免事前驗證的說法已由一次性官方 LINE 驗證文件明確取代。
- [授權失敗與驗證碼操作排查（2026-10-21）](auction-login/auction-auth-failure-audit-20261021.md) · `docs/auction-auth-failure-audit-20261021.md`
- [領標返回與複製流程排查（2026-10-21）](auction-login/auction-claim-resume-audit-20261021.md) · `docs/auction-claim-resume-audit-20261021.md`
- [競標登入與官方驗證第二輪複驗](auction-login/auction-contact-followup-2026-10-22.md) · `docs/auction-contact-followup-2026-10-22.md`
- [客人得標、領標與付款復原複驗](auction-login/auction-customer-recovery-audit-2026-10-22.md) · `docs/auction-customer-recovery-audit-2026-10-22.md`
- [競標流程部署前複驗（2026-10-22）](auction-login/auction-deployment-check-2026-10-22.md) · `docs/auction-deployment-check-2026-10-22.md`
- [LINE 限定出價與正式測試場（2026-10-20）](auction-login/auction-line-only-deploy-20261020.md) · `docs/auction-line-only-deploy-20261020.md`
- [競標上架與資料一致性複驗（2026-10-22）](auction-login/auction-listing-consistency-audit-2026-10-22.md) · `docs/auction-listing-consistency-audit-2026-10-22.md`
- [競標上架預設與顯示複驗（2026-10-20）](auction-login/auction-listing-defaults-20261020.md) · `docs/auction-listing-defaults-20261020.md`
- [競標管理的逾時、離線與離頁複驗](auction-login/auction-management-recovery-audit-2026-10-22.md) · `docs/auction-management-recovery-audit-2026-10-22.md`
- [競標完整流程補查：會員歷史紀錄（2026-10-21）](auction-login/auction-member-history-audit-20261021.md) · `docs/auction-member-history-audit-20261021.md`
- [一次性官方 LINE 出價驗證（2026-10-21）](auction-login/auction-once-line-verification-20261021.md) · `docs/auction-once-line-verification-20261021.md`
- [競標交易核心複驗（2026-10-22）](auction-login/auction-transaction-core-audit-2026-10-22.md) · `docs/auction-transaction-core-audit-2026-10-22.md`
- [電腦版 LINE 傳送入口修正（2026-10-21）](auction-login/line-desktop-handoff-20261021.md) · `docs/line-desktop-handoff-20261021.md`
- [LINE 登入接續與首頁入口複驗](auction-login/line-login-recovery-audit-2026-10-22.md) · `docs/line-login-recovery-audit-2026-10-22.md`
- [Android PWA 的 LINE 登入回程](auction-login/line-pwa-return-audit-2026-10-21.md) · `docs/line-pwa-return-audit-2026-10-21.md`

## 醫院（7）

- [3D 立體斜視台灣特寵醫院地圖可行性](hospital/hospital-3d-map-feasibility.md) · `docs/hospital-3d-map-feasibility.md` — 已有落差。第 7 行是 Nuxt 3 時期的可行性建議。現行統一地圖已採 MapLibre，提案套件非強制。
- [醫院座標來源查核](hospital/hospital-coordinate-source-research-20260921.md) · `docs/hospital-coordinate-source-research-20260921.md` — 待核對。資料來源、筆數、電話與座標均屬當時快照。正式改動要重新核對來源。
- [醫院座標寫入紀錄（2026-09-22）](hospital/hospital-coordinate-writeback-20260922.md) · `docs/hospital-coordinate-writeback-20260922.md` — 待核對。資料來源、筆數、電話與座標均屬當時快照。正式改動要重新核對來源。
- [醫院清單意外消失修正（2026-10-30）](hospital/hospital-list-visibility-2026-10-30.md) · `docs/hospital-list-visibility-2026-10-30.md`
- [特寵醫院地圖修正進度（2026-09-21）](hospital/hospital-map-checkpoint-20260921.md) · `docs/hospital-map-checkpoint-20260921.md` — 已有落差。舊版縣市量體或 Three.js 地圖紀錄。現行 pages/hospital.vue:415 透過 HospitalUnifiedMap.client.vue 使用 MapLibre GL。
- [特寵醫院立體縣市地圖](hospital/hospital-map-implementation.md) · `docs/hospital-map-implementation.md` — 已有落差。舊版縣市量體或 Three.js 地圖紀錄。現行 pages/hospital.vue:415 透過 HospitalUnifiedMap.client.vue 使用 MapLibre GL。
- [台灣特寵／爬蟲動物醫院同步研究](hospital/hospital-sync-research.md) · `docs/hospital-sync-research.md` — 待核對。資料來源、筆數、電話與座標均屬當時快照。正式改動要重新核對來源。

## 設備（2）

- [配置器自主排查紀錄](cabinet/cabinet-optimization-checkpoint.md) · `docs/cabinet-optimization-checkpoint.md` — 已有落差。開頭要求手機直接產生模型。現行 CabinetWorkspace.vue:1555 是確認生成，見節點 58、67。
- [手機導覽與 3D 選單驗證紀錄](cabinet/mobile-navigation-and-cabinet-checkpoint.md) · `docs/mobile-navigation-and-cabinet-checkpoint.md` — 已有落差。第 9 行稱健康進度固定頂部，目前 pages/health.vue 的 .h-quiz-toolbar 使用 bottom。

## 工程紀錄（9）

- [上輪發布的全站回歸追查](engineering/full-regression-followup-2026-11-02.md) · `docs/full-regression-followup-2026-11-02.md`
- [首頁 3D 載入與導覽穩定性](engineering/hero-loading-optimization-2026-11-24.md) · `docs/hero-loading-optimization-2026-11-24.md` — 已有落差。第 5 行或 F14 的手機 3D 降級與現在根路由跨裝置同級要求相衝。其他頁仍可按能力調整。
- [圖片與收藏失敗情境補查](engineering/image-storage-followup-2026-11-02.md) · `docs/image-storage-followup-2026-11-02.md`
- [全站優化與驗收追蹤（2026-11-23）](engineering/optimization-2026-11-23.md) · `docs/optimization-2026-11-23.md`
- [追加修正與優化（2026-11-30）](engineering/optimization-2026-11-30.md) · `docs/optimization-2026-11-30.md`
- [剩餘優化項目處理紀錄（2026-11-23）](engineering/optimization-followup-2026-11-23.md) · `docs/optimization-followup-2026-11-23.md` — 已有落差。第 14 行舊 Node 版本範圍與 package.json engines.node 的 ^24.15.0 不同。Nuxt 升級沿革仍有價值。
- [上輪發布回歸修復](engineering/release-regressions-2026-11-02.md) · `docs/release-regressions-2026-11-02.md`
- [執行期間與公開資料讀取優化：歷史量測（2026-11-24）](engineering/runtime-optimization-2026-11-24.md) · `docs/runtime-optimization-2026-11-24.md` — 已有落差。第 3 行把舊 Hero 方案當成現況指引。保留當時效能數字，改以根目錄規則及現行入口為準。
- [全站稽核修復交付](engineering/site-audit-patches-2026-10-30.md) · `docs/site-audit-patches-2026-10-30.md`

## 使用體驗與驗收（65）

- [使用者體驗分析：節點 01，全站共用介面](ux/ux-audit-node-01-shared.md) · `docs/ux-audit-node-01-shared.md`
- [節點 02：選購流程修正與驗收](ux/ux-audit-node-02-fixed.md) · `docs/ux-audit-node-02-fixed.md` — 待核對。第 3 行對應的 design-plans/ux-audit-node-02-shopping.md 目前不存在。保留當時驗收證據。
- [節點 03：種群展示與線上競標 UX 排查](ux/ux-audit-node-03-breeders-auction.md) · `docs/ux-audit-node-03-breeders-auction.md`
- [節點 04：個體詳情與比較頁排查](ux/ux-audit-node-04-product-compare.md) · `docs/ux-audit-node-04-product-compare.md`
- [節點 05：新手入門與購買流程](ux/ux-audit-node-05-starter-buying.md) · `docs/ux-audit-node-05-starter-buying.md`
- [節點 06：守宮介紹與飼養指南](ux/ux-audit-node-06-guide-care.md) · `docs/ux-audit-node-06-guide-care.md`
- [節點 07：常見問題與文章閱讀流程](ux/ux-audit-node-07-faq-articles.md) · `docs/ux-audit-node-07-faq-articles.md`
- [節點 08：健康評估與飼養前自我評估](ux/ux-audit-node-08-health-readiness.md) · `docs/ux-audit-node-08-health-readiness.md`
- [節點 09：特寵醫院使用者體驗排查](ux/ux-audit-node-09-hospital.md) · `docs/ux-audit-node-09-hospital.md`
- [節點 10：基因圖鑑與計算機](ux/ux-audit-node-10-genes-calculator.md) · `docs/ux-audit-node-10-genes-calculator.md`
- [節點 11：選擇 Gencko](ux/ux-audit-node-11-brand.md) · `docs/ux-audit-node-11-brand.md`
- [節點 12：會員專區](ux/ux-audit-node-12-profile.md) · `docs/ux-audit-node-12-profile.md`
- [節點 13：訂製設備與 3D 模擬排查](ux/ux-audit-node-13-cabinet.md) · `docs/ux-audit-node-13-cabinet.md`
- [節點 14：客戶案例待更新頁](ux/ux-audit-node-14-stories.md) · `docs/ux-audit-node-14-stories.md`
- [節點 15：電子身分證](ux/ux-audit-node-15-identity.md) · `docs/ux-audit-node-15-identity.md`
- [節點 16：首頁](ux/ux-audit-node-16-home.md) · `docs/ux-audit-node-16-home.md` — 已有落差。文件以兩列跑馬燈描述熱門精選。目前 pages/home.vue 第 108–191 行為分頁自動輪播，支援暫停。
- [節點 17：跨頁載入與返回](ux/ux-audit-node-17-navigation-loading.md) · `docs/ux-audit-node-17-navigation-loading.md`
- [節點 18：全站集中回歸](ux/ux-audit-node-18-regression.md) · `docs/ux-audit-node-18-regression.md` — 已有落差。舊路由盤點涉及已整併或移除的頁面。/guide 和 /why-gencko 已 301，/about、/stories 無獨立頁面。
- [節點 19：品牌動畫頁](ux/ux-audit-node-19-brand-animation.md) · `docs/ux-audit-node-19-brand-animation.md` — 已有落差。舊路由盤點涉及已整併或移除的頁面。/guide 和 /why-gencko 已 301，/about、/stories 無獨立頁面。
- [節點 20：爬櫃原生手勢與更新](ux/ux-audit-node-20-cabinet-touch.md) · `docs/ux-audit-node-20-cabinet-touch.md`
- [節點 21：錯誤返回與彈窗焦點](ux/ux-audit-node-21-error-focus.md) · `docs/ux-audit-node-21-error-focus.md`
- [節點 22：非同步更新與切頁](ux/ux-audit-node-22-async-lifecycle.md) · `docs/ux-audit-node-22-async-lifecycle.md`
- [節點 23：圖卡非同步生命週期](ux/ux-audit-node-23-promo-lifecycle.md) · `docs/ux-audit-node-23-promo-lifecycle.md`
- [節點 24：離線與長時間等待](ux/ux-audit-node-24-network-feedback.md) · `docs/ux-audit-node-24-network-feedback.md`
- [節點 25：手機低可視高度](ux/ux-audit-node-25-short-viewport.md) · `docs/ux-audit-node-25-short-viewport.md`
- [節點 26：搜尋與清除的一致性](ux/ux-audit-node-26-filter-reset.md) · `docs/ux-audit-node-26-filter-reset.md`
- [節點 27：競標送出防護](ux/ux-audit-node-27-submit-lock.md) · `docs/ux-audit-node-27-submit-lock.md`
- [節點 28：整體回歸](ux/ux-audit-node-28-regression.md) · `docs/ux-audit-node-28-regression.md`
- [節點 29：模型建立運算](ux/ux-audit-node-29-model-performance.md) · `docs/ux-audit-node-29-model-performance.md`
- [節點 30：正式建置與首次載入](ux/ux-audit-node-30-production-load.md) · `docs/ux-audit-node-30-production-load.md`
- [節點 31：首次渲染長任務定位](ux/ux-audit-node-31-render-trace.md) · `docs/ux-audit-node-31-render-trace.md`
- [節點 32：硬體加速量測](ux/ux-audit-node-32-hardware-render.md) · `docs/ux-audit-node-32-hardware-render.md`
- [節點 33：爬櫃材質平行預編譯](ux/ux-audit-node-33-shader-preparation.md) · `docs/ux-audit-node-33-shader-preparation.md`
- [節點 34：正式版本預編譯驗證](ux/ux-audit-node-34-production-shaders.md) · `docs/ux-audit-node-34-production-shaders.md`
- [節點 35：透射離屏預編譯與更新狀態競態](ux/ux-audit-node-35-transmission-compile.md) · `docs/ux-audit-node-35-transmission-compile.md`
- [節點 36：最終正式版本量測與合作區塊刪除](ux/ux-audit-node-36-final-profile.md) · `docs/ux-audit-node-36-final-profile.md`
- [節點 37：拆分整櫃預編譯批次](ux/ux-audit-node-37-batched-compile.md) · `docs/ux-audit-node-37-batched-compile.md`
- [節點 38：分批預編譯正式驗證](ux/ux-audit-node-38-production-batched.md) · `docs/ux-audit-node-38-production-batched.md`
- [節點 39：首次更新期間操作回應](ux/ux-audit-node-39-input-response.md) · `docs/ux-audit-node-39-input-response.md`
- [手機主要內容前的高度修正](ux/ux-audit-node-40-mobile-preamble.md) · `docs/ux-audit-node-40-mobile-preamble.md`
- [全站手機高度與排版複驗](ux/ux-audit-node-41-all-page-height.md) · `docs/ux-audit-node-41-all-page-height.md` — 已有落差。舊路由盤點涉及已整併或移除的頁面。/guide 和 /why-gencko 已 301，/about、/stories 無獨立頁面。
- [手機內容區與頁尾留白](ux/ux-audit-node-42-content-footer-spacing.md) · `docs/ux-audit-node-42-content-footer-spacing.md`
- [手機篩選與文章閱讀區](ux/ux-audit-node-43-filter-reading-spacing.md) · `docs/ux-audit-node-43-filter-reading-spacing.md`
- [節點 44：詳細頁手機間距](ux/ux-audit-node-44-detail-spacing.md) · `docs/ux-audit-node-44-detail-spacing.md`
- [節點 45：手機詳細頁狀態留白](ux/ux-audit-node-45-detail-read-states.md) · `docs/ux-audit-node-45-detail-read-states.md`
- [節點 46：電子身分證與文章工具間距](ux/ux-audit-node-46-identity-reader.md) · `docs/ux-audit-node-46-identity-reader.md`
- [節點 47：FAQ 返回後搜尋無反應](ux/ux-audit-node-47-faq-search-initialization.md) · `docs/ux-audit-node-47-faq-search-initialization.md`
- [節點 48：手機搜尋與詞條索引](ux/ux-audit-node-48-gene-library.md) · `docs/ux-audit-node-48-gene-library.md`
- [節點 49：比較頁手機移除操作](ux/ux-audit-node-49-compare-touch.md) · `docs/ux-audit-node-49-compare-touch.md`
- [節點 50：手機導覽關閉操作](ux/ux-audit-node-50-navigation-close.md) · `docs/ux-audit-node-50-navigation-close.md`
- [節點 51：圖卡對話框語意](ux/ux-audit-node-51-promo-dialog.md) · `docs/ux-audit-node-51-promo-dialog.md`
- [節點 52：手機控制區共用樣式權重](ux/ux-audit-node-52-control-cascade.md) · `docs/ux-audit-node-52-control-cascade.md`
- [節點 53：全站版面複驗與文章頂部](ux/ux-audit-node-53-full-layout-review.md) · `docs/ux-audit-node-53-full-layout-review.md`
- [節點 54：手機文章返回按鈕觸控尺寸](ux/ux-audit-node-54-article-return-target.md) · `docs/ux-audit-node-54-article-return-target.md`
- [節點 55：全站互動、正式版本與部署複驗](ux/ux-audit-node-55-full-verification.md) · `docs/ux-audit-node-55-full-verification.md`
- [節點 56：爬櫃模型更新與旋轉流暢度](ux/ux-audit-node-56-shader-reuse.md) · `docs/ux-audit-node-56-shader-reuse.md`
- [節點 58：手機滿版配置與確認生成](ux/ux-audit-node-58-mobile-confirmed-preview.md) · `docs/ux-audit-node-58-mobile-confirmed-preview.md`
- [節點 59：爬櫃觀看、盒體與效能](ux/ux-audit-node-59-cabinet-contrast-shape-performance.md) · `docs/ux-audit-node-59-cabinet-contrast-shape-performance.md`
- [節點 60：操作流暢與停止後高清](ux/ux-audit-node-60-adaptive-render-quality.md) · `docs/ux-audit-node-60-adaptive-render-quality.md`
- [節點 61：3D 爬櫃完整檢查與補充修正](ux/ux-audit-node-61-complete-cabinet-review.md) · `docs/ux-audit-node-61-complete-cabinet-review.md`
- [節點 62：數字選單寬度及溫控面板](ux/ux-audit-node-62-picker-thermostat.md) · `docs/ux-audit-node-62-picker-thermostat.md`
- [節點 63：開放式盒口與塑膠平面外緣](ux/ux-audit-node-63-open-box-rim.md) · `docs/ux-audit-node-63-open-box-rim.md`
- [節點 64：移除假橫條及壓克力厚板](ux/ux-audit-node-64-acrylic-physical-panels.md) · `docs/ux-audit-node-64-acrylic-physical-panels.md`
- [節點 66：爬櫃外觀、長時間操作與更新可靠性](ux/ux-audit-node-66-cabinet-endurance-pwa.md) · `docs/ux-audit-node-66-cabinet-endurance-pwa.md`
- [節點 67：3D 配置與觸控邊界複驗](ux/ux-audit-node-67-cabinet-boundaries.md) · `docs/ux-audit-node-67-cabinet-boundaries.md`
