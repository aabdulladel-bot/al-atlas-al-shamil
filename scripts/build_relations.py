"""مختبر العلاقات: يبني web/data/relations/ لقراءة العلاقة بين أي دولتين من دول اليوم.

- index.json: لكل دولة اسمها العربي ورمزها وموجز أرقامها، وأقسام السلع، والمنهج.
- treaties.json: المعاهدات (ويكي بيانات): الاسم والسنة وعدد الأطراف.
- c/<ISO3>.json لكل دولة: تجارتها مع كل شريك (BACI)، ونقطتها المثالية في الجمعية العامة عبر السنين (Voeten)،
  ومعاهداتها، وقرارات مجلس الأمن التي تخصها.
الواجهة تجمع ملفي الدولتين، فلا يُبنى ملف لكل زوج. كل رقم من ملف خام مُتحقَّق من تجزئته في المانيفست.
الاستعمال: python3 -I scripts/build_relations.py [--check]
"""
import csv
import gzip
import hashlib
import io
import json
import sys
from collections import defaultdict
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web/data/relations"
CFG = json.loads((ROOT / "scripts/config/relations.json").read_text(encoding="utf-8"))
CHECK = "--check" in sys.argv
MAN = json.loads((ROOT / "sources/manifest.json").read_text(encoding="utf-8"))
MAN = {e["id"]: e for e in (MAN if isinstance(MAN, list) else MAN["sources"])}


def raw(source_id, path):
    f = next(x for x in MAN[source_id]["files"] if x["file"] == path)
    b = (ROOT / path).read_bytes()
    if hashlib.sha256(b).hexdigest() != f["sha256"]:
        sys.exit(f"تجزئة {path} لا تطابق المانيفست")
    return b


# دول اليوم: الاسم في خريطة الأطلس، والعربي (بالتعديلات التحريرية المعلنة كبقية الأطلس)، ورموز ISO3
NE = json.loads((ROOT / "data/raw/naturalearth/ne_50m_admin_0_countries.geojson").read_text(encoding="utf-8"))["features"]
OVER = json.loads((ROOT / "scripts/config/label_overrides.json").read_text(encoding="utf-8"))["overrides"]
DEPTH = json.loads((ROOT / "web/data/depth.json").read_text(encoding="utf-8"))["countries"]
COUNTRIES, BY_ISO, UPPER = {}, {}, {}
for f in NE:
    p = f["properties"]
    n = p["NAME"]
    iso = next((c for c in (p.get("ISO_A3_EH"), p.get("ISO_A3"), p.get("ADM0_A3")) if c and c != "-99"), None)
    if not iso:
        continue
    # المعرّف في الأطلس ADM0_A3 (فريد لكل مضلع)، والمطابقة مع المصادر برمز ISO3؛ وإن تشارك إقليمٌ ودولتُه الرمزَ فهو للدولة
    COUNTRIES[n] = {"id": p["ADM0_A3"], "iso3": iso, "ar": (DEPTH.get(n) or {}).get("ar") or OVER.get(n, {}).get("ar") or p.get("NAME_AR") or n}
    sovereign = p.get("ADMIN") == p.get("SOVEREIGNT")
    for code in (iso, p.get("ADM0_A3")):
        if code and (code not in BY_ISO or sovereign):
            BY_ISO[code] = n
    for k in ("NAME", "NAME_LONG", "ADMIN", "FORMAL_EN", "NAME_EN"):
        if p.get(k):
            UPPER.setdefault(str(p[k]).upper(), n)
for k, v in CFG["unsc_aliases"].items():
    UPPER[k] = v
for k, v in CFG.get("code_aliases", {}).items():
    BY_ISO[k] = BY_ISO.get(v)


def trade():
    codes = {r["country_code"]: r["country_iso3"] for r in csv.DictReader(io.StringIO(raw("cepii-baci-hs22", "data/raw/cepii-baci/country_codes_V202601.csv").decode("utf-8")))}
    text = gzip.decompress(raw("cepii-baci-hs22", "data/raw/cepii-baci/baci_hs22_pairs.csv.gz")).decode("utf-8")
    ys = CFG["trade_years"]
    flows = defaultdict(lambda: defaultdict(lambda: [0, 0, 0, 0]))   # البلد ← الشريك ← [صادرات ي0، صادرات ي1، واردات ي0، واردات ي1]
    chap = defaultdict(lambda: defaultdict(lambda: {"x": [], "m": []}))
    unmatched = set()
    for r in csv.DictReader(io.StringIO(text)):
        a, b = BY_ISO.get(codes.get(r["exporter"])), BY_ISO.get(codes.get(r["importer"]))
        if not a or not b:
            unmatched.update(c for c, n in ((codes.get(r["exporter"]), a), (codes.get(r["importer"]), b)) if not n and c)
            continue
        v = float(r["value_kusd"])
        if r["kind"] == "total" and r["year"] in ys:
            k = ys.index(r["year"])
            flows[a][b][k] += v
            flows[b][a][2 + k] += v
        elif r["kind"] == "chapter":
            chap[a][b]["x"].append([r["chapter"], round(v)])
            chap[b][a]["m"].append([r["chapter"], round(v)])
    return flows, chap, sorted(unmatched)


