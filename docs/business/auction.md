# 競標、登入與領標

[返回索引](../README.md) · [列表](../../pages/auction/index.vue) · [場次詳情](../../pages/auction/[id].vue)

| 操作 | 現行判斷與驗收 |
| --- | --- |
| 查看場次 | 依 [場次排程](../../utils/auction-listing.js) 及實際起訖時間顯示。以台北時間核對週一 10 點、週六 22 點的排程邊界 |
| 新出價 | 只接受 LINE 登入。Google 管理或舊紀錄身分無法用來新出價。以 [出價 API](../../server/api/auctions/[id]/bid.post.ts) 判定為準 |
| 聯絡驗證 | 登入、官方 LINE 聯絡驗證及得標後領標是不同步驟。依[聯絡狀態](../../utils/auction-contact.ts) 提示，已完成驗證者無須每場重做 |
| 確認與重試 | 依[出價契約](../../utils/auction-bid-contract.js) 核對金額。確認後才建立出價請求，取消不得送出。結果未知時保留原請求識別碼，避免重複出價 |
| 結標與領標 | 依[結標結果](../../utils/auction-outcomes.js) 及[會員紀錄](../../utils/auction-member-history.js) 分辨得標、領標與核帳進度，勿把登入成功視為已核帳 |

修改前後以相同場次及輸入比對最低可出價、已截止、價格剛更新、重複送出與網路中斷後重試。使用測試資料，正式場次不得用作測試。
