# عدسة الاستشراف: يبني web/data/foresight.json، قراءة استشرافية لكل دولة اليوم تجمع أدوات الأطلس كلها.
# لكل دولة: موقعها على مصفوفة السيناريوهات الأربعة (analysis/foresight/scenarios.json) من مؤشر الشروط الخلدونية، بمكوّناته،
# واتجاه سكانها في العقدين الماضيين وإسقاط الأمم المتحدة إلى 2050 (WPP 2024)، واتجاه دخل الفرد (Maddison)،
# وإشارات الإنذار: ما يحضر اليوم من إشارات سبقت الانهيارات التاريخية (رادار الفراغ) ونسبتها،
# والمسارات المشروطة في عقل الأطلس، والسياق الاستراتيجي من محرك العمق وسجل العُقد.
# كل رقم من ملف مرخّص بالحساب، وكل جملة من قالب، ولا تنبؤ: «إن استمر» شرط، والموقع رتبة بين الدول.
# الاستعمال: python3 -I scripts/build_foresight.py [--check]
import csv
import gzip
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
W = ROOT / "web/data"
CHECK = "--check" in sys.argv
CFG = json.loads((ROOT / "scripts/config/foresight.json").read_text(encoding="utf-8"))
SC = json.loads((ROOT / "analysis/foresight/scenarios.json").read_text(encoding="utf-8"))
RCFG = json.loads((ROOT / "scripts/config/readings.json").read_text(encoding="utf-8"))
T = RCFG["thresholds"]


def jl(p):
    return json.loads((W / p).read_text(encoding="utf-8"))


KH = jl("khaldun.json")["countries"]
OBS = {i["id"]: i["values"] for i in jl("observatory.json")["indicators"]}
MIND = jl("mind.json")
VAC = jl("vacuum.json")
DEPTH = jl("depth.json")
KNOTS = jl("knots.json")
GDP = jl("econ/gdppc_countries.json")["countries"]
NODE = {n["id"]: n for n in MIND["nodes"]}
EDGE = {e["id"]: e for e in MIND["edges"]}

# الاسم في خريطة اليوم ← رمز ISO3 من ملف Natural Earth الخام نفسه (القاعدة نفسها في scripts/build_observatory.py)
NE = json.loads((ROOT / "data/raw/naturalearth/ne_50m_admin_0_countries.geojson").read_text(encoding="utf-8"))
ISO = {f["properties"]["NAME"]: f["properties"]["ADM0_A3"] for f in NE["features"] if f["properties"].get("NAME") and f["properties"].get("ADM0_A3")}
AR = {f["properties"]["NAME"]: f["properties"].get("NAME_AR") for f in NE["features"]}
# رمز السكان في الأمم المتحدة حين يخالف ADM0_A3 في Natural Earth: فلسطين PSX/PSE، وجنوب السودان SDS/SSD، والصحراء الغربية
# SAH/ESH من ISO_A3_EH؛ وكوسوفو بلا رمز ISO فرمزها في التوقعات السكانية XKX. بلا هذا تبقى بلا سكان ولا عمر وسيط
_ADM = {f["properties"].get("ADM0_A3") for f in NE["features"]}
WPP_ISO = {f["properties"]["NAME"]: f["properties"]["ISO_A3_EH"] for f in NE["features"]  # لا رمز بلدٍ آخر: جزر أشمور ISO_A3_EH عندها AUS
           if f["properties"].get("ISO_A3_EH", "-99") not in ("-99", f["properties"].get("ADM0_A3")) and f["properties"]["ISO_A3_EH"] not in _ADM}
WPP_ISO["Kosovo"] = "XKX"

YS = {y for pair in CFG["wpp"].values() for y in pair}
WPP = {}
with gzip.open(ROOT / "data/raw/un-wpp/WPP2024_Demographic_Indicators_Medium.csv.gz", "rt", encoding="utf-8-sig") as fh:
    for r in csv.DictReader(fh):
        if r["LocTypeName"] != "Country/Area" or not r["ISO3_code"] or int(r["Time"]) not in YS:
            continue
        WPP.setdefault(r["ISO3_code"], {})[int(r["Time"])] = {
            "pop": float(r["TPopulation1July"]) * 1000, "median_age": float(r["MedianAgePop"]), "tfr": float(r["TFR"]), "imr": float(r["IMR"])}