def history():
    """تاريخ التجارة 1995–2024 (BACI HS92): لكل دولة صادراتها إلى كل شريك في كل سنة، بملايين الدولارات (عدد صحيح)."""
    codes = {r["country_code"]: r["country_iso3"] for r in csv.DictReader(io.StringIO(raw("cepii-baci-hs22", "data/raw/cepii-baci/country_codes_V202601.csv").decode("utf-8")))}
    text = gzip.decompress(raw("cepii-baci-hs92-history", "data/raw/cepii-baci/baci_hs92_history.csv.gz")).decode("utf-8")
    years = list(range(1995, 2025))
    ex = defaultdict(lambda: defaultdict(lambda: [0] * len(years)))  # المصدِّر ← المستورِد ← سلسلة
    for r in csv.DictReader(io.StringIO(text)):
        a, b = BY_ISO.get(codes.get(r["exporter"])), BY_ISO.get(codes.get(r["importer"]))
        y = int(r["year"])
        if a and b and 1995 <= y <= 2024:
            ex[a][b][y - 1995] += float(r["value_kusd"]) / 1000
    out = {}
    for a, parts in ex.items():
        tot_x = [0.0] * len(years)
        for b, ser in parts.items():
            for i, v in enumerate(ser):
                tot_x[i] += v
        out[a] = {"x": {COUNTRIES[b]["id"]: [round(v) for v in ser] for b, ser in parts.items() if max(ser) >= 1}, "tx": [round(v) for v in tot_x]}
    imp = defaultdict(lambda: [0.0] * len(years))
    for a, parts in ex.items():
        for b, ser in parts.items():
            for i, v in enumerate(ser):
                imp[b][i] += v
    for b, ser in imp.items():
        out.setdefault(b, {"x": {}, "tx": [0] * len(years)})["tm"] = [round(v) for v in ser]
    return years, out


def unga():
    rows = csv.DictReader(io.StringIO(raw("unga-ideal-points-voeten", "data/raw/unga-voeten/IdealpointestimatesFP_2026FP.csv").decode("utf-8")))
    out = defaultdict(list)
    for r in rows:
        n = BY_ISO.get(r["iso3c"])
        if n and int(r["year"]) >= CFG["unga_from"]:
            out[n].append([int(r["year"]), round(float(r["IdealPointFP"]), 3)])
    return {n: sorted(v) for n, v in out.items()}


def treaties():
    rows = list(csv.DictReader(io.StringIO(raw("wikidata-treaties", "data/raw/wikidata/treaties.csv").decode("utf-8"))))
    T, by = {}, defaultdict(set)
    # «دولة المعاهدة» (P17) كثيراً ما تكون مكان التوقيع أو جهة الإيداع لا طرفاً (الولايات المتحدة في معاهدة حظر الأسلحة النووية)،
    # فلا تُعدّ طرفاً إن سجّل العنصر دولتين فأكثر موقّعتين أو مشاركتين؛ إلا روسيا حيث الطرف المسجّل الاتحاد السوفييتي
    named, sov = defaultdict(set), set()
    for r in rows:
        if r["role"] != "country":
            named[r["t"]].add(BY_ISO.get(r["iso"]))
            if r["iso"] == "SUN":
                sov.add(r["t"])
    dropped = 0
    for r in rows:
        q = r["t"].rsplit("/", 1)[-1]
        n = BY_ISO.get(r["iso"])
        if r["role"] == "country" and n and n not in named[r["t"]] and len(named[r["t"]] - {None}) >= 2 and not (r["iso"] == "RUS" and r["t"] in sov):
            dropped += 1
            continue
        t = T.setdefault(q, {"en": r["tEn"] or q, "ar": r["tAr"] or None, "y": int(r["date"][:4]) if r["date"][:4].lstrip("-").isdigit() else None, "parties": set()})
        if n:
            t["parties"].add(n)
            by[n].add(q)
    print(f"معاهدات: استُبعدت {dropped} صلة «دولة المعاهدة» لا سند لكونها طرفاً")
    return T, by


def unsc():
    wb = openpyxl.load_workbook(io.BytesIO(raw("unsc-resolutions-agenda", "data/raw/unsc-agenda/unsc_res_agenda.xlsx")), read_only=True)
    rows = list(wb.worksheets[0].iter_rows(values_only=True))
    head = rows[0]
    by, miss = defaultdict(list), defaultdict(int)
    for r in rows[1:]:
        d = dict(zip(head, r))
        terms = [t.strip().upper() for t in (d.get("browse_subjects") or "").split(";;") if t.strip()]
        # بند جدول الأعمال قد يجمع دولتين («Israel/Syria»، «Iraq/Kuwait»)
        terms += [x.strip() for x in str(d.get("agenda_item_manual") or "").upper().split("/")]
        hit = set()
        for t in terms:
            base = t.replace(" SITUATION", "").replace("--", " ").strip()
            for cand in (t, base):
                if cand in UPPER:
                    if UPPER[cand]:
                        hit.add(UPPER[cand])
                    break
        y = d["date"].year if d.get("date") else None
        sym = str(d["symbol"]).replace(" (", "(")
        for n in hit:
            if n in COUNTRIES:
                by[n].append([sym, y, d.get("agenda_item_manual") or d.get("agenda_item1") or ""])
        if not hit:
            miss[str(d.get("agenda_item_manual"))] += 1
    for n in by:
        by[n].sort(key=lambda x: (-(x[1] or 0), x[0]))
    return by, len(rows) - 1, sorted(miss.items(), key=lambda x: -x[1])[:15]


