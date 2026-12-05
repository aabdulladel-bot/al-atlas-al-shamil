# رادار الفراغ: يبني web/data/vacuum.json، لحظات انهيار الكيانات السياسية الكبرى ومن ملأ فراغها وبأي سرعة.
# لكل خريطتين متتاليتين: كل كيان سياسي كبير تفكّك أو ابتُلع أو زال (من لوحة التحولات، web/data/transitions)، ونوع انهياره،
# وورثته وأنصبتهم (وهل كانوا قائمين قبله أم قوى صاعدة)، ومتى جمع كيان واحد نصف أرضه من جديد.
# ومعه: نصيب أرض كل إقليم الذي انهار كيانه في كل نافذة، والإشارات التي سبقت الانهيارات في القراءة التكاملية
# (web/data/readings.json) مقارنةً بتكرارها في كل النوافذ: بذرة مؤشرات الإنذار لعدسة الاستشراف.
# لا رقم مكتوب يدوياً، والمعاملات والافتراضات معلنة في scripts/config/vacuum.json.
# الاستعمال: python3 -I scripts/build_vacuum.py [--check]
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from polity import is_political, key_of  # noqa: E402
from regions import REGIONS_BASE, region_of  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
W = ROOT / "web/data"
CHECK = "--check" in sys.argv
CFG = json.loads((ROOT / "scripts/config/vacuum.json").read_text(encoding="utf-8"))
READ = json.loads((W / "readings.json").read_text(encoding="utf-8"))
YEARS = ["-4000", "-1000", "-1", "700", "800", "900", "1000", "1200", "1279", "1600", "1800", "1914", "1945", "2010"]
MIN, LINK, REFILL = CFG["min_area_km2"], CFG["link_min"], CFG["refill_share"]
REGIONS = [r for r in READ["_meta"]["regions"] if r != "world"]


def jl(p):
    return json.loads((W / p).read_text(encoding="utf-8"))


TR = {}


def tr(a, b):
    k = f"{a}__{b}"
    if k not in TR:
        TR[k] = {e["name"]: e for e in jl(f"transitions/{k}.json")["from"]}
    return TR[k]


SL = {}


def slice_of(y):
    if y not in SL:
        SL[y] = {e["n"]: e for e in jl(f"stack/slice_{y}.json")["entities"]}
    return SL[y]


def ar_of(y, name):
    return slice_of(y).get(name, {}).get("ar")


