# GENCKO 上線前的 3 分鐘雲端初篩

先開好 Supabase 正式專案和 Vercel 正式專案。三分鐘可以找出明顯問題。逐條檢視政策、比對差異與跨節點實測需要另外安排。遇到看不到的設定或查詢錯誤，先記為「待確認」。全程只讀，請勿執行 migrations、重設資料庫、修改規則或送出測試出價。

## 第 1 分鐘｜Supabase 權限（A9）

1. 在 Supabase 核對專案網址與正式站使用的專案相符。進入 **SQL Editor → New query**，貼入 [權限盤點 SQL](../scripts/review-production-access.sql)。依註解 1 到 6，逐段選取後按 **Run**，每段看完再執行下一段。若介面只顯示最後一張表，要分段執行。
2. 先檢查以下訊號。表格可用搜尋定位名稱。若時間不足，把尚未逐條檢查的項目留下。

| 查詢 | 初篩通過條件 | 應暫緩發布的訊號 |
|---|---|---|
| 1 遷移 | 與本次待發布的 supabase/migrations 核對。尤其 20261104062020、20261104063633、20261111100210、20261112023636、20261112031437、20261201100411、20261201100927 | 缺版本、版本相同但定義不同、或雲端多了未核對的更新。請先比對，不要重播 |
| 2–3 表與政策 | animals 的 rls 為 true，匿名無原表讀寫。authenticated 有表級權限時，必須另外看到只允許通過管理員檢查的 USING 與 WITH CHECK。核對此管理函式確實要求 Google 身分及管理資格 | 匿名能直接改庫存或競標、一般會員可改原表、內部資料可公開讀，或另有寬鬆政策讓一般人也通過。多條 permissive 政策可能以 OR 合併 |
| 4 函式 | 出價需登入，管理操作需在函式內驗證管理員。SECURITY DEFINER 必須鎖定安全搜尋路徑並審查函式內容 | 匿名有高權限操作入口、未驗證身分或資料範圍、搜尋路徑可被不受信任的角色改變。單看 EXECUTE 不足以判斷越權 |
| 5 檢視表 | site_public_animals、文章與基因等只提供公開欄位與合適狀態。競標公開紀錄限必要顯示欄位 | 成本、買家、會員識別、聯絡、物流、未公開文章或管理備註可被訪客看到 |
| 6 管理員 | google_inventory_admins 與預期人數相符，再到 Authentication → Users 逐一核對授權帳號及身分供應商 | 人數為零、異常增加、帳號不明。人數相同仍不能證明名單正確 |

另外在 Storage 核對桶的 Public 設定與 objects 政策，確認非公開檔案沒有公開讀取或任意寫入。檢查內部繁殖、健康、支出、庫存表，並在測試環境以匿名、一般會員、管理員三種身分核實。SQL Editor 本身具高權限，不能代替上述身分實測。

## 第 2 分鐘｜交易定義（A11）

在 SQL Editor 新開查詢，貼入隨本次報告附上的 compare.sql 並按 **Run**。日後可在專案根目錄執行以下指令重新產生，複製輸出的 SQL 即可。

```powershell
node scripts/compare-auction-definitions.mjs
```

- 本次應有 **22 列 MATCH**。這只代表 22 個快照函式的定義吻合。對照程式會略過換行格式與最外側空白差異。
- **MISSING** 代表找不到該名稱。**OVERLOAD** 代表有同名多版本，需核對參數與實際呼叫版本。**REVIEW** 代表定義不同，可能是正常的新版本或 PostgreSQL 輸出格式差異。
- 有差異請先記下名稱與狀態，優先核對 place_auction_bid、submit_auction_bid、auction_require_admin、admin_auction_action_once。先請維護者比對變更來源，不能拿舊快照蓋回雲端。
- 此查詢不涵蓋所有 public 包裝函式、索引、觸發器、政策、新增的其他函式或外部身分供應商。仍須配合第 1 分鐘結果。

## 第 3 分鐘｜流量防護（A10）

1. **Vercel → 專案 → Firewall → Rules**。核對正式網域和 API 路徑、統計鍵、時間窗、動作與近期事件。重點看出價、LINE 回程及輪詢、公開資料查詢。只有 Log 的規則不會阻擋。不要用出價的額度限制所有使用者共用的登入輪詢。
2. **Supabase → Authentication → Rate Limits**。確認登入與驗證有合理限制，再看 Edge Functions 的驗證與紀錄、Data API 開放的 schema、REST／RPC 權限。Auth 限額不會自動套到 REST、RPC 或 Edge Functions。直連 Supabase 的請求不經過 Vercel。
3. 若只有單一 Node 程序內計數，重啟或換節點後額度可能重新計算。Vercel WAF 也按區域分開計數。需要全球同一額度的交易入口，必須另有跨區共用且原子更新的限制。無法看到該機制或驗證紀錄就標「未驗證」。
4. 真正驗收要在測試環境以相同測試帳號跨兩個執行個體確認額度共用、超額被拒、正常訪客仍可操作。不要在正式站做壓力測試。

可回報「缺少的遷移版本、異常表名、函式狀態、管理員人數是否符合、規則為記錄或攔截、是否有跨區共用計數」。不用傳金鑰、帳號、SQL 全部輸出或客戶資料。

官方參考：[Supabase 資料列安全](https://supabase.com/docs/guides/database/postgres/row-level-security)、[Auth 限流](https://supabase.com/docs/guides/auth/rate-limits)、[Vercel WAF 限流與區域範圍](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)。