def pc_century_from(a, b, dt):
    return (math.exp(math.log(b / a) * 100 / dt) - 1) * 100


def direction(v, band):
    return 1 if v > band else -1 if v < -band else 0


def axis(c, key):
    conds = KH.get(c, {}).get("conditions", {})
    vals = [conds[k] for k in CFG["axes"][key]["conditions"] if k in conds]
    return round(sum(vals) / len(vals), 3) if vals else None


def wilson(k, n, z):
    """فاصل ثقة ويلسون لنسبة k من n."""
    if not n:
        return None, None
    p = k / n
    d = 1 + z * z / n
    mid = (p + z * z / (2 * n)) / d
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return round(max(0.0, mid - half), 3), round(min(1.0, mid + half), 3)


def ov(ind, c):
    v = OBS.get(ind, {}).get(c)
    return v["value"] if v else None


def why_of(c):
    """لماذا هذا الموقع: درجة كل مكوّن على المحورين، والقيم الخام التي بُني منها (من المرصد)."""
    k = KH.get(c, {})
    conds, groups = k.get("conditions", {}), k.get("groups", {}).get("cond_security", {})
    pop = ov("population_2024", c)
    tv = ov("trade_volume_latest", c)
    state = [
        {"id": "armed", "ar": "النزاع المسلح", "score": groups.get("armed"),
         "facts": [["سنوات نزاع على أرضها 2016–2025", ov("conflict_years_2016_2025", c)], ["قتلى المعارك", ov("battle_deaths_2016_2025", c)], ["قتلى العنف الأحادي", ov("onesided_deaths_2016_2025", c)]]},
        {"id": "crime", "ar": "القتل العمد", "score": groups.get("crime"),
         "facts": [["لكل 100 ألف نسمة", ov("homicide_latest", c)]]},
    ]
    exch = [
        {"id": "trade", "ar": "التجارة", "score": conds.get("cond_trade"),
         "facts": [["مليار دولار بأسعار ثابتة", tv], ["دولار للفرد", round(tv * 1e9 / (pop * 1000)) if tv is not None and pop else None]]},
        {"id": "knowledge", "ar": "المعرفة", "score": conds.get("cond_knowledge"),
         "facts": [["٪ من السكان يستعملون الإنترنت", ov("internet_latest", c)], ["٪ من البالغين يلمّون بالقراءة", ov("literacy_latest", c)]]},
    ]
    return {"u_state": state, "u_exchange": exch}


def move_of(state, exch, why):
    """أقرب ما يغيّر موقع البلد: المحور الأقرب إلى الحد، والمكوّن الأضعف فيه: هو أول ما يُنزله إن كان فوق الحد، وأكثر ما يبقيه تحته إن كان دونه."""
    cand = [(abs(v - CFG["split"]), a, v) for a, v in (("u_state", state), ("u_exchange", exch)) if v is not None]
    if not cand:
        return None
    dist, a, v = min(cand)
    parts = [p for p in why[a] if p["score"] is not None]
    if not parts:
        return None
    above = v >= CFG["split"]
    part = min(parts, key=lambda p: p["score"])
    return {"axis": a, "dist": round(dist, 3), "above": above, "part": part["id"], "part_ar": part["ar"], "part_score": part["score"]}


def heritage_top(c, dp):
    """أبرز طبقتين سياسيتين في إرث أرضه غير الدولة نفسها: بعدد الخرائط ثم بأقصى نصيب (ترتيب سجل العمق)."""
    ents = DEPTH["entities"]
    own = {c, dp.get("ar")}
    out = []
    for k, n, share, a, b in dp.get("heritage", []):
        e = ents.get(k) or {}
        if not e.get("political") or e.get("en") in own or e.get("ar") in own:
            continue
        out.append({"key": k, "ar": e.get("ar") or e.get("en") or k, "maps": n, "from": a, "to": b})
        if len(out) == 2:
            break
    return out


def check_plausibility(countries):
    bad = []
    for it in CFG["plausibility"]["items"]:
        r = countries.get(it["country"])
        v = r["axes"][it["axis"]] if r else None
        ok = v is not None and (v >= it["value"] if it["op"] == ">=" else v < it["value"])
        if not ok:
            bad.append(f"{it['country']} {it['axis']}={v} يخالف {it['op']} {it['value']}")
    if bad:
        sys.exit("حواجز المعقولية في عدسة الاستشراف لم تُجتز، فالمنهج يُراجَع:\n" + "\n".join(bad))
    return len(CFG["plausibility"]["items"])