def main():
    flows, chap, t_unmatched = trade()
    hy, hist = history()
    ung = unga()
    T, tby = treaties()
    sc, sc_total, sc_miss = unsc()
    files = {}
    index = {}
    for n, c in sorted(COUNTRIES.items()):
        tr = flows.get(n, {})
        partners = {}
        for p, v in sorted(tr.items(), key=lambda x: -(x[1][1] + x[1][3])):
            ch = chap.get(n, {}).get(p, {"x": [], "m": []})
            partners[COUNTRIES[p]["id"]] = [round(x) for x in v] + [sorted(ch["x"], key=lambda x: -x[1])[:5], sorted(ch["m"], key=lambda x: -x[1])[:5]]
        tot = [round(sum(v[i] for v in tr.values())) for i in range(4)]
        doc = {"name": n, "id": c["id"], "iso3": c["iso3"], "ar": c["ar"], "trade": {"years": CFG["trade_years"], "total": tot, "partners": partners},
               "unga": ung.get(n, []), "treaties": sorted(tby.get(n, ())), "unsc": sc.get(n, []),
               "hist": hist.get(n) and {"from": hy[0], "x": hist[n]["x"], "tx": hist[n]["tx"], "tm": hist[n].get("tm", [0] * len(hy))}}
        files[f"c/{c['id']}.json"] = doc
        index[n] = {"id": c["id"], "iso3": c["iso3"], "ar": c["ar"], "trade": tot[1] + tot[3], "unga": (ung.get(n) or [[None, None]])[-1], "treaties": len(tby.get(n, ())), "unsc": len(sc.get(n, []))}
    files["treaties.json"] = {q: [t["ar"] or t["en"], t["en"], t["y"], len(t["parties"]), sorted(COUNTRIES[p]["id"] for p in t["parties"]) if len(t["parties"]) <= 6 else None] for q, t in sorted(T.items())}
    sections = CFG["hs_sections"]
    files["index.json"] = {
        "_meta": {
            "note": "مختبر العلاقات: قراءة العلاقة بين أي دولتين من دول اليوم: التجارة، والتصويت في الجمعية العامة، والمعاهدات، وقرارات مجلس الأمن، مع الإرث والعُقد والاستشراف من بقية الأطلس.",
            "built_by": "scripts/build_relations.py من BACI (CEPII، Etalab 2.0) وتقديرات Voeten للجمعية العامة (CC0) وقرارات مجلس الأمن (Harvard Dataverse، CC0) والمعاهدات (ويكي بيانات، CC0)",
            "assumptions": CFG["assumptions"], "trade_years": CFG["trade_years"], "history_years": [1995, 2024], "unga_from": CFG["unga_from"],
            "sections": sections, "chapter_ar": CFG["chapter_ar"], "chapter_en": CFG["chapter_en"], "sections_en": CFG["hs_sections_en"], "angles": CFG["angles"],
            "sources": {k: {"attribution": MAN[k]["attribution"], "license": MAN[k]["license"]} for k in ("cepii-baci-hs22", "cepii-baci-hs92-history", "unga-ideal-points-voeten", "unsc-resolutions-agenda", "wikidata-treaties")},
            "counts": {"countries": len(index), "treaties": len(T), "unsc": sc_total, "unsc_matched": len({r[0] for v in sc.values() for r in v}), "with_unga": sum(1 for v in index.values() if v["unga"][0])},
        },
        "countries": index,
    }
    return files, t_unmatched, sc_miss


files, tu, sm = main()
bad = []
for rel, doc in files.items():
    text = json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n"
    f = OUT / rel
    if CHECK:
        if not f.exists() or f.read_text(encoding="utf-8") != text:
            bad.append(rel)
    else:
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(text, encoding="utf-8")
if CHECK:
    extra = {str(p.relative_to(OUT)) for p in OUT.rglob("*.json")} - set(files)
    if bad or extra:
        sys.exit(f"web/data/relations لا يطابق المصدر ({len(bad)} ملفاً مختلفاً، {len(extra)} زائداً): شغّل python3 -I scripts/build_relations.py")
    print(f"مختبر العلاقات: مطابق ({files['index.json']['_meta']['counts']})")
else:
    c = files["index.json"]["_meta"]["counts"]
    print(f"كُتب web/data/relations: {c}")
    print("رموز تجارة بلا دولة في الخريطة:", tu[:20])
    print("قرارات بلا دولة (أكثر البنود):", sm[:10])
