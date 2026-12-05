# محرك العمق: يبني web/data/depth.json، طبقات الإرث التاريخي لكل دولة اليوم عبر خرائط الأطلس.
# لكل دولة (حدود Natural Earth) وكل خريطة تاريخية (Historical Basemaps): نصيب أرضها الذي غطّاه كل كيان، بالمساحة الجيوديسية.
# ومنه: الكيان الحاكم في كل خريطة، وطبقات الإرث (على كم خريطة ظهر وأقصى نصيب)، وأطول تواصل لكيان واحد،
# ودوائر الإرث المشترك (الدول التي شاركتها الكيانات نفسها في الخرائط نفسها)، وأثر كل كيان في دول اليوم.
# يستعمل دوال scripts/build_transitions.py نفسها (الحدود، والتصحيحات المعلنة، والمساحة)، فأرقامه تتسق مع لوحة التحولات.
# لا رقم مكتوب يدوياً، والمعاملات والافتراضات معلنة في scripts/config/depth.json.
# الاستعمال: python3 -I scripts/build_depth.py [--check]
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_transitions as bt  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CHECK = "--check" in sys.argv
CFG = json.loads((ROOT / "scripts/config/depth.json").read_text(encoding="utf-8"))
NAMES = json.loads((ROOT / "web/data/names/hb_names.json").read_text(encoding="utf-8"))["names"]
YEARS = [str(y) for y in bt.YEARS]
DOM, KEEP = CFG["dominant_share"], CFG["keep_share"]


# الكيان السياسي: اسمه في تلك الخريطة مربوط في التعريفات (web/data/names/defs، من ويكي بيانات) بعنصر صنفه سياسي
# (دولة، إمبراطورية، سلطنة، خلافة، مملكة، أسرة حاكمة، مستعمرة...). وما سواه (شعب، أو ثقافة أثرية، أو اسم بلا عنصر)
# يُعرض طبقةً في سجل الدولة ولا يُعدّ في دوائر الإرث المشترك، فالإرث المشترك إرث كيانات سياسية لا نمط عيش. الحكم محافظ:
# الكيان الذي لا تعريف له لا يُعدّ سياسياً
POLITICAL = {"historical country", "sovereign state", "country", "dynasty", "colony", "republic", "kingdom", "realm", "empire",
             "sultanate", "caliphate", "khanate", "emirate", "principality", "duchy", "grand duchy", "county", "state", "unitary state",
             "crown colony", "protectorate", "successor state", "historical Chinese state", "city-state", "federation", "confederation",
             "monarchy", "constitutional monarchy", "theocracy", "chiefdom", "tributary state", "vassal state", "client state",
             "state in the Holy Roman Empire", "political territorial entity", "dependent territory", "Islamic state", "absolute monarchy"}
NON_POLITICAL = {"ethnic group", "indigenous people", "historical ethnic group", "archaeological culture", "tribe", "people",
                 "Native American tribe", "isolated human group", "human population", "Indigenous Australians"}
DEF_ITEMS, DEF_NAMES = {}, {}
for f in sorted((ROOT / "web/data/names/defs").glob("*.json")):
    d = json.loads(f.read_text(encoding="utf-8"))
    DEF_ITEMS.update(d["items"])
    DEF_NAMES.update(d["names"])


def is_political(name, year):
    q = (DEF_NAMES.get(name) or {}).get(year, {}).get("q")
    types = {t.get("en") for t in (DEF_ITEMS.get(q) or {}).get("types") or []}
    return bool(types & POLITICAL) and not (types & NON_POLITICAL)


# اسم بلا معرّف يُوحَّد مع كيان له معرّف إذا حمل الاسمَ العربي نفسه (تسمية معلنة في المصدر أو تعديل تحريري)، وكان
# لهذا الاسم العربي معرّف واحد، ومدة ذلك المعرّف في ويكي بيانات تغطي سنوات ظهور الاسم (بتسامح نصف قرن).
# فيتوحد «Eastern Roman Empire» (700) مع الإمبراطورية البيزنطية، ولا يتوحد «Tunis» (القرنان 17 و18) مع تونس الحديثة (1956)
AR2Q = defaultdict(set)
QSPAN = {}
for _n, _v in NAMES.items():
    if _v.get("qid") and _v.get("ar"):
        AR2Q[_v["ar"]].add(_v["qid"])
        QSPAN[_v["qid"]] = (_v.get("inception"), _v.get("dissolved"))
TOL = 50


def key_of(name):
    # هوية الكيان عبر الخرائط: معرّف ويكي بيانات إن وُجد، وإلا الاسم
    v = NAMES.get(name) or {}
    if v.get("qid"):
        return v["qid"]
    ar = v.get("ar") or (v.get("fill") or {}).get("ar")
    qs = AR2Q.get(ar, set()) if ar else set()
    ys = v.get("years") or []
    if len(qs) == 1 and ys:
        q = next(iter(qs))
        a, b = QSPAN.get(q, (None, None))
        if (a is None or a <= min(ys) + TOL) and (b is None or b >= max(ys) - TOL):
            return q
    return f"n:{name}"