def main():
    events, windows = [], {}
    for i in range(1, len(YEARS)):
        prev, stop = YEARS[i - 1], YEARS[i]
        T = tr(prev, stop)
        S0 = slice_of(prev)
        tot, col = Counter(), Counter()
        for name, e in T.items():
            if not is_political(name, prev):
                continue
            p = S0.get(name, {}).get("r")
            rg = region_of(*p) if p else None
            fate = e["fate"]["type"]
            if rg:
                tot[rg] += e["area_km2"]
            if fate not in CFG["collapse_fates"]:
                continue
            # الاستمرار تحت اسم آخر ليس انهياراً: إن ورث نصفَ الأرض فأكثر كيانٌ له هوية الكيان نفسها (المعرّف نفسه في
            # ويكي بيانات، كـ«United States of America» في 1800 و«United States» في 1914) فهو تغيّر في تسمية المصدر
            k0 = key_of(name)
            if any(sa >= REFILL and key_of(nm) == k0 for nm, sa, _ in e["links"]):
                continue
            if rg:
                col[rg] += e["area_km2"]
            if e["area_km2"] < MIN:
                continue
            heirs = []
            for nm, sa, sb in e["links"]:
                if sa < LINK:
                    continue
                heirs.append({"name": nm, "ar": ar_of(stop, nm), "share": sa, "existed": nm in S0, "political": is_political(nm, stop)})
            top = heirs[0] if heirs else None
            if fate == "vanished" or not top:
                typ = "vanished"
            elif fate == "absorbed" and top["share"] >= REFILL:
                typ = "absorbed_neighbor" if top["existed"] else "absorbed_new"
            else:
                typ = "split_heir" if top["share"] >= REFILL else "fragmented"
            # الامتلاء: أول خريطة لاحقة جمع فيها كيان واحد نصف أرض المنهار
            refill = None
            for L in YEARS[i:]:
                a = tr(prev, L).get(name)
                if not a or not a["links"]:
                    continue
                nm, sa, _ = max(a["links"], key=lambda x: x[1])
                if sa >= REFILL:
                    refill = {"at": L, "by": nm, "ar": ar_of(L, nm), "share": sa}
                    break
            # الإشارات: في النافذة التي سبقت الانهيار، وفي نافذة الانهيار نفسها، من القراءة التكاملية لإقليمه
            pre = READ["readings"].get(f"{rg}|{prev}", {}).get("nodes", {}) if rg else {}
            during = READ["readings"].get(f"{rg}|{stop}", {}).get("nodes", {}) if rg else {}
            events.append({
                "id": f"{prev}|{name}", "name": name, "ar": e.get("name_ar") or ar_of(prev, name), "key": key_of(name),
                "from": prev, "to": stop, "area": round(e["area_km2"]), "region": rg, "type": typ,
                "heirs": [[h["name"], h["ar"], round(h["share"], 3), h["existed"], h["political"]] for h in heirs[:6]],
                "refill": refill and {**refill, "share": round(refill["share"], 3)},
                "pre": pre, "during": during,
            })
        for rg in REGIONS:
            if tot[rg]:
                windows[f"{rg}|{stop}"] = {"collapsed_share": round(col[rg] / tot[rg], 3), "events": [ev["id"] for ev in events if ev["to"] == stop and ev["region"] == rg]}
        cw = sum(col.values()) / sum(tot.values()) if sum(tot.values()) else 0
        windows[f"world|{stop}"] = {"collapsed_share": round(cw, 3), "events": [ev["id"] for ev in events if ev["to"] == stop]}
    events.sort(key=lambda e: (YEARS.index(e["from"]), -e["area"], e["name"]))
    # ما سبق الانهيارات: نسبة الانهيارات التي سبقها اتجاه إشارة، مقابل نسبة الاتجاه نفسه في كل نوافذ الأقاليم المقيسة
    base = defaultdict(Counter)
    for k, r in READ["readings"].items():
        if k.startswith("world|"):
            continue
        for node, d in r.get("nodes", {}).items():
            base[node][d] += 1
    pre = defaultdict(Counter)
    for ev in events:
        if ev["type"] in ("fragmented", "split_heir", "absorbed_neighbor", "absorbed_new", "vanished"):
            for node, d in ev["pre"].items():
                pre[node][d] += 1
    precursors = []
    for node in sorted(pre):
        n = sum(pre[node].values())
        nb = sum(base[node].values())
        for d in (-1, 1):
            if not n or not nb:
                continue
            precursors.append({"node": node, "dir": d, "events": pre[node][d], "of": n,
                               "rate": round(pre[node][d] / n, 3), "base": round(base[node][d] / nb, 3), "base_of": nb})
    ty = Counter(e["type"] for e in events)
    return {
        "_meta": {
            "note": "رادار الفراغ: لحظات انهيار الكيانات السياسية الكبرى بين خرائط الأطلس، ومن ملأ فراغها، وبأي سرعة، وما سبقها من إشارات. قراءة آلية من لوحة التحولات والقراءة التكاملية، لا نص مولَّد ولا تنبؤ.",
            "built_by": "scripts/build_vacuum.py من web/data/transitions وweb/data/stack وweb/data/readings.json، وتصنيف الكيانات من web/data/names/defs (ويكي بيانات، CC0)",
            "types": CFG["types"], "why": CFG["why"], "assumptions": CFG["assumptions"],
            "min_area_km2": MIN, "refill_share": REFILL, "years": YEARS,
            "counts": {"events": len(events), **ty},
        },
        "events": events,
        "windows": windows,
        "precursors": precursors,
    }


doc = main()
text = json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n"
f = W / "vacuum.json"
c = doc["_meta"]["counts"]
summary = f"{c['events']} انهياراً: {c.get('fragmented', 0)} تفكّك بلا وارث، {c.get('split_heir', 0)} تفكّك بوارث، {c.get('absorbed_neighbor', 0)} ابتلاع جار، {c.get('absorbed_new', 0)} ابتلاع قوة صاعدة، {c.get('vanished', 0)} زوال"
if CHECK:
    if not f.exists() or f.read_text(encoding="utf-8") != text:
        sys.exit("web/data/vacuum.json لا يطابق المصدر: شغّل python3 -I scripts/build_vacuum.py")
    print(f"رادار الفراغ: مطابق ({summary})")
else:
    f.write_text(text, encoding="utf-8")
    print(f"كُتب web/data/vacuum.json: {summary} ({len(text) // 1024} ك.ب)")
