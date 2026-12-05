# يبني web/data/readings.json: القراءة التكاملية لكل إقليم في كل محطة زمنية.
# القراءة تجمع إشارات مجالات مختلفة في نافذة واحدة (من المحطة السابقة إلى هذه)، ثم تختبر اتساقها مع حواف عقل الأطلس
# (web/data/mind.json): هل تحركت المتغيرات كما تفترض السُّنّة، أم عكسها؟ والنتيجة قراءة لا حكم:
#   - كل رقم من ملف مرخّص بالحساب (HYDE للسكان، والتحولات بين الخرائط لاستمرار الكيانات، وأزمات ويكي بيانات، وMaddison لدخل الفرد،
#     والادعاءات الموثّقة)، ولا رقم مكتوب يدوياً.
#   - كل جملة من قالب ثابت تملؤه الأرقام، فلا نص مولَّد.
#   - المعاملات والافتراضات معلنة في scripts/config/readings.json، وتُكتب الافتراضات في كل قراءة.
#   - المتغير غير المقيس يُذكر في «لا نقيسه بعد»، ولا يُخمَّن اتجاهه.
# الاستعمال: python3 -I scripts/build_readings.py [--check]
import csv
import json
import math
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
W = ROOT / "web/data"
CHECK = "--check" in sys.argv


def jload(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))


CFG = jload(ROOT / "scripts/config/readings.json")
MIND = jload(W / "mind.json")
REGIONS_BASE = {r["id"]: r for r in jload(W / "base/regions.json")["regions"]}
T = CFG["thresholds"]
STOPS = [-4000, -1000, -1, 700, 800, 900, 1000, 1200, 1279, 1600, 1800, 1914, 1945, 2010, "modern"]
# سنة القياس للمحطة: «اليوم» آخر سنة تاريخية في HYDE (لا إسقاطات)
POP_MODERN = 2015
ERAS = [(1, -4000, -1200), (2, -1200, -500), (3, -500, 300), (4, 300, 1000), (5, 1000, 1450), (6, 1450, 1760), (7, 1760, 1914), (8, 1914, 2026)]


def year(k):
    return POP_MODERN if k == "modern" else int(k)


def era_of(k):
    y = year(k)
    return next(e for e, a, b in ERAS if a <= y < b)


def yl(k):
    if k == "modern":
        return "اليوم"
    return f"{-int(k)} ق.م" if int(k) < 0 else f"{k}م"


def bbox_of(rid):
    return None if rid == "world" else REGIONS_BASE[rid]["bbox"]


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


# ---------- السكان: HYDE الإقليمية، باستيفاء لوغاريتمي بين سنواتها ----------
POP = {}
for row in csv.DictReader(open(ROOT / "data/raw/owid/hyde-region-population.csv", encoding="utf-8")):
    v = row["Global Population by Region (HYDE (2016) and UN (2017))"]
    if v:
        POP.setdefault(row["Entity"], {})[int(row["Year"])] = float(v)


def pop_at(entity, y):
    s = POP[entity]
    if y in s:
        return s[y], False
    ys = sorted(s)
    lo = max(t for t in ys if t < y)
    hi = min(t for t in ys if t > y)
    f = (y - lo) / (hi - lo)
    return math.exp(math.log(s[lo]) + f * (math.log(s[hi]) - math.log(s[lo]))), True


def pc_century(a, b, dt):
    # نسبة التغيّر في القرن بمعدل مركّب ثابت
    return (math.exp(math.log(b / a) * 100 / dt) - 1) * 100


def direction(v, band):
    return 1 if v > band else -1 if v < -band else 0


# ---------- استمرار الكيانات بين خريطتين ----------
SLICE = {}


def slice_points(k):
    if k not in SLICE:
        SLICE[k] = {e["n"]: e["r"] for e in jload(W / f"stack/slice_{k}.json")["entities"]}
    return SLICE[k]


