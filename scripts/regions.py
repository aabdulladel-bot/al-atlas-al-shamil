# إسناد النقطة إلى إقليم واحد من أقاليم شريط القارات، مشترك بين القراءة التكاملية (build_readings.py) ورادار الفراغ
# (build_vacuum.py): الدولة الحديثة التي تحتوي النقطة في Natural Earth، بقاعدة scripts/build_regions.mjs نفسها.
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def jload(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))


REGIONS_BASE = {r["id"]: r for r in jload(ROOT / "web/data/base/regions.json")["regions"]}


def inside(b, x, y):
    if b is None:
        return True
    w, s, e, n = b
    if e > 180 and x < 0:
        x += 360  # أوقيانوسيا بعد خط 180
    return w <= x <= e and s <= y <= n


# إقليم حصري لكل نقطة: الدولة الحديثة التي تحتويها في Natural Earth، بقاعدة scripts/build_regions.mjs نفسها
# (غرب آسيا وشمال أفريقيا قبل القارات). والنقطة في البحر تُنسب إلى أول إقليم يحتويها مستطيله، فلا تُعدّ في إقليمين
NE = jload(ROOT / "data/raw/naturalearth/ne_50m_admin_0_countries.geojson")["features"]
REGION_ORDER = ["mena", "asia", "africa", "europe", "namerica", "samerica", "oceania"]
CONT = {"Asia": "asia", "Africa": "africa", "Europe": "europe", "North America": "namerica", "South America": "samerica", "Oceania": "oceania"}


def ne_region(p):
    if p.get("SUBREGION") in ("Western Asia", "Northern Africa"):
        return "mena"
    return CONT.get(p.get("CONTINENT"))


COUNTRY_POLYS = []
for f in NE:
    g = f["geometry"]
    rg = ne_region(f["properties"])
    if not g or not rg:
        continue
    for poly in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]):
        ring = poly[0]
        xs, ys = [c[0] for c in ring], [c[1] for c in ring]
        COUNTRY_POLYS.append((min(xs), min(ys), max(xs), max(ys), ring, rg))


def in_ring(x, y, ring):
    c = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


RCACHE = {}


def region_of(x, y):
    k = (round(x, 3), round(y, 3))
    if k not in RCACHE:
        hit = next((rg for a, b, c, d, ring, rg in COUNTRY_POLYS if a <= x <= c and b <= y <= d and in_ring(x, y, ring)), None)
        RCACHE[k] = hit or next((r for r in REGION_ORDER if inside(REGIONS_BASE[r]["bbox"], x, y)), None)
    return RCACHE[k]


def in_region(rid, x, y):
    return rid == "world" or region_of(x, y) == rid
