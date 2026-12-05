# سجل العُقد: يبني web/data/knots.json، من سيطر على كل مضيق وبرزخ وممر في كل خريطة من خرائط الأطلس.
# لكل عقدة (scripts/config/knots.json، وإحداثياتها من لقطة ويكي بيانات data/raw/wikidata/knots.json) دائرة بنصف قطر بحسب نوعها،
# ويُقاس من يملك اليابسة المسمّاة داخلها في كل خريطة (بدوال scripts/build_transitions.py نفسها): الحائز، وهل انفرد،
# وكم مرة تبدّل الحائز، وأطول حيازة. ولكل كيان العُقد التي حازها في كل خريطة.
# ومعه اختبار فرضية «من يملك العقدة يتوسّع»: نمو أرض حائزي العُقد في الخريطة التالية وبقاؤهم، مقابل غير الحائزين
# من الحجم نفسه (ثلاث طبقات حجم)، لأن الإمبراطوريات الكبيرة تحوز عُقداً أكثر بحجمها لا بسببها. الارتباط ليس سببية.
# لا رقم مكتوب يدوياً، والمعاملات والافتراضات معلنة في scripts/config/knots.json وهنا.
# الاستعمال: python3 -I scripts/build_knots.py [--check]
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

import shapely

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_transitions as bt  # noqa: E402
from polity import is_political, key_of  # noqa: E402
from regions import region_of  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CHECK = "--check" in sys.argv
CFG = json.loads((ROOT / "scripts/config/knots.json").read_text(encoding="utf-8"))
SNAP = json.loads((ROOT / "data/raw/wikidata/knots.json").read_text(encoding="utf-8"))["items"]
YEARS = [str(y) for y in bt.YEARS]
KEYS = YEARS + ["modern"]
HOLD, SOLE = CFG["holder_share"], CFG["sole_share"]
SIZE_BINS = [(100_000, 500_000), (500_000, 2_000_000), (2_000_000, float("inf"))]
ASSUMPTIONS = [
    "الحيازة بمساحة اليابسة المسمّاة داخل دائرة حول العقدة، لا بسيطرة بحرية أو حامية: من يملك الضفتين يُعدّ حائزاً ولو لم يحرس المضيق.",
    "الخريطة لقطة: تبدّل الحيازة بين خريطتين قد يخفي أكثر من تبدّل بينهما.",
    "الإحداثيات من ويكي بيانات (نقطة واحدة لكل عقدة)، والدائرة بنصف قطر بحسب النوع: مضيق 60 كم، وبرزخ 80، وممر 40، ورأس 100.",
    "اختبار التوسّع يقارن حائزي العُقد بغير الحائزين من طبقة الحجم نفسها، ويبقى ارتباطاً: الحيازة قد تكون نتيجة القوة لا سببها.",
    "خريطة اليوم من Natural Earth ودول اليوم كلها كيانات سياسية؛ وما قبلها من Historical Basemaps بتصنيف التعريفات.",
]


def circle(lon, lat, r_km):
    # قطع ناقص بالدرجات يقارب دائرة نصف قطرها r_km حول النقطة (تقريب محلي كافٍ لعشرات الكيلومترات)
    dy = r_km / 110.574
    dx = r_km / (111.320 * math.cos(math.radians(lat)))
    pts = [(lon + dx * math.cos(2 * math.pi * i / 64), lat + dy * math.sin(2 * math.pi * i / 64)) for i in range(64)]
    return shapely.Polygon(pts)