def stability(rid, prev, stop):
    if year(stop) - year(prev) > T["stability_max_window"]:
        return {"available": False, "why": f"نافذة أطول من {T['stability_max_window']} سنة: تبدّل الكيانات فيها كامل تقريباً، فلا يدل الاستمرار على قوة الدولة"}
    if stop == "modern":
        return {"available": False, "why": "خريطة اليوم من Natural Earth وما قبلها من Historical Basemaps: الفرق بينهما فرق مصدرين لا تغيّر دول"}
    t = jload(W / f"transitions/{prev}__{stop}.json")
    pts = slice_points(str(prev))
    tot = kept = 0.0
    n = 0
    for e in t["from"]:
        p = pts.get(e["name"])
        if p is None or not in_region(rid, p[0], p[1]):
            continue
        n += 1
        tot += e["area_km2"]
        if e["fate"]["type"] in ("kept", "reduced"):
            kept += e["area_km2"]
    if not n or not tot:
        return {"available": False, "why": "لا كيانات مسمّاة في الإقليم على خريطة البداية"}
    s = kept / tot
    dt = year(stop) - year(prev)
    per = s ** (100 / dt) if s > 0 else 0.0
    return {"available": True, "kept_share": round(s, 4), "per_century": round(per, 4), "entities": n}


# ---------- الأوبئة والمجاعات المسجّلة ----------
CRISES = jload(W / "crises.json")["features"]


def crises(rid, kind, a, b):
    ev = [f["properties"] for f in CRISES if f["properties"]["kind"] == kind and a < f["properties"]["year"] <= b
          and in_region(rid, *f["geometry"]["coordinates"])]
    return sorted(ev, key=lambda p: (p["year"], p["id"]))


# ---------- دخل الفرد: Maddison الإقليمية من 1820 ----------
GDP = jload(W / "econ/gdppc_regions.json")["series"]


def gdp_at(series, y):
    pts = GDP[series]
    for (y0, v0), (y1, v1) in zip(pts, pts[1:]):
        if y0 <= y <= y1:
            return v0 + (v1 - v0) * (y - y0) / (y1 - y0)
    return None


# ---------- الشواهد الموثّقة في الإقليم والحقبة ----------
DOMAINS = jload(W / "domains.json")
DOM_AR = {d["id"]: d["ar"] for d in DOMAINS["domains"]}
CLAIM_DOMS = DOMAINS["claims"]
SUNAN = jload(W / "sunan.json")["sunan"]
ROLE = {}
for s in SUNAN:
    for c in s["supporting"]:
        ROLE.setdefault(c["id"], []).append((s["id"], "sup"))
    for c in s["limiting"]:
        if c.get("id"):
            ROLE.setdefault(c["id"], []).append((s["id"], "lim"))
CLAIM_PTS = []
for f in jload(W / "claim_points.geojson")["features"]:
    x, y = f["geometry"]["coordinates"]
    for c in json.loads(f["properties"]["claims"]):
        CLAIM_PTS.append((c["id"], c["era"], x, y))


def evidence(rid, k):
    era = era_of(k)
    ids = sorted({cid for cid, e, x, y in CLAIM_PTS if e == era and in_region(rid, x, y)})
    doms = Counter(d for cid in ids for d in CLAIM_DOMS.get(cid, []))
    roles = Counter((sid, r) for cid in ids for sid, r in ROLE.get(cid, []))
    sunan = sorted({sid for sid, _ in roles})
    return {"era": era, "claims": len(ids), "ids": ids,
            "domains": [[d, DOM_AR.get(d, d), n] for d, n in doms.most_common(4)],
            "sunan": [[sid, roles[(sid, "sup")], roles[(sid, "lim")]] for sid in sunan]}


NODE = {n["id"]: n for n in MIND["nodes"]}
MEASURE_NODE = {n["measure"]: n["id"] for n in MIND["nodes"] if n["measure"]}
EDGES = MIND["edges"]