def main():
    modern = bt.load("modern")
    M = modern["ents"]
    shares = defaultdict(dict)      # البلد ← السنة ← [(المفتاح، النصيب)]
    ent_ar = defaultdict(Counter)   # المفتاح ← الأسماء العربية المرئية
    ent_en = {}
    political_keys = set()
    index = {}  # اسم المصدر ← مفتاح الكيان، لتفتح بطاقة الكيان التاريخي «أثره اليوم»
    for y in YEARS:
        B = bt.load(y)
        ov = bt.overlaps(modern, B)
        per = defaultdict(lambda: defaultdict(float))
        for (i, j), km2 in ov.items():
            e = B["ents"][j]
            k = key_of(e["name"])
            index[e["name"]] = k
            per[i][k] += km2
            ent_en.setdefault(k, e.get("name_shown") or e["name"])
            if is_political(e["name"], y):
                political_keys.add(k)
            if e.get("name_ar"):
                ent_ar[k][e["name_ar"]] += 1
        for i, ks in per.items():
            a = M[i]["area_km2"]
            if not a:
                continue
            row = sorted(((k, min(1.0, v / a)) for k, v in ks.items() if v / a >= KEEP), key=lambda x: (-x[1], x[0]))
            if row:
                shares[M[i]["name"]][y] = row
    ar_of = lambda k: (NAMES.get(ent_en.get(k, ""), {}) or {}).get("ar") or (ent_ar[k].most_common(1)[0][0] if ent_ar[k] else None)

    countries, foot = {}, defaultdict(dict)
    for e in M:
        c = e["name"]
        ys = shares.get(c, {})
        dominant = {y: (ys[y][0][0] if y in ys and ys[y][0][1] >= DOM else None) for y in YEARS}
        her = defaultdict(lambda: {"maps": 0, "max": 0.0, "years": []})
        for y in YEARS:
            for k, s in ys.get(y, []):
                if s >= DOM:
                    h = her[k]
                    h["maps"] += 1
                    h["years"].append(y)
                    h["max"] = max(h["max"], s)
                    foot[k][c] = max(foot[k].get(c, 0.0), s)
        heritage = sorted(([k, h["maps"], round(h["max"], 3), h["years"][0], h["years"][-1]] for k, h in her.items()), key=lambda x: (-x[1], -x[2], x[0]))
        # أطول تواصل: أطول سلسلة خرائط متتالية حكم فيها الكيان نفسه
        best, cur = None, None
        for y in YEARS:
            k = dominant[y]
            if k and cur and cur[0] == k:
                cur = [k, cur[1] + 1, cur[2], y]
            else:
                cur = [k, 1, y, y] if k else None
            if cur and (best is None or cur[1] > best[1]):
                best = list(cur)
        countries[c] = {
            "ar": e["name_ar"], "area": round(e["area_km2"]),
            "layers": {y: [[k, round(s, 3)] for k, s in ys[y][:CFG["layers_per_year"]]] for y in YEARS if y in ys},
            "dominant": dominant, "heritage": heritage,
            "distinct": len({k for k in dominant.values() if k}),
            "states": len({k for k in dominant.values() if k and k in political_keys}),
            "run": best,
        }
    # دوائر الإرث المشترك: الدول التي شاركتها كياناً حاكماً في الخريطة نفسها، بعدد الأزواج (كيان، خريطة) المشتركة
    by_ky = defaultdict(set)
    for c, d in countries.items():
        for y, k in d["dominant"].items():
            if k and k in political_keys:
                by_ky[(k, y)].add(c)
    for c, d in countries.items():
        w, via = Counter(), defaultdict(Counter)
        for y, k in d["dominant"].items():
            if not k or k not in political_keys:
                continue
            for o in by_ky[(k, y)] - {c}:
                w[o] += 1
                via[o][k] += 1
        d["circles"] = [[o, n, [k for k, _ in via[o].most_common(3)]] for o, n in sorted(w.items(), key=lambda x: (-x[1], x[0]))[:CFG["circle_partners"]]]
    used = {k for d in countries.values() for row in d["layers"].values() for k, _ in row}
    entities = {}
    for k in sorted(used):
        fp = sorted(foot.get(k, {}).items(), key=lambda x: (-x[1], x[0]))
        entities[k] = {"en": ent_en.get(k), "ar": ar_of(k), "political": k in political_keys, "footprint": [[c, round(s, 3)] for c, s in fp[:CFG["footprint_countries"]]], "countries": len(fp)}
    deep = sorted(countries.items(), key=lambda x: (-x[1]["distinct"], x[0]))
    return {
        "_meta": {
            "note": "محرك العمق: طبقات الإرث التاريخي لكل دولة اليوم عبر خرائط الأطلس، بتقاطع الحدود بالمساحة الجيوديسية. الإرث واقعة تحليلية لا دعوى حق.",
            "built_by": "scripts/build_depth.py بدوال scripts/build_transitions.py، من حدود Historical Basemaps (GPL-3) وNatural Earth (ملك عام)، والأسماء والمعرّفات من web/data/names/hb_names.json (ويكي بيانات، CC0)",
            "years": YEARS, "dominant_share": DOM, "keep_share": KEEP, "why": CFG["why"], "assumptions": CFG["assumptions"],
            "counts": {"countries": len(countries), "entities": len(entities), "most_layers": [deep[0][0], deep[0][1]["distinct"]] if deep else None},
        },
        "entities": entities,
        "index": {n: k for n, k in sorted(index.items()) if k in entities},
        "countries": countries,
    }


doc = main()
text = json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n"
f = ROOT / "web/data/depth.json"
c = doc["_meta"]["counts"]
summary = f"{c['countries']} دولة، {c['entities']} كياناً تاريخياً، أكثرها طبقات: {c['most_layers'][0]} ({c['most_layers'][1]})"
if CHECK:
    if not f.exists() or f.read_text(encoding="utf-8") != text:
        sys.exit("web/data/depth.json لا يطابق المصدر: شغّل python3 -I scripts/build_depth.py")
    print(f"محرك العمق: مطابق ({summary})")
else:
    f.write_text(text, encoding="utf-8")
    print(f"كُتب web/data/depth.json: {summary} ({len(text) // 1024} ك.ب)")