def scenario_of(state, exch):
    if state is None or exch is None:
        return None
    ps = "held" if state >= CFG["split"] else "eroded"
    pe = "connected" if exch >= CFG["split"] else "fragmented"
    return next(s for s in SC["scenarios"] if s["poles"] == {"u_state": ps, "u_exchange": pe})


def chains_from(dirs):
    # المسارات المشروطة: ما يفترضه عقل الأطلس إن استمر اتجاه حاضر، الحواف المباشرة أولاً ثم السلاسل،
    # والاتجاه يُنقل عبر الإشارات، والقوة تقدير الحافة أو أضعف حلقات السلسلة
    out = []
    for e in MIND["edges"]:
        d = dirs.get(e["from"])
        if d:
            out.append({"nodes": [e["from"], e["to"]], "start_dir": d, "end_dir": d * (1 if e["sign"] == "+" else -1),
                        "strength": e["assessment"]["likelihood_ar"], "rank": e["assessment"]["rank"], "sunna": e["sunna"]})
    for ch in MIND["chains"]:
        d = dirs.get(ch["nodes"][0])
        if d:
            out.append({"nodes": ch["nodes"], "start_dir": d, "end_dir": d * (1 if ch["sign"] == "+" else -1),
                        "strength": ch["strength_ar"], "rank": ch["rank"], "weakest": ch["weakest"]})
    out.sort(key=lambda x: (-x["rank"], len(x["nodes"]), x["nodes"]))
    # أقوى مسار من كل متغير بدأ اتجاهه أولاً، ثم يُكمل بالأقوى: فلا تحتكر المسارات إشارة واحدة
    starts, first = set(), []
    for x in out:
        if x["nodes"][0] not in starts:
            starts.add(x["nodes"][0])
            first.append(x)
    out = first + [x for x in out if x not in first]
    seen, res = set(), []
    for x in out:
        k = (x["nodes"][0], x["nodes"][-1])
        if k in seen:
            continue
        seen.add(k)
        res.append(x)
        if len(res) == CFG["chains_per_country"]:
            break
    return res


PRE = {(p["node"], p["dir"]): p for p in VAC["precursors"]}


