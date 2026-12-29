"""依 OSM 台灣區 PBF 產生醫院地圖的區域索引。需 osmium、shapely。
python scripts/hospital-landmarks.py taiwan.osm.pbf public/hospital-landmarks
"""
import collections
import json
import math
from pathlib import Path
import re
import sys

import osmium as osm
from shapely import from_wkb, STRtree


def number(raw, limit):
    if not raw or not re.fullmatch(r"\d+(?:\.\d+)?\s*m?", raw):
        return 0
    n = float(raw.rstrip("m "))
    return n if 0 < n <= limit else 0


def category(tags, height):
    amenity, shop = tags.get("amenity"), tags.get("shop")
    railway, building = tags.get("railway"), tags.get("building")
    if tags.get("disused") == "yes" or tags.get("construction") or tags.get("abandoned") == "yes":
        return
    if railway in ("station", "halt", "tram_stop") or tags.get("public_transport") == "station":
        return "車站"
    if railway == "subway_entrance":
        return "捷運出入口"
    if tags.get("aeroway") in ("terminal", "aerodrome"):
        return "機場"
    if amenity in ("ferry_terminal", "bus_station"):
        return "轉運站" if amenity == "bus_station" else "碼頭"
    if amenity == "hospital" or tags.get("healthcare") == "hospital":
        return "醫院"
    if amenity in ("university", "college", "school"):
        return "學校"
    if amenity in ("townhall", "courthouse", "police", "fire_station", "post_office", "library") or tags.get("office") == "government":
        return "公共設施"
    if shop == "convenience":
        return "便利商店"
    if shop in ("mall", "department_store", "supermarket") or amenity == "marketplace":
        return "商場"
    if tags.get("tourism") in ("museum", "attraction", "zoo", "aquarium", "theme_park") or tags.get("historic") in ("castle", "monument", "fort", "memorial"):
        return "景點"
    if tags.get("leisure") in ("park", "stadium", "sports_centre"):
        return "公園" if tags.get("leisure") == "park" else "運動場館"
    if amenity == "place_of_worship":
        return "宗教場所"
    if building and (height >= 50 or tags.get("wikidata") or tags.get("wikipedia")):
        return "建築"
    if amenity in ("pharmacy", "fuel"):
        return "藥局" if amenity == "pharmacy" else "加油站"


def main(source, target):
    out = Path(target)
    out.mkdir(parents=True, exist_ok=True)
    tiles = collections.defaultdict(list)
    counts = collections.Counter()
    parts, buildings = [], []
    notable = set()
    factory = osm.geom.WKBFactory()
    data = osm.FileProcessor(source).with_locations("sparse_mem_array").with_areas()
    stamp = data.header.get("osmosis_replication_timestamp")
    # 篩選在 C++ 端完成，避免逐一送入沒有名稱的節點、道路及行政邊界。
    data = data.with_filter(osm.filter.EntityFilter(osm.osm.NODE | osm.osm.AREA))
    data = data.with_filter(osm.filter.KeyFilter("name", "name:zh", "name:zh-Hant", "brand", "building:part"))
    for obj in data:
        t = obj.tags
        if t.get("building:part") and obj.is_area() and (part_height := number(t.get("height"), 600)):
            part = from_wkb(bytes.fromhex(factory.create_multipolygon(obj)))
            parts.append((part.representative_point(),part_height,("w" if obj.from_way() else "r") + str(obj.orig_id())))
        height = number(t.get("height"), 600) if t.get("building") else 0
        kind = category(t, height)
        if not kind:
            continue
        name = t.get("name:zh-Hant") or t.get("name:zh") or t.get("name")
        if not name and kind == "便利商店":
            name = t.get("brand")
        if not name or len(name) > 90:
            continue
        name = name.strip()
        if not name or name in ("便利商店", "便利店", "超商"):
            continue
        if obj.is_node():
            x, y, ref = obj.location.lon, obj.location.lat, "n" + str(obj.id)
        else:
            try:
                shape = from_wkb(bytes.fromhex(factory.create_multipolygon(obj)))
                # 多邊形使用面內點，避免凹形建物的標籤掉在外側街道。
                p = shape.representative_point()
                x, y = p.x, p.y
            except (RuntimeError, ValueError, osm.InvalidLocationError):
                continue
            ref = ("w" if obj.from_way() else "r") + str(obj.orig_id())
        if not (118 <= x < 124 and 20 <= y < 27):
            continue
        branch = t.get("branch")
        if branch and branch not in name and kind == "便利商店":
            name += " " + branch
        # 同名高鐵、台鐵、捷運往往相距數公里，保留原始路網欄位。
        if kind == "車站" and t.get("network") and len(t.get("network")) <= 18:
            kind = t.get("network") + " · 車站"
        levels = number(t.get("building:levels"), 150) if t.get("building") else 0
        key = f"{math.floor(x * 10)}-{math.floor(y * 10)}"
        row = [ref, round(x, 7), round(y, 7), name, kind]
        if height or levels:
            row.extend((height, levels))
        if obj.is_area() and t.get("building") and (height or levels or kind in ("建築","景點")):
            buildings.append((shape,row))
        if t.get("wikidata") or t.get("wikipedia"):
            notable.add(ref)
        tiles[key].append(row)
        counts[kind] += 1
    # 大樓的名稱可能在裙樓上，尖塔、上層量體另有獨立編號及高度。保留最高分件的來源。
    tree = STRtree([part[0] for part in parts])
    for shape, row in buildings:
        tallest = max((parts[i] for i in tree.query(shape, predicate="contains")),
                      key=lambda part: part[1], default=None)
        if tallest and tallest[1] > (row[5] if len(row)>5 else 0):
            row[5:] = [tallest[1], row[6] if len(row)>6 else 0, tallest[2]]
    for key, rows in tiles.items():
        (out / (key + ".json")).write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    main_places = [row for rows in tiles.values() for row in rows
                   if row[4].endswith("車站") or row[4] in ("機場", "轉運站", "運動場館", "建築")
                   or (len(row) > 5 and row[5] >= 60)
                   or (row[0] in notable and row[4] in ("景點", "宗教場所", "公共設施", "公園", "商場"))]
    (out / "major.json").write_text(json.dumps(main_places, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    index = dict(timestamp=stamp, source="https://download.geofabrik.de/asia/taiwan/",
                 attribution="© OpenStreetMap contributors · ODbL 1.0",
                 license="https://www.openstreetmap.org/copyright", counts=counts, keys=sorted(tiles))
    (out / "index.json").write_text(json.dumps(index, ensure_ascii=False), encoding="utf8")
    print(stamp, len(tiles), counts)


if __name__ == "__main__":
    main(*sys.argv[1:])
