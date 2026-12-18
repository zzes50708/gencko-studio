# 商城與會員

[返回索引](../README.md) · [路由](../architecture/routes.md)

1. 從 [分類入口](../../pages/shop/index.vue) 進入 [個體列表](../../pages/shop/all.vue)。分類依 [shop-categories](../../utils/shop-categories.js)，篩選及排序依 [shop-catalog](../../utils/shop-catalog.js)。寵物級的判定沿用共用邏輯，避免各頁自行比對顯示文字。
2. 從列表到 [個體](../../pages/product/[id].vue) 或 [比較](../../pages/compare.vue) 再返回時，檢查物種、品系、篩選及捲動位置。直接開啟詳情時仍須有回清單的入口。缺少資料、查無個體、讀取失敗分別呈現，避免補上虛構價格或庫存。
3. [精選管理](../../pages/shop/curate.vue) 使用 Google 管理身分。編排沿用[草稿邏輯](../../utils/shop-collection-draft.js)。測試未儲存離開、取消、儲存失敗後重試及重新載入。
4. [會員中心](../../pages/profile.vue) 的歷史資料與[新出價資格](auction.md) 分開判斷。登入後須回到原操作，個體證書與一般商品詳情各自保留入口。

[選購推薦、站內提醒、飼養紀錄與公開資料匯入](studio-records.md)