def build_country(c):
    iso = ISO.get(c)
    dp = DEPTH["countries"].get(c, {})
    state, exch = axis(c, "u_state"), axis(c, "u_exchange")
    sc = scenario_of(state, exch)
    edge = [k for k, v in (("u_state", state), ("u_exchange", exch)) if v is not None and abs(v - CFG["split"]) < CFG["edge_band"]]
    sig, dirs = {}, {}
    w = WPP.get(iso) or WPP.get(WPP_ISO.get(c))
    if w:
        a, b = CFG["wpp"]["recent"]
        c0, c1 = CFG["wpp"]["projected"]
        if a in w and b in w and c1 in w:
            g1 = pc_century_from(w[a]["pop"], w[b]["pop"], b - a)
            g2 = pc_century_from(w[c0]["pop"], w[c1]["pop"], c1 - c0)
            annual = lambda x0, x1, dt: (math.exp(math.log(x1 / x0) / dt) - 1) * 100
            sig["pop"] = {"pop": round(w[b]["pop"]), "pop_2050": round(w[c1]["pop"]), "annual_recent": round(annual(w[a]["pop"], w[b]["pop"], b - a), 2),
                          "annual_projected": round(annual(w[c0]["pop"], w[c1]["pop"], c1 - c0), 2),
                          "dir_recent": direction(g1, T["pop_pc_century"]), "dir_projected": direction(g2, T["pop_pc_century"]),
                          "median_age": w[b]["median_age"], "median_age_2050": w[c1]["median_age"], "tfr": w[b]["tfr"], "imr": w[b]["imr"], "imr_2004": w[a]["imr"],
                          "source": "UN World Population Prospects 2024، المتغير المتوسط (CC BY 3.0 IGO)"}
            dirs["umran"] = sig["pop"]["dir_projected"] or sig["pop"]["dir_recent"]
    gs = GDP.get(c)
    if gs:
        ly, lv = gs[-1]
        base = [p for p in gs if p[0] <= ly - CFG["gdppc_years"]]
        if base:
            y0, v0 = base[-1]
            g = pc_century_from(v0, lv, ly - y0)
            sig["gdppc"] = {"from": y0, "to": ly, "value": lv, "annual": round((math.exp(math.log(lv / v0) / (ly - y0)) - 1) * 100, 2), "dir": direction(g, T["gdppc_pc_century"]),
                            "source": "Maddison Project 2023 عبر OWID (CC BY 4.0)"}
            dirs["markets"] = sig["gdppc"]["dir"]
    if state is not None:
        dirs["state"] = 1 if state >= CFG["split"] else -1
    # إشارات الإنذار: ما يحضر اليوم من إشارات سبقت الانهيارات التاريخية، بنسبتها في الانهيارات وفي كل النوافذ
    warn = []
    for node, d in sorted(dirs.items()):
        if node == "state":
            continue  # مستوى الأمن اليوم لا يُقارن باتجاه استمرار الكيانات في الماضي
        p = PRE.get((node, d))
        if p and p["of"] and p["base"] and p["rate"] >= p["base"] * CFG["warn"]["lift"]:
            lo, hi = wilson(p["events"], p["of"], CFG["warn"]["z"])
            warn.append({"node": node, "dir": d, "events": p["events"], "of": p["of"], "rate": p["rate"], "base": p["base"], "base_of": p.get("base_of"),
                         "ci": [lo, hi], "distinct": lo is not None and lo > p["base"]})
    # السياق: العمق والعُقد والفراغ على أرضها
    her = {h[0] for h in dp.get("heritage", [])}
    vac = sorted((e for e in VAC["events"] if e["key"] in her), key=lambda e: int(e["from"]) if e["from"].lstrip("-").isdigit() else 0)
    kar = {k["id"]: k["ar"] for k in KNOTS["knots"]}
    knots = [[k, kar.get(k, k)] for k in KNOTS["held"].get("modern", {}).get(c, [])]
    why = why_of(c)
    out = {
        # الاسم العربي من سجل العمق (حدود اليوم بالتعديلات التحريرية المعلنة في scripts/config/label_overrides.json) كبقية الأطلس
        "ar": dp.get("ar") or AR.get(c) or c, "iso3": iso,
        "axes": {"u_state": state, "u_exchange": exch}, "scenario": sc["id"] if sc else None, "edge": edge,
        "why": why, "move": move_of(state, exch, why) if sc else None,
        "signals": sig, "dirs": dirs, "warnings": warn,
        # المسارات من المتغيرات ذات الاتجاه وحدها: قوة الدولة هنا مستوى أمن لا اتجاه، فلا يبدأ منها مسار
        "paths": chains_from({k: v for k, v in dirs.items() if k != "state"}),
        "context": {"layers": dp.get("distinct"), "heritage_top": heritage_top(c, dp), "circles": [x[0] for x in dp.get("circles", [])[:3]], "knots": knots,
                    "collapses": len(vac), "last_collapse": ({k: vac[-1][k] for k in ("ar", "name", "from", "to", "type")} | {"refill": vac[-1]["refill"]}) if vac else None},
    }
    out["bluf"] = bluf(c, out, sc)
    return out


POLE = {"held": "تحفظ الأمن", "eroded": "يتآكل أمنها", "connected": "متصل", "fragmented": "متفكك"}
AXIS = {"u_state": "محور الدولة", "u_exchange": "محور التبادل"}
DIRN = {1: "ارتفاع", -1: "تراجع"}