def reading(rid, i):
    stop = STOPS[i]
    prev = STOPS[i - 1] if i else None
    rc = CFG["regions"][rid]
    name = rc.get("ar") or REGIONS_BASE[rid]["ar"]
    out = {"region": rid, "region_ar": name, "stop": str(stop), "prev": None if prev is None else str(prev)}
    sig = {}
    if prev is None:
        out["start"] = True
    dt = None if prev is None else year(stop) - year(prev)
    out["years"] = dt
    # السكان
    if not rc["hyde"]:
        sig["pop"] = {"available": False, "why": rc["hyde_gap"]}
    else:
        p1, i1 = 0.0, False
        for e in rc["hyde"]:
            v, interp = pop_at(e, year(stop))
            p1 += v
            i1 = i1 or interp
        d = {"available": True, "value": round(p1), "interpolated": i1, "source": "HYDE 2016 عبر OWID (CC BY 4.0)"}
        if prev is not None:
            p0 = sum(pop_at(e, year(prev))[0] for e in rc["hyde"])
            g = pc_century(p0, p1, dt)
            d.update({"prev": round(p0), "pc_century": round(g, 1), "dir": direction(g, T["pop_pc_century"])})
        sig["pop"] = d
    if prev is not None:
        # استمرار الكيانات واتجاهه بالمقارنة بالنافذة السابقة
        st = stability(rid, prev, stop)
        if st["available"] and i >= 2:
            pst = stability(rid, STOPS[i - 2], prev)
            if pst["available"]:
                st["prev_per_century"] = pst["per_century"]
                st["dir"] = direction(st["per_century"] - pst["per_century"], T["stability_per_century"])
        st["source"] = "التحولات بين خرائط Historical Basemaps (GPL-3)"
        sig["stability"] = st
        # الأزمات
        a, b = year(prev), year(stop)
        for key, kind in (("epidemics", "epidemic"), ("famines", "famine")):
            if a >= CFG["crises_cover_until"]:
                sig[key] = {"available": False, "why": "سجل الأزمات لا يغطي ما بعد 1950"}
                continue
            ev = crises(rid, kind, a, b)
            d = {"available": True, "count": len(ev), "rate": round(len(ev) * 100 / dt, 2),
                 "events": [[p["year"], p["name_ar"] or p["name_en"]] for p in ev][:6],
                 "partial": b > CFG["crises_cover_until"], "source": "ويكي بيانات (CC0)"}
            if i >= 2:
                pa = year(STOPS[i - 2])
                pev = crises(rid, kind, pa, a)
                pr = len(pev) * 100 / (a - pa)
                d["prev_count"], d["prev_rate"] = len(pev), round(pr, 2)
                if len(ev) >= T["crises_min"] and d["rate"] > pr * T["crises_ratio"]:
                    d["dir"] = 1
                elif len(pev) >= T["crises_min"] and d["rate"] * T["crises_ratio"] < pr:
                    d["dir"] = -1
                else:
                    d["dir"] = 0
            sig[key] = d
        # دخل الفرد
        a2 = max(year(prev), CFG["maddison_from"])
        if not rc["maddison"]:
            sig["gdppc"] = {"available": False, "why": "لا سلسلة Maddison إقليمية لهذا الإقليم"}
        elif year(stop) <= CFG["maddison_from"]:
            sig["gdppc"] = {"available": False, "why": "سلاسل Maddison الإقليمية تبدأ 1820"}
        else:
            gs = []
            for s in rc["maddison"]:
                v0, v1 = gdp_at(s, a2), gdp_at(s, year(stop))
                if v0 and v1:
                    gs.append(pc_century(v0, v1, year(stop) - a2))
            if gs:
                g = sum(gs) / len(gs)
                sig["gdppc"] = {"available": True, "pc_century": round(g, 1), "from": a2, "dir": direction(g, T["gdppc_pc_century"]),
                                "series": rc["maddison"], "source": "Maddison Project 2023 عبر OWID (CC BY 4.0)"}
            else:
                sig["gdppc"] = {"available": False, "why": "لا قيم Maddison في هذه النافذة"}
    out["signals"] = sig
    # اتجاه كل متغير مقيس، واختبار الحواف التي طرفاها مقيسان
    dirs = {MEASURE_NODE[k]: v["dir"] for k, v in sig.items() if v.get("available") and "dir" in v}
    out["nodes"] = dirs
    tests = []
    for e in EDGES:
        fm, tm = NODE[e["from"]]["measure"], NODE[e["to"]]["measure"]
        if not fm or not tm:
            continue
        if e["from"] not in dirs or e["to"] not in dirs:
            verdict = "untestable"
        elif dirs[e["from"]] == 0:
            verdict = "untestable"
        else:
            exp = dirs[e["from"]] * (1 if e["sign"] == "+" else -1)
            got = dirs[e["to"]]
            verdict = "consistent" if got == exp else "contradicts" if got == -exp else "inconclusive"
        tests.append({"edge": e["id"], "verdict": verdict})
    # حلقة تغذية راجعة (أ←ب وب←أ): إن اتسقت إحداهما وتعارضت الأخرى في النافذة نفسها، فالتزامن لا يفصل الاتجاه،
    # فتُعدّ المتعارضة «حلقة لا تُفصل» لا نقضاً للسُّنّة
    E = {e["id"]: e for e in EDGES}
    V = {t["edge"]: t for t in tests}
    for t in tests:
        e = E[t["edge"]]
        rev = next((V[x["id"]] for x in EDGES if x["from"] == e["to"] and x["to"] == e["from"] and x["id"] in V), None)
        if rev and t["verdict"] == "contradicts" and rev["verdict"] == "consistent":
            t["verdict"], t["loop_with"] = "loop", rev["edge"]
    out["tests"] = tests
    out["evidence"] = evidence(rid, stop)
    # ما لا نقيسه: المتغيرات غير المقيسة المتصلة مباشرة بمتغير مقيس
    near = sorted({x for e in EDGES for a, x in ((e["from"], e["to"]), (e["to"], e["from"])) if NODE[a]["measure"] and not NODE[x]["measure"]})
    out["unmeasured"] = near
    out["bluf"] = bluf(out)
    return out


