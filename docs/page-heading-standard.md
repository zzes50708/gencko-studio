# 服務頁標題與間距

2026-12-17 核對 · 適用一般服務頁 · 取代[十月版數值](archive/design/page-heading-standard.md)

以 [page-headings.css](../assets/css/page-headings.css) 的共用變數為準。品牌動畫的全螢幕場景獨立處理。正文可以限制行長，外框與區段背景保持滿版。

| 用途 | 共用變數 | 桌面 | 767px 以下 |
| --- | --- | --- | --- |
| 左右安全邊距 | --site-content-gutter | clamp(16px, 3vw, 48px) | 同左 |
| 主標字級 | --site-page-title-size | clamp(1.5rem, 3vw, 2.3rem) | 同左 |
| 主標行高 | --site-page-title-line | 1.12 | 1.12 |
| 頂部留白 | --site-page-top-space | 16px | 6px |
| 標題區最小高度 | --site-page-heading-height | 48px | 0px |
| 資料列間距 | --site-page-meta-gap | 5px | 5px |

根字級 16px 時，1440px 的主標為 36.8px，390px 為 24px。表中是變數基準，實際位置還會受到安全區、換行、資料列與頁面選擇器影響。特定封面另見 [editorial.css](../assets/css/editorial.css)。先核對瀏覽器計算樣式，再判斷是否需要調整。

不要再套用舊 1600px 最大寬度、26px 頂距、74px 標題高度或手機 8／10px 頂距。變更共用數值時，同步核對 [DESIGN.md](../DESIGN.md) 與此表。驗收含 320、390、767、768、1440px、日夜模式、長標題和鍵盤焦點。
