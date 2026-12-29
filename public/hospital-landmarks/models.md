# 特寵醫院地圖的圖資與建模依據

## 如何判讀

地圖用來對照街廓及相對位置。方位以真北為準，距離取兩個座標之間的球面直線距離。面狀地標採用多邊形內的代表點，可能與正門、驗票口或可通行路線有距離。圖資可能缺漏、過期或有誤，無法確認即時營業狀態。點選地點卡上的「圖資來源」可查看原始紀錄。

一般建築取自 OpenFreeMap 的 OpenMapTiles 建築輪廓與分件。render_height 可能由樓層換算。5 公尺可能是缺值的預設，因此即使確實為 5 公尺也僅描繪底面。圖資沒有記錄的屋頂形狀和材質無法還原。色彩、光照及陰影均為示意。未開啟「街景模擬」時，不顯示推算的店面、騎樓、站牌與人車動畫。

- https://openfreemap.org/
- https://openmaptiles.org/docs/schema/#building
- https://github.com/openmaptiles/openmaptiles/blob/master/layers/building/building.sql

## 加強辨識的三處地標

使用下列 OpenStreetMap way 的平面輪廓、height、min_height 及金字塔屋頂的 roof:height。未標註底高時從地面起算。其他部分保留原建築圖層。外擴、收分、立面比例與配色為簡化表現，並非測繪模型。圖卡的「最高分件」採地標範圍內所收錄分件的最大標示高度，可能包含尖塔。

- 台北 101，主體以 25 層基座及八組各八層模組分段，按樓層比例插值。主體及塔頂分件 198637969、615183621、615183622、615184269、615183623。
  https://www.openstreetmap.org/way/1159328965
  https://www.taipei-101.com.tw/tw/corporate/about
  https://global.ctbuh.org/resources/papers/download/1650-structural-design-of-taipei-101-the-worlds-tallest-building.pdf
- 高雄 85 大樓，裙樓、雙塔、中央塔身及尖塔分件 34170948、344740871、344740872、344740873、344740874、345038766、345038767。
  https://www.openstreetmap.org/way/34170948
  https://www.openstreetmap.org/way/345038767
- 中正紀念堂，依屋頂分件 1052759768 製作簡化藍瓦屋頂。
  https://www.openstreetmap.org/way/1052759768

## 來源與再利用

© OpenStreetMap contributors，地標資料及建築分件依 ODbL 1.0 提供。底圖與地標索引更新時間可能不同。

- https://www.openstreetmap.org/copyright
- https://opendatacommons.org/licenses/odbl/1-0/
- https://download.geofabrik.de/asia/taiwan/

由 scripts/hospital-landmarks.py 篩選台灣 OSM PBF 的具名地點，使用 osmium 與 shapely 轉為 WGS84 經緯度。/hospital-landmarks/index.json 列出擷取版本、分類筆數與每格 0.1 度的檔名鍵。各格可從 /hospital-landmarks/鍵.json 取得。major.json 為全台搜尋的精選子集。每列依序為物件編號、經度、緯度、名稱、類別，另可有高度（公尺）、地上樓層及最高分件編號。缺值可為 0 或省略。編號開頭的 n、w、r 分別代表 node、way、relation。
