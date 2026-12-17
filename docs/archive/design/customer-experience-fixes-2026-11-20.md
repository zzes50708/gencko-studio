> 歷史紀錄，已有落差。請查閱[現行文件](../../README.md)與[封存說明](../README.md)。

# 客戶體驗排查修正紀錄

範圍：對應 `customer-experience-audit-2026-11-20.md` 的 F01–F20，於現有 Nuxt / Vue 專案增量修正。尚未提交、推送或部署。

## 已實作

| 編號 | 修正內容                                                                                                                                                                                                                               | 主要位置                                                                        |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| F01  | 快篩及完整檢查共用最高風險優先判讀；一項 critical 或 warn 不會被其他正常答案稀釋。年齡本身不再觸發立即送醫                                                                                                                             | utils/assessment-safety.ts、utils/health.ts、pages/health.vue                   |
| F02  | 作答選到 critical 即顯示就醫提醒、警訊與醫院入口，停止自動跳下一題；不用填完才能知道處理方向。統一緊急、觀察時間說明                                                                                                                   | pages/health.vue、utils/health.ts                                               |
| F03  | 飼養前評估只要有 critical，主結論改為「待準備」，即使總分 92 分也不顯示 S 級放行                                                                                                                                                       | pages/qs.vue、utils/assessment-safety.ts                                        |
| F04  | 依原有 FAQ 與既有工作室規則統一為收件後 24 小時回報、開箱錄影；保留原商品頁斷尾 50% 補償。商品、FAQ、購買流程、品牌頁及品牌場景引用共用規則；移除 100% 健康與基因正確標章                                                              | utils/customer-guidance.ts、components/content/PurchasePolicy.vue               |
| F05  | 推薦路線改到 /calculator；舊 /calc 建立 301 相容轉址並保留 query/hash                                                                                                                                                                  | utils/quiz.ts、pages/calc.vue                                                   |
| F06  | 準備清單補溫控器、溫度計、濕度計、冷熱躲避與濕躲避，區分純鈣及其他補充品                                                                                                                                                               | PreparationChecklist.vue、utils/customer-guidance.ts、pages/start-here.vue      |
| F07  | 飼養表、健康問卷與相關專欄不再共用含 D3 的固定每週次數；說明產品濃度、UVB、年齡與體況。同步躲避屋規格，刪除互相衝突的居家消毒溫度與不當等待指示                                                                                        | utils/care.ts、utils/health.ts、utils/faq.ts、文章修訂資料                      |
| F08  | 修正肥尾 Stripe 跨物種來源、Ghost/Caramel 的「顯性表現」用詞、Reverse Stripe 頭尾反轉誤述、不同白化「不能互配」誤述；Zero 保留模型差異並取消等號式帶因斷言。補強資料不足、發色與表現型的限制；降低未證實的近交成因、體型撐開色素等說法 | data/gene-content-revisions.json                                                |
| F09  | 商店分類加中文對照；圖鑑支援英文、縮寫與別名；卡片明示孵化溫度及性別未確認；已辨識的個體基因標籤可直接連到同物種圖鑑                                                                                                                   | utils/gene-reference.ts、utils/shop-category-labels.ts、utils/incubation-sex.js |
| F10  | 證書名稱改為個體紀錄，不假造系譜；查詢頁補充 ID 取得位置                                                                                                                                                                               | pages/identity/[id].vue、pages/certificates.vue                                 |
| F11  | 購買流程五個導覽對應五個正文步驟，分開到家前與到家後；集中顯示交易規則及費用確認方式                                                                                                                                                   | pages/buying-guide.vue                                                          |
| F12  | 通用健康說明改成可觀察狀態與限制；提醒付款前索取最新影像及已建檔紀錄，不以通用文案代替醫療或親代證明                                                                                                                                   | 商品頁、共用購買規則、品牌頁                                                    |
| F13  | 設備主入口標示「配置預覽／規劃中」；品牌頁補交接與售後資訊；進站場景提供選購、新手與購買規定直達入口                                                                                                                                   | pages/home.vue、pages/why-gencko.vue、HeroLabPage.vue                           |
| F14  | 只有 ≥768px、hover:hover、pointer:fine 才掛載品牌 WebGL；觸控使用既有靜態導覽，也不建立長篇 3D 捲動佔位。裝置條件改變時清理場景的捲動工作                                                                                              | HeroDnaGecko.vue、HeroLabPage.vue                                               |
| F15  | 首屏說明非即時門診資料、出發前確認收診及醫師；保留各院所原確認日，提醒舊資料需重查，未虛構更新日期或營業時間                                                                                                                           | pages/hospital.vue                                                              |
| F16  | 外觀比較以外補環境、進食適應及長期準備；保留原四項外觀互動，並在照護頁說明物種與量測條件                                                                                                                                               | pages/guide.vue、pages/care.vue                                                 |
| F17  | 工具群組改「工具與醫療」，新手照護群組也可直達醫院；登入旁說明 LINE 新出價、Google 原帳號紀錄及本機收藏                                                                                                                                | utils/site-navigation.ts、pages/profile.vue                                     |
| F18  | 比較、健康、問卷、計算與醫院頁不再顯示全站收藏詢問浮動列；比較頁手機版隱藏重複英文裝飾抬頭                                                                                                                                             | app.vue、pages/compare.vue                                                      |
| F19  | 零供售分類移至有個體分類之後並明示暫無；故事頁維持原有低曝光及 noindex，不添加虛構案例                                                                                                                                                 | ShopCategoryEntry.vue；stories 保持原狀                                         |
| F20  | 十二篇文章修訂過度安全保證、固定劑量、眼周與卡皮工具操作、傷口自行調藥、未交配必吸收卵泡及孵化性別鎖定等內容；同步較易誤導的列表摘要                                                                                                   | data/article-content-revisions.json、data/article-summary-revisions.json        |

