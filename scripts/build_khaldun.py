"""يبني web/data/khaldun.json: مؤشر الشروط الخلدونية لكل دولة اليوم، من مؤشرات المرصد.

- المدخل: web/data/observatory.json (يُبنى من ملفات خام مُتحقَّق من تجزئتها)، وscripts/config/khaldun.json.
- كل مؤشر يُرتَّب بين الدول برتبة مئينية، فلا تسيطر القيم الشاذة، والمتعادلون ينالون منتصف رتبتهم المشتركة.
- المؤشر المعدّل بالسكان يُحوَّل إلى معدل لكل ١٠٠٠٠٠ نسمة قبل الترتيب.
- درجة الشرط متوسط موزون لدرجات مؤشراته المتاحة (الوزن في الإعداد، والأصل 1)، وإن قُسّمت مؤشراته مجموعات
  جُمعت المجموعات حسابياً أو توافقياً بحسب "combine". المركّب يُحسب لدولة إن توفّرت لها min_conditions شروط على الأقل، وإلا يبقى null.
- الاستعمال: python3 -I scripts/build_khaldun.py [--check]
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CFG = ROOT / "scripts/config/khaldun.json"
OBS = ROOT / "web/data/observatory.json"
SUNAN = ROOT / "sunan/sunan.json"
OUT = ROOT / "web/data/khaldun.json"


def rank_scores(values, lower_is_better):
    """درجة 0..1 لكل دولة: رتبتها المئينية بين الدول، فالأفضل = 1 والأسوأ = 0.

    المتعادلون ينالون منتصف رتبتهم المشتركة: كل من لم يُسجَّل فيه قتيل ينال الدرجة نفسها، لكنها
    منتصف موقعهم لا القصوى، فلا يتساوى مئة بلد عند القمة ويضيع التمييز بينها بالمؤشرات الأخرى.
    الدولة الوحيدة في مؤشر تنال 1.
    """
    n = len(values)
    if n < 2:
        return {k: 1.0 for k in values}
    out = {}
    for k, v in values.items():
        better = sum(1 for x in values.values() if (x < v if lower_is_better else x > v))
        ties = sum(1 for x in values.values() if x == v) - 1
        out[k] = 1 - (better + ties / 2) / (n - 1)
    return out


def build():
    cfg = json.loads(CFG.read_text(encoding="utf-8"))
    obs = json.loads(OBS.read_text(encoding="utf-8"))
    sunan = json.loads(SUNAN.read_text(encoding="utf-8"))
    sun_items = sunan if isinstance(sunan, list) else sunan["sunan"]
    hyp = {x["id"]: x.get("hypothesis", "") for x in sun_items}
    ind_by_id = {i["id"]: i for i in obs["indicators"]}
    pop = {k: v["value"] for k, v in ind_by_id["population_2024"]["values"].items()} if "population_2024" in ind_by_id else {}

    cond_scores = {}  # الشرط -> {الدولة: درجة}
    group_scores = {}  # الشرط ذو المجموعات -> {الدولة: {المجموعة: درجة}}
    cond_meta = []
    for cond in cfg["conditions"]:
        if cond.get("scored") is False:
            # شرط معروض دون درجة: لا يدخل المركّب ولا يُعامَل كغائب
            cond_scores[cond["id"]] = {}
            cond_meta.append({
                "id": cond["id"], "name_ar": cond["name_ar"], "sunna": cond["sunna"],
                "hypothesis": hyp.get(cond["sunna"], ""), "proxy_note_ar": cond.get("proxy_note_ar", ""),
                "gap_ar": cond.get("gap_ar", ""), "scored": False,
                "indicators": [{"indicator": x["id"], "direction": x.get("direction")} for x in cond["indicators"]],
            })
            continue
        per_country = {}
        used = []
        for spec in cond["indicators"]:
            ind = ind_by_id.get(spec["id"])
            if ind is None:
                raise SystemExit(f"مؤشر غير موجود في المرصد: {spec['id']}")
            vals = {k: v["value"] for k, v in ind["values"].items()}
            if "per" in spec:
                # العدد / (السكان بالآلاف × ١٠٠٠) × ١٠٠٬٠٠٠ = العدد × ١٠٠ / السكان بالآلاف: معدل لكل ١٠٠٠٠٠ نسمة
                vals = {k: v * 100 / pop[k] for k, v in vals.items() if pop.get(k)}
            s = rank_scores(vals, spec["direction"] == "lower_is_better")
            used.append({"indicator": spec["id"], "per": spec.get("per"), "direction": spec["direction"], "countries": len(s)})
            w, g = spec.get("weight", 1), spec.get("group", "")
            if w != 1:
                used[-1]["weight"] = w
            if g:
                used[-1]["group"] = g
            for k, score in s.items():
                per_country.setdefault(k, {}).setdefault(g, []).append((score, w))
        # درجة كل مجموعة متوسط موزون لدرجات مؤشراتها المتاحة (الوزن الأصلي 1)، ثم تُجمع المجموعات:
        # متوسطاً حسابياً، أو توافقياً إن كان "combine": "harmonic" فيغلب الأسوأ منها
        def combine(groups):
            gs = [sum(a * w for a, w in v) / sum(w for _, w in v) for v in groups.values()]
            if cond.get("combine") == "harmonic":
                return 0.0 if min(gs) <= 0 else len(gs) / sum(1 / x for x in gs)
            return sum(gs) / len(gs)
        cond_scores[cond["id"]] = {k: combine(v) for k, v in per_country.items()}
        if len({g for v in per_country.values() for g in v}) > 1:
            group_scores[cond["id"]] = {k: {g: round(sum(a * w for a, w in x) / sum(w for _, w in x), 3) for g, x in v.items()} for k, v in per_country.items()}
        cond_meta.append({
            "id": cond["id"],
            "name_ar": cond["name_ar"],
            "sunna": cond["sunna"],
            "hypothesis": hyp.get(cond["sunna"], ""),
            "proxy_note_ar": cond.get("proxy_note_ar", ""),
            "gap_ar": cond.get("gap_ar", ""),
            "scored": True,
            "indicators": used,
            "combine": cond.get("combine", "mean"),
        })

    scored_ids = {c["id"] for c in cond_meta if c.get("scored")}
    countries = sorted({k for cid, m in cond_scores.items() if cid in scored_ids for k in m})
    out_countries = {}
    for k in countries:
        scores = {cid: round(m[k], 3) for cid, m in cond_scores.items() if cid in scored_ids and k in m}
        n = len(scores)
        comp = round(sum(scores.values()) / n, 3) if n >= cfg["min_conditions"] else None
        out_countries[k] = {"conditions": scores, "available": n, "composite": comp}
        groups = {cid: m[k] for cid, m in group_scores.items() if k in m}
        if groups:
            out_countries[k]["groups"] = groups
    return json.dumps({
        "_meta": {
            "note": cfg["_note"],
            "min_conditions": cfg["min_conditions"],
            "total_conditions": len(scored_ids),
        },
        "conditions": cond_meta,
        "countries": out_countries,
    }, ensure_ascii=False, indent=2) + "\n"


if __name__ == "__main__":
    text = build()
    if "--check" in sys.argv:
        cur = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if cur != text:
            raise SystemExit("web/data/khaldun.json لا يطابق مولّده: شغّل npm run build:khaldun")
        print("الشروط الخلدونية: مطابقة")
    else:
        OUT.write_text(text, encoding="utf-8")
        d = json.loads(text)
        complete = sum(1 for v in d["countries"].values() if v["composite"] is not None)
        print(f"الشروط الخلدونية: {len(d['countries'])} دولة بدرجة جزئية، منها {complete} بمركّب كامل")