# العدد في موضع الخبر بصيغة لا تحتاج مطابقة معدود: «المتسق منها اثنتان»، «عددها 12»
def num_f(n):
    return {0: "لا شيء", 1: "واحدة", 2: "اثنتان"}.get(n, str(n))


def fmt_pop(v):
    return f"{v / 1e6:.1f} مليون" if v >= 1e6 else f"{v / 1e3:.0f} ألف"


def bluf(r):
    s = r["signals"]
    lines = []
    if r.get("start"):
        p = s["pop"]
        lines.append(f"{r['region_ar']} في {yl(r['stop'])}: نقطة البداية، لا نافذة قبلها للمقارنة"
                     + (f"؛ وسكانه نحو {fmt_pop(p['value'])} بتقدير HYDE." if p.get("available") else "."))
        return lines
    parts = []
    p = s.get("pop", {})
    if p.get("available"):
        verb = {1: "نما السكان", -1: "تراجع السكان", 0: "استقر السكان تقريباً"}[p["dir"]]
        parts.append(f"{verb} {abs(p['pc_century']):.1f}% في القرن (إلى نحو {fmt_pop(p['value'])})")
    st = s.get("stability", {})
    if st.get("available"):
        parts.append(f"وبقي {st['per_century'] * 100:.0f}% من أرض كياناته على حالها في القرن")
    ep, fa = s.get("epidemics", {}), s.get("famines", {})
    if ep.get("available"):
        if ep["count"] or fa.get("count"):
            parts.append(f"والمسجّل من الأوبئة {ep['count']} ومن المجاعات {fa.get('count', 0)}")
        else:
            parts.append("ولم يُسجَّل وباء ولا مجاعة")
    g = s.get("gdppc", {})
    if g.get("available"):
        parts.append(f"و{'نما' if g['pc_century'] >= 0 else 'تراجع'} دخل الفرد {abs(g['pc_century']):.0f}% في القرن")
    head = f"{r['region_ar']} بين {yl(r['prev'])} و{yl(r['stop'])}"
    if parts and parts[0].startswith("و"):
        parts[0] = parts[0][1:]
    lines.append(f"{head}: " + ("، ".join(parts) if parts else "لا إشارات مقيسة في هذه النافذة") + ".")
    arrow = {1: "↑", -1: "↓", 0: "→"}
    seen = lambda e: f"(هنا: {NODE[e['from']]['ar']} {arrow[r['nodes'][e['from']]]}، {NODE[e['to']]['ar']} {arrow[r['nodes'][e['to']]]})"
    tests = r["tests"]
    c = Counter(t["verdict"] for t in tests)
    testable = c["consistent"] + c["contradicts"] + c["inconclusive"] + c["loop"]
    E = {e["id"]: e for e in EDGES}
    if testable:
        segs = [f"المتسق منها مع هذه الإشارات {num_f(c['consistent'])}", f"والمتعارض {num_f(c['contradicts'])}"]
        if c["inconclusive"]:
            segs.append(f"وغير الحاسم {num_f(c['inconclusive'])}")
        if c["loop"]:
            segs.append(f"وفي حلقة لا تفصلها النافذة {num_f(c['loop'])}")
        lines.append(f"اختُبرت في عقل الأطلس علاقات عددها {testable}: " + "، ".join(segs) + ".")
        cons = sorted((E[t["edge"]] for t in tests if t["verdict"] == "consistent"), key=lambda e: -e["assessment"]["rank"])
        contra = sorted((E[t["edge"]] for t in tests if t["verdict"] == "contradicts"), key=lambda e: -e["assessment"]["rank"])
        if cons:
            e = cons[0]
            a = e["assessment"]
            lines.append(f"أبرز ما يتسق: {e['label']} {seen(e)}، من {e['sunna_name']} وتقديرها العام: {a['likelihood_ar']}{'، ' + a['confidence_ar'] if a['confidence_ar'] else ''}.")
        if contra:
            e = contra[0]
            lines.append(f"وما يتعارض: {e['label']} {seen(e)}؛ فإما أن السُّنّة لا تصدق هنا، وإما أن عاملاً غير مقيس غلب أثرها.")
    else:
        lines.append("لا علاقة قابلة للاختبار في هذه النافذة: أحد طرفي كل علاقة ساكن أو غير مقيس.")
    ev = r["evidence"]
    if ev["claims"]:
        lines.append(f"وفي {r['region_ar']} من هذه الحقبة شواهد موثّقة بموضع عددها {ev['claims']}، أكثرها في {DOM_AR.get(ev['domains'][0][0], ev['domains'][0][0])}.")
    else:
        lines.append(f"ولا شاهد موثّقاً بموضع في {r['region_ar']} من هذه الحقبة: القراءة هنا من السلاسل وحدها.")
    return lines