## 動態內容如何生效

文章與基因仍來自原有公開資料表。修訂保存為版本化的精確原文字串或欄位對照，在 SSR 及 CSR 讀取時套用，再進入既有顯示流程。沒有直接改寫正式資料庫，也沒有新增資料表欄位。

修訂可重複套用；與原文不相同的後續人工編輯不會被整篇覆寫。文章正文、摘要及基因修訂分開載入，避免全站一開始就載入完整專欄修訂。

## 驗證與限制

- 新增測試涵蓋單一嚴重警訊、高分但關鍵條件不足、年齡與拒食區分、中英文及跨物種圖鑑連結、內容修訂的重複套用與後續編輯保護。
- 全套測試目前 418 項：417 通過、1 失敗。唯一未通過仍是既有 `auction-bid-api.spec.js`，本機 H3 連線被 `EACCES 127.0.0.1` 拒絕；沒有跳過或改鬆測試。
- 最終循序型別檢查通過。Nuxt 正式模式編譯通過；先前產生目錄的 `EPERM` 已排除。這是編譯驗證，不代表完整發布門檻通過：全套測試仍有上述一項環境連線失敗。建置與型別檢查須循序執行，避免 Nuxt 清理產生目錄時干擾型別檢查。
- 修正後的本機瀏覽器連線逾時，沒有把此前正式站的排查畫面當成新版驗證結果。桌機／手機操作與實際畫面仍待可連線環境驗收。
- 醫院未逐一致電確認，不能宣稱 78 間皆重新驗證；保留真實日期與缺資料狀態。
- 營養與醫療內容已移除不適用的通用處方及過度結論，仍未取得爬蟲獸醫的專業簽核。基因資料亦不等於完成分子檢測或所有繁殖線的遺傳驗證。
- 真實登入、正常競標場次、付款、刊登、證書列印及跨裝置流程未在這輪操作，未送出任何真實出價或 LINE 訊息。

## 第二輪補充驗證

- 修正十二項用品清單的編號：第十至十二項顯示 10、11、12，避免沿用八項版型產生 010、011、012。
- 實際編譯用品清單及共用售後規則元件，以 Vue SSR 渲染驗證：十二個勾選控制、溫控器與溫度計、兩位數編號、24 小時期限、50% 補償及 FAQ 連結均通過。這項驗證不含瀏覽器操作、版面或觸控表現。
- 原有出價 API 腳本增加明確的 `--in-process` 選項，以 H3 Web adapter 執行相同 24 組案例及原有全部斷言，結果通過。原本的 HTTP 測試及發布門檻維持不變，沒有把連線失敗靜默降級為通過。
- 正式編譯輸出的本機服務成功啟動，但預覽入口仍無法連線，因此沒有將上述 SSR 或 API 驗證誤列為手機與桌面畫面驗收。測試後已停止本輪啟動的本機服務。

## 核對資料

- MorphMarket Morphpedia，肥尾基因分類：https://www.morphmarket.com/morphpedia/african-fat-tailed-geckos/
- 肥尾 Stripe：https://www.morphmarket.com/morphpedia/african-fat-tailed-geckos/stripe/
- 肥尾 Caramel：https://www.morphmarket.com/morphpedia/african-fat-tailed-geckos/caramel/
- 肥尾 Zero：https://www.morphmarket.com/morphpedia/african-fat-tailed-geckos/zero/
- Reverse Stripe：https://www.leopardgeckowiki.com/index.php/Reverse_Stripe

上述來源支持對應分類或敘述修正，不代表其餘所有科學、健康及歷史說法均已獲研究證實。