def bluf(c, r, sc):
    lines = []
    name = r["ar"]
    if sc:
        edge = f"، وهو قريب من الحد على {' و'.join(AXIS[a] for a in r['edge'])}" if r["edge"] else ""
        lines.append(f"أقرب السيناريوهات الأربعة إلى {name} اليوم: «{sc['name']}» (الدولة {POLE[sc['poles']['u_state']]}، والتبادل {POLE[sc['poles']['u_exchange']]}){edge}. الموقع رتبة بين دول اليوم لا مستوى مطلق.")
    else:
        lines.append(f"لا يكفي ما في المؤشرات لوضع {name} على مصفوفة السيناريوهات: أحد المحورين بلا قياس.")
    p = r["signals"].get("pop")
    if p:
        lines.append(f"سكانها نحو {p['pop'] / 1e6:.1f} مليون، بنمو {p['annual_recent']:+.2f}٪ سنوياً في العقدين الماضيين، وإسقاط الأمم المتحدة إلى 2050: {p['annual_projected']:+.2f}٪ سنوياً (نحو {p['pop_2050'] / 1e6:.1f} مليون)، والعمر الوسيط من {p['median_age']:.0f} إلى {p['median_age_2050']:.0f} سنة.")
    g = r["signals"].get("gdppc")
    if g:
        lines.append(f"ودخل الفرد {g['annual']:+.2f}٪ سنوياً بين {g['from']} و{g['to']} (Maddison).")
    hot = [w for w in r["warnings"] if w["distinct"]]
    if hot:
        w = max(hot, key=lambda x: x["rate"] / x["base"])
        lines.append(f"من إشاراتها اليوم ما سبق انهيارات تاريخية أكثر من غيره: {DIRN[w['dir']]} {NODE[w['node']]['ar']} سبق {round(w['rate'] * 100)}٪ من الانهيارات الكبرى بين خرائط الأطلس، مقابل {round(w['base'] * 100)}٪ من كل النوافذ ({w['events']} من {w['of']}). قياس من أقاليم الماضي، لا تنبؤ.")
    m = r.get("move")
    if m:
        side = "وأضعف مكوّناتها فيه" if m["above"] else "وأكثر ما يبقيها تحت الحد"
        lines.append(f"أقرب ما يغيّر موقعها {AXIS[m['axis']]} (على بعد {m['dist']:.2f} من الحد)، {side}: {m['part_ar']} (درجته {m['part_score']:.2f}).")
    return lines


def main():
    countries = {c: build_country(c) for c in sorted(DEPTH["countries"])}
    anchors = check_plausibility(countries)
    placed = sum(1 for v in countries.values() if v["scenario"])
    from collections import Counter
    by = Counter(v["scenario"] for v in countries.values() if v["scenario"])
    return {
        "_meta": {
            "note": "عدسة الاستشراف: موقع كل دولة اليوم على مصفوفة السيناريوهات الأربعة، واتجاهاتها، وإشارات الإنذار من تاريخ الأطلس، والمسارات المشروطة في عقله، والسياق الاستراتيجي. تحليل لا نبوءة.",
            "built_by": "scripts/build_foresight.py من web/data/khaldun.json وobservatory.json وUN WPP 2024 وMaddison 2023 وweb/data/mind.json وvacuum.json وdepth.json وknots.json، والسيناريوهات من analysis/foresight/scenarios.json",
            "scenarios": [{"id": s["id"], "name": s["name"], "poles": s["poles"], "narrative": s["narrative"]} for s in SC["scenarios"]],
            "uncertainties": [{"id": u["id"], "name": u["name"], "poles": u["poles"]} for u in SC["uncertainties"]],
            "signposts": SC["signposts"], "axes": CFG["axes"], "split": CFG["split"], "edge_band": CFG["edge_band"],
            "assumptions": CFG["assumptions"], "not_prophecy": True,
            "experimental": {**CFG["experimental"], "backtest": json.loads((ROOT / "analysis/backtest/summary.json").read_text(encoding="utf-8"))["note"]}, "warn": CFG["warn"],
            "plausibility": {"why": CFG["plausibility"]["why"], "items": CFG["plausibility"]["items"], "passed": anchors},
            "counts": {"countries": len(countries), "placed": placed, **by},
        },
        "countries": countries,
    }


doc = main()
text = json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n"
f = W / "foresight.json"
c = doc["_meta"]["counts"]
summary = f"{c['countries']} دولة، منها {c['placed']} على المصفوفة: " + "، ".join(f"{s['name']} {c.get(s['id'], 0)}" for s in SC["scenarios"])
if CHECK:
    if not f.exists() or f.read_text(encoding="utf-8") != text:
        sys.exit("web/data/foresight.json لا يطابق المصدر: شغّل python3 -I scripts/build_foresight.py")
    print(f"عدسة الاستشراف: مطابقة ({summary})")
else:
    f.write_text(text, encoding="utf-8")
    print(f"كُتب web/data/foresight.json: {summary} ({len(text) // 1024} ك.ب)")