def build():
    regions = ["world"] + [r for r in CFG["regions"] if r != "world"]
    readings = {}
    for rid in regions:
        for i, k in enumerate(STOPS):
            readings[f"{rid}|{k}"] = reading(rid, i)
    verdicts = Counter(t["verdict"] for r in readings.values() for t in r["tests"])
    return {
        "_meta": {
            "note": "القراءة التكاملية: إشارات مجالات مختلفة في نافذة واحدة، واختبار اتساقها مع حواف عقل الأطلس. قراءة آلية من بيانات مرخّصة بقوالب ثابتة، لا نص مولَّد ولا تنبؤ. التزامن ليس سببية.",
            "built_by": "scripts/build_readings.py من scripts/config/readings.json وweb/data/mind.json وبيانات الأطلس",
            "verdicts": {"consistent": "تتسق: تحرك المتغيران كما تفترض الحافة", "contradicts": "تتعارض: تحركا عكس ما تفترض", "inconclusive": "غير حاسمة: المصدر تحرك والأثر ساكن", "untestable": "لا تُختبر: المصدر ساكن أو أحد الطرفين بلا قياس", "loop": "حلقة لا تُفصل: حافتان متعاكستان، اتسقت إحداهما وتعارضت الأخرى في النافذة نفسها، والتزامن لا يفصل الاتجاه"},
            "assumptions": CFG["assumptions"], "thresholds": T, "stops": [str(k) for k in STOPS], "regions": regions,
            "counts": {"readings": len(readings), **verdicts},
        },
        "readings": readings,
    }


doc = build()
text = json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n"
f = W / "readings.json"
c = doc["_meta"]["counts"]
summary = f"{c['readings']} قراءة؛ اختبارات: {c.get('consistent', 0)} متسقة، {c.get('contradicts', 0)} متعارضة، {c.get('loop', 0)} حلقة، {c.get('inconclusive', 0)} غير حاسمة، {c.get('untestable', 0)} لا تُختبر"
if CHECK:
    if not f.exists() or f.read_text(encoding="utf-8") != text:
        sys.exit("web/data/readings.json لا يطابق المصدر: شغّل python3 -I scripts/build_readings.py")
    print(f"القراءات التكاملية: مطابقة ({summary})")
else:
    f.write_text(text, encoding="utf-8")
    print(f"كُتب web/data/readings.json: {summary} ({len(text) // 1024} ك.ب)")