def main():
    knots = []
    for k in CFG["knots"]:
        s = SNAP[k["qid"]]
        knots.append({**k, "lon": s["lon"], "lat": s["lat"], "geom": circle(s["lon"], s["lat"], CFG["radius_km"][k["kind"]])})
    ent = {}            # المفتاح ← الاسم المعروض
    area = defaultdict(dict)   # السنة ← المفتاح ← المساحة
    held = defaultdict(lambda: defaultdict(list))  # السنة ← المفتاح ← العُقد
    rows = {k["id"]: {} for k in knots}
    political = set()
    for y in KEYS:
        B = bt.load(y)
        for e in B["ents"]:
            kk = e["name"] if y == "modern" else key_of(e["name"])
            area[y][kk] = area[y].get(kk, 0) + e["area_km2"]
            ent.setdefault(kk, {"en": e.get("name_shown") or e["name"], "ar": e.get("name_ar")})
            if not ent[kk]["ar"] and e.get("name_ar"):
                ent[kk]["ar"] = e["name_ar"]
            if y == "modern" or is_political(e["name"], y):
                political.add(kk)
        for k in knots:
            parts = defaultdict(float)
            for j in B["tree"].query(k["geom"], predicate="intersects"):
                e = B["ents"][int(j)]
                a = bt.area_km2(shapely.intersection(k["geom"], e["geom"]))
                if a > 0:
                    parts[e["name"] if y == "modern" else key_of(e["name"])] += a
            tot = sum(parts.values())
            row = sorted(((kk, a / tot) for kk, a in parts.items() if a / tot >= HOLD), key=lambda x: (-x[1], x[0])) if tot else []
            rows[k["id"]][y] = [[kk, round(sh, 3)] for kk, sh in row[:3]]
            for kk, _ in row:
                held[y][kk].append(k["id"])
    out_knots = []
    for k in knots:
        r = rows[k["id"]]
        holder = {y: (r[y][0][0] if r[y] else None) for y in KEYS}
        sole = {y: bool(r[y]) and r[y][0][1] >= SOLE for y in KEYS}
        # الهوية عبر الخرائط: دولة اليوم (اسمها في Natural Earth) تُقابَل بمعرّفها في ويكي بيانات إن حمل كيانٌ في
        # Historical Basemaps اسمَها نفسه، فلا تُعدّ «إيران» في 2010 و«Iran» اليوم حائزَين مختلفين
        ident = lambda y, h: key_of(h) if y == "modern" else h
        seq = [ident(y, holder[y]) for y in KEYS if holder[y] in political]
        changes = sum(1 for a, b in zip(seq, seq[1:]) if a != b)
        # أطول حيازة بعدد الخرائط المتتالية؛ وعند التعادل الأحدث، لأن الخرائط القديمة متباعدة (آلاف السنين بين أوائلها)
        best, cur = None, None
        for y in KEYS:
            h = holder[y]
            if h and h in political and cur and cur[4] == ident(y, h):
                cur = [cur[0], cur[1] + 1, cur[2], y, cur[4]]
            else:
                cur = [h, 1, y, y, ident(y, h)] if h and h in political else None
            if cur and (best is None or cur[1] >= best[1]):
                best = list(cur)
        best = best[:4] if best else None
        out_knots.append({
            "id": k["id"], "qid": k["qid"], "ar": k["ar"], "kind": k["kind"], "lon": k["lon"], "lat": k["lat"],
            "region": region_of(k["lon"], k["lat"]), "precedent": k.get("precedent"), "radius_km": CFG["radius_km"][k["kind"]],
            "years": r, "holder": holder, "sole": sole, "changes": changes,
            "holders": len(set(seq)), "longest": best,
        })
    # اختبار «من يملك العقدة يتوسّع»: بين كل خريطتين متتاليتين، للكيانات السياسية في كل طبقة حجم
    test = []
    for lo, hi in SIZE_BINS:
        g = {True: {"n": 0, "survived": 0, "growth": []}, False: {"n": 0, "survived": 0, "growth": []}}
        for i in range(len(YEARS) - 1):
            y0, y1 = YEARS[i], YEARS[i + 1]
            for kk, a0 in area[y0].items():
                if kk not in political or not (lo <= a0 < hi):
                    continue
                h = bool(held[y0].get(kk))
                g[h]["n"] += 1
                a1 = area[y1].get(kk)
                if a1:
                    g[h]["survived"] += 1
                    g[h]["growth"].append(a1 / a0)
        row = {"bin": [lo, None if hi == float("inf") else hi]}
        for h, lab in ((True, "holders"), (False, "others")):
            d = g[h]
            # التوسّع والانكماش بين الباقين: نمو الأرض عُشراً فأكثر أو نقصها عُشراً فأكثر (الوسيط ثابت لأن أكثر المضلعات لا تتغير)
            gs = d["growth"]
            row[lab] = {"n": d["n"], "survived": d["survived"], "survival": round(d["survived"] / d["n"], 3) if d["n"] else None,
                        "expanded": round(sum(1 for x in gs if x >= 1.1) / len(gs), 3) if gs else None,
                        "shrank": round(sum(1 for x in gs if x <= 0.9) / len(gs), 3) if gs else None}
        test.append(row)
    used = {kk for k in out_knots for y in KEYS for kk, _ in k["years"][y]}
    entities = {kk: {**ent[kk], "political": kk in political} for kk in sorted(used)}
    held_out = {y: {kk: v for kk, v in sorted(held[y].items()) if kk in political} for y in KEYS}
    return {
        "_meta": {
            "note": "سجل العُقد: من حاز كل مضيق وبرزخ وممر في كل خريطة، بمساحة اليابسة المسمّاة حوله، واختبار ارتباط الحيازة بالتوسّع. قراءة آلية لا نص مولَّد ولا تنبؤ.",
            "built_by": "scripts/build_knots.py بدوال scripts/build_transitions.py، من حدود Historical Basemaps (GPL-3) وNatural Earth (ملك عام)، والإحداثيات من ويكي بيانات (CC0، data/raw/wikidata/knots.json)، والتصنيف من التعريفات",
            "years": KEYS, "kinds_ar": CFG["kinds_ar"], "holder_share": HOLD, "sole_share": SOLE, "assumptions": ASSUMPTIONS,
            "sunan": ["sn_trade", "sn_security"],
            "counts": {"knots": len(out_knots), "entities": len(entities)},
        },
        "knots": out_knots, "entities": entities, "held": held_out, "test": test,
    }


doc = main()
text = json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n"
f = ROOT / "web/data/knots.json"
c = doc["_meta"]["counts"]
summary = f"{c['knots']} عقدة، {c['entities']} حائزاً"
if CHECK:
    if not f.exists() or f.read_text(encoding="utf-8") != text:
        sys.exit("web/data/knots.json لا يطابق المصدر: شغّل python3 -I scripts/build_knots.py")
    print(f"سجل العُقد: مطابق ({summary})")
else:
    f.write_text(text, encoding="utf-8")
    print(f"كُتب web/data/knots.json: {summary} ({len(text) // 1024} ك.ب)")
