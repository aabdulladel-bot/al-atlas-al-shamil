"""غرفة القراءة: يبني web/data/rr/ لواجهة الأطلس الجديدة (الموجز، والدول، وملف الدولة، والمدار، وجدار الذاكرة).

- countries.json: لكل دولة من دول اليوم موجز واحد يجمع أدوات الأطلس: الإقليم، والسيناريو وموقعه، وبصمة الإرث
  (الكيان الحاكم في كل خريطة بالمساحة وبثقل العمران)، وأرقام السكان والدخل، والتجارة والتصويت ومجلس الأمن والمعاهدات،
  والعُقد، وآخر انهيار، وأكبر الشركاء وأقرب الدول تصويتاً؛ ومعه «بطاقات الموجز»: قوائم مرتّبة من البيانات نفسها.
- shapes.json: شكل كل دولة مسطّحاً ومبسّطاً مساراً لـSVG (Natural Earth، ملك عام).
لا رقم يُكتب يدوياً: كل ما هنا من ملفات الأطلس المبنية (depth وforesight وrelations) ومن Natural Earth.
الاستعمال: python3 -I scripts/build_reading_room.py [--check]
"""
import json
import math
import sys
from pathlib import Path

from shapely.geometry import shape

sys.path.insert(0, str(Path(__file__).resolve().parent))
from regions import CONT, region_of  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
W = ROOT / "web/data"
OUT = W / "rr"
DETAIL = ("gov", "gov_en", "gov_fix", "gov_seal", "events", "orgs", "claims", "claim_notes", "sunan", "warn", "last_collapse", "bluf", "why", "econ", "mig_out", "mig_in", "ext")
CHECK = "--check" in sys.argv


def jl(p):
    return json.loads((W / p).read_text(encoding="utf-8"))


DEP, FOR, RI = jl("depth.json"), jl("foresight.json"), jl("relations/index.json")
MIND = jl("mind.json")
SUNAN = {s["id"]: s for s in json.loads((ROOT / "sunan/sunan.json").read_text(encoding="utf-8"))["sunan"]}
MAN = json.loads((ROOT / "sources/manifest.json").read_text(encoding="utf-8"))
MAN = {e["id"]: e for e in (MAN if isinstance(MAN, list) else MAN["sources"])}


def raw_csv(source_id, path):
    """ملف خام بعد التحقق من تجزئته في المانيفست، صفوفاً."""
    import csv
    import hashlib
    import io
    f = next(x for x in MAN[source_id]["files"] if x["file"] == path)
    b = (ROOT / path).read_bytes()
    if hashlib.sha256(b).hexdigest() != f["sha256"]:
        sys.exit(f"تجزئة {path} لا تطابق المانيفست")
    return list(csv.DictReader(io.StringIO(b.decode("utf-8"))))


LABEL_AR = {
    "islamic theocracy": "ثيوقراطية إسلامية", "communist dictatorship": "ديكتاتورية شيوعية",
    "Putonghua": "الصينية الفصحى (بوتونغهوا)", "Pamir": "لغات البامير", "Azerbaijani Sign Language": "لغة الإشارة الأذربيجانية",
    "Bissa": "لغة البيسا", "Bajan Creole": "كريولية باربادوس",
}


# «شكل الحكم» يُعرض شكلاً دستورياً (ملكية، جمهورية، برلمانية…). التصنيفات التقويمية أو الخلافية التي يضيفها محررو ويكي بيانات
# تُسقط من كل الدول بقاعدة واحدة، لا لدولة دون أخرى: هي حكم على النظام لا وصف لشكله
# وكذلك أشكال تاريخية انقضت بقيت في السجل بلا تاريخ انتهاء (إمبراطورية المكسيك في القرن التاسع عشر، «ديمقراطية الأسياد» في ليبيريا)
GOV_DROP = {"islamic theocracy", "communist dictatorship", "family dictatorship", "apartheid", "empire", "herrenvolk democracy"}
CORR = json.loads((ROOT / "scripts/config/profile_corrections.json").read_text(encoding="utf-8"))
_SEAL = ROOT / "data/verify/leaders.json"  # ختم التحقق من الرؤساء (scripts/verify_leaders.py)
SEAL = json.loads(_SEAL.read_text(encoding="utf-8"))["countries"] if _SEAL.exists() else {}


# أسماء بلا تسمية عربية في ويكي بيانات: عنوان المقالة العربية، أو نقل حرفي معلن مع الأصل اللاتيني (scripts/config/person_names.json)
_PN = json.loads((ROOT / "scripts/config/person_names.json").read_text(encoding="utf-8"))
PERSON_AR = {**_PN["arwiki"], **{en: f"{ar} ({en})" for en, ar in _PN["translit"].items()}}
PERSON_EN = _PN["en"]  # تسمية إنجليزية ناقصة في السجل: بلاها لا يُقارَن الاسم بالمصدر


def page_text(path, press=False):
    """نص نسخة المرجع بلا وسوم، بمسافات موحّدة. نسخ الصحافة تُحذف وسومها بلا مسافة، فلا تنقطع الجملة داخل رابط."""
    import html as _h
    import re as _re
    t = path.read_text(encoding="utf-8")
    if not press:
        t = _re.sub(r"(?s)<style.*?</style>|<sup.*?</sup>", " ", t)
    return _re.sub(r"\s+", " ", _h.unescape(_re.sub(r"<[^>]+>", " " if not press or path.name.startswith("undl") else "", t))).replace("\u2060", "")


def wiki_plain(t):
    """نص المقالة من صيغة ويكي بلا حواشٍ ولا روابط، ليُطابَق به اقتباس كما يقرؤه القارئ."""
    import html as _h
    import re as _re
    t = _re.sub(r"(?s)<ref[^>]*/>|<ref[^>]*>.*?</ref>|<!--.*?-->", "", t)
    t = _re.sub(r"\{\{(?:nowrap|as of|As of)\|([^{}|]*)[^{}]*\}\}", lambda m: ("As of " if "of|" in m.group(0)[:8].lower() else "") + m.group(1), t)
    t = _re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", t)
    return _re.sub(r"\s+", " ", _h.unescape(_re.sub(r"<[^>]+>|'{2,}", "", t)))


def flat(t):
    """المسافة قبل علامة الترقيم أثرُ حذف الوسوم لا فرقٌ في النص."""
    import re as _re
    return _re.sub(r"([(\[])\s+", r"\1", _re.sub(r"\s+([,.;:)\]])", r"\1", t))


def profiles():
    """ملامح الدولة وعضوياتها (ويكي بيانات): {ISO3: {...}}، وقاموس المنظمات."""
    prof, orgs, mem = {}, {}, {}
    prof_en = {}
    for r in raw_csv("wikidata-state-profile", "data/raw/wikidata/state_profile.csv"):
        if r["prop"] == "government" and (r["valEn"] or "").lower() in GOV_DROP:
            continue
        if r["prop"] in CORR.get(r["iso"], {}):  # تصحيح معلن يحل محل قيمة السجل
            continue
        en = r["valEn"] or PERSON_EN.get(r["valAr"]) or r["valAr"]
        if en and not en.startswith("http"):
            le = prof_en.setdefault(r["iso"], {}).setdefault(r["prop"], [])
            if en not in le:
                le.append(en)
        # التسميات التي لا عربية لها في ويكي بيانات: أسماء الأشخاص تبقى بالإنجليزية، وأنواع الحكم واللغات تُترجم ترجمة معلنة
        name = r["valAr"] or LABEL_AR.get(r["valEn"]) or PERSON_AR.get(r["valEn"]) or r["valEn"]
        if name and not name.startswith("http"):
            lst = prof.setdefault(r["iso"], {}).setdefault(r["prop"], [])
            if name not in lst:
                lst.append(name)
    for iso, props in CORR.items():
        if iso == "_meta":
            continue
        for prop, c in props.items():
            snap = ROOT / c["snapshot"] if c.get("snapshot") else None
            if snap and snap.exists() and c["quote"] not in snap.read_text(encoding="utf-8"):
                sys.exit(f"اقتباس تصحيح {iso}/{prop} لا يطابق نسخة مرجعه")
            prof.setdefault(iso, {})[prop] = [PERSON_AR.get(x, x) for x in c["ar"]]
            prof_en.setdefault(iso, {})[prop] = list(c["en"])
    notes = json.loads((ROOT / "scripts/config/org_notes.json").read_text(encoding="utf-8"))
    for r in raw_csv("wikidata-state-profile", "data/raw/wikidata/memberships.csv"):
        q = r["org"].rsplit("/", 1)[-1]
        if q in notes["exclude"]:
            continue
        o = orgs.setdefault(q, {"ar": r["orgAr"] or notes["ar"].get(q), "en": notes["en"].get(q) or r["orgEn"] or q, "n": 0, "wide": notes["wide"].get(q), "decl": None, "verified": None})
        if q not in mem.setdefault(r["iso"], []):
            mem[r["iso"]].append(q)
            o["n"] += 1
    # قوائم أعضاء موثّقة لتكتلات بارزة (scripts/config/org_verified.json): تحل محل السجل أو تصحح عضواً بعينه، ولكلٍّ مصدره واقتباسه
    VER = json.loads((ROOT / "scripts/config/org_verified.json").read_text(encoding="utf-8"))
    for q, v in VER.items():
        if q == "_meta" or q not in orgs:
            continue
        for snap in (ROOT / f"private/references/wikipedia/{q}{x}" for x in (".html", ".wikitext")):  # نسخة المقالة محلية فقط
            if snap.exists() and flat(v["quote"]) not in flat(page_text(snap) if snap.suffix == ".html" else wiki_plain(snap.read_text(encoding="utf-8"))):
                sys.exit(f"اقتباس التحقق من {q} لا يطابق نسخة المقالة {snap.name}")
        want = set(v["set"]) if "set" in v else None
        for iso, lst in mem.items():
            has = q in lst
            keep = (iso in want) if want is not None else ((has or iso in v.get("add", [])) and iso not in v.get("remove", []))
            if has and not keep:
                lst.remove(q)
            elif keep and not has:
                lst.append(q)
        for iso in (want or set(v.get("add", []))) - set(mem):
            mem[iso] = [q]
        orgs[q]["n"] = sum(1 for lst in mem.values() if q in lst)
        orgs[q]["verified"] = {"source": v["source"], "checked": v["checked"], "note": v.get("note"), "suspended": v.get("suspended", []), "priority": v.get("priority", 0), "match": bool(v.get("match")),
                               "official": {k: v["official"][k] for k in ("url", "checked")} if v.get("official") else None}
        orgs[q]["wide"] = None if "set" in v else orgs[q]["wide"]
    # سجل الأعضاء ناقص لكثير من المنظمات العالمية: منظومة الأمم المتحدة، وما عدده المعلن المؤرَّخ فوق حدّ الانتقائية، لا تُعدّ انتقائية
    sel_max, min_rec = notes["_meta"]["selective_max"], notes["_meta"]["min_record"]
    for o in orgs.values():
        if o["n"] < min_rec:
            o["wide"] = o["wide"] or "سجل أعضائها في ويكي بيانات أقل من ثلاث دول، فلا يُبنى عليه حكم انتقائية"
    for r in raw_csv("wikidata-state-profile", "data/raw/wikidata/org_meta.csv"):
        o = orgs.get(r["org"].rsplit("/", 1)[-1])
        if not o:
            continue
        if r["declared"] and int(r["declared"]) > o["n"]:
            o["decl"] = [int(r["declared"]), r["declared_date"]]
        if r["un"]:
            o["wide"] = o["wide"] or "من منظومة الأمم المتحدة: عضويتها شبه عالمية، والمسجّل منها في ويكي بيانات قد يكون ناقصاً"
        elif o["decl"] and o["decl"][0] > sel_max:
            o["wide"] = o["wide"] or f"عدد أعضائها المعلن في ويكي بيانات {o['decl'][0]} ({o['decl'][1][:4]})، والمسجّل منهم أقل"
    return prof, orgs, mem, prof_en


def claim_grade(cid):
    """درجة الشاهد كما في verification/GRADING.md: [الرمز («C4»)، النطاق (واقعة أو نسبة)، وسبب الدرجة إن كانت 4 فأضعف].
    الشاهد الضعيف يظهر سبب ضعفه بجانبه في الصفحة، فلا يحتاج القارئ إلى فتحه ليعرفه."""
    g = GRADES[cid]  # ادعاء معروض بلا درجة خطأ يوقف البناء
    return [f"{SOURCE_GRADES[g['source']]['grade']}{g['info']}", g["scope"], *([g["why"]] if g["info"] >= WEAK_FROM else [])]


def claims_by_country():
    """الشواهد الموثّقة لكل دولة اليوم: بموضع داخل حدودها (بهامش خُمس درجة) من claim_points.geojson، ثم بإقليم أو بموضوع النص."""
    from shapely.geometry import Point
    pts = json.loads((W / "claim_points.geojson").read_text(encoding="utf-8"))["features"]
    polys = [(f["properties"]["NAME"], shape(f["geometry"])) for f in NE]
    out = {}
    for f in pts:
        p = Point(f["geometry"]["coordinates"])
        # الدولة التي تحوي النقطة، وإلا فالأقرب ضمن الهامش (ميناء على الساحل يقع في البحر بخريطة 1:50 مليون): لا أول دولة يشملها
        # الهامش، وإلا نُسبت غزة والعقبة إلى جارتهما
        near = sorted((g.distance(p), name) for name, g in polys)
        if near and near[0][0] <= 0.2:
            for c in json.loads(f["properties"]["claims"]):
                lst, n = out.setdefault(near[0][1], []), int(str(c["id"])[3:])
                same = next((x for x in lst if x[0] == n), None)
                if same:  # ادعاء واحد عن مكانين في الدولة نفسها يُعدّ مرة، بأسماء مكانيه
                    same[4] += f"، {f['properties']['name_ar']}"
                else:
                    lst.append([n, c["statement"], c["era"], c["attributed_to"], f["properties"]["name_ar"], 0, claim_grade(c["id"])])
    # ثم ما يسمّي إقليماً لا موضعاً (1)، ثم ما لا يسمّي مكاناً وموضوعه بلد معلوم (2)، من claim_territories.json
    ter = json.loads((ROOT / "scripts/config/claim_territories.json").read_text(encoding="utf-8"))
    names = {x["name"]: x for x in ter["territories"]}
    subj = {i: x for x in ter["subjects"] for i in x["claims"]}
    iso = {v["id"]: k for k, v in RI["countries"].items()}
    cs = [(int(p.parent.name[3:]), c) for p in sorted((ROOT / "verification").glob("era*/claims.json")) for c in json.loads(p.read_text(encoding="utf-8"))
          if c["status"] != "rejected" and c["checks"].get("quote_match") is True]
    notes = {}  # كيف طوبق كل إقليم أو موضوع بدولة اليوم: يُعرض مرة تحت الشواهد
    for basis in (1, 2):
        for era, c in cs:
            n = int(c["id"][3:])
            hits = [(names[m]["name"], names[m]["iso3"]) for m in c["mentions"]["places"] if m in names] if basis == 1 else [(subj[c["id"]]["label"], subj[c["id"]]["iso3"])] if c["id"] in subj else []
            for label, codes in hits:
                for code in codes:
                    lst = out.setdefault(iso[code], [])
                    same = next((x for x in lst if x[0] == n), None)
                    if same:
                        same[4] += f"، {label}"
                    else:
                        lst.append([n, c["statement"], era, c["attributed_to"], label, basis, claim_grade(c["id"])])
                    note = names[label].get("note") if basis == 1 else subj[c["id"]]["why"]
                    if note and [label, note] not in notes.setdefault(iso[code], []):
                        notes[iso[code]].append([label, note])
    return out, notes


def sunan_for(fo):
    """السنن التي تبني عليها قراءة الدولة: معرّفات سنن حواف مساراتها المشروطة (وقاموسها في _meta.sunan)."""
    edges = {(e["from"], e["to"]): e for e in MIND["edges"]}
    ids = []
    for pth in fo.get("paths", []):
        for a, b in zip(pth["nodes"], pth["nodes"][1:]):
            e = edges.get((a, b))
            if e and e["sunna"] not in ids:
                ids.append(e["sunna"])
    return [i for i in ids if i in SUNAN]


REG = {r["id"]: r["ar"] for r in jl("base/regions.json")["regions"]}
NE = json.loads((ROOT / "data/raw/naturalearth/ne_50m_admin_0_countries.geojson").read_text(encoding="utf-8"))["features"]
TOP = 6
MIN_POP = 1_000_000
WEAK_FROM = 4  # من «مشكوك فيها» فأضعف: يظهر سبب الدرجة مع الشاهد
GRADES = json.loads((ROOT / "verification/claim_grades.json").read_text(encoding="utf-8"))["claims"]
SOURCE_GRADES = json.loads((ROOT / "verification/source_grades.json").read_text(encoding="utf-8"))["sources"]
GRADE_SCALE = json.loads((ROOT / "scripts/config/admiralty.json").read_text(encoding="utf-8"))


def shape_path(geom):
    """مسار SVG للدولة في مربع 100×100 مع حفظ النسبة، بإسقاط متساوي المسافات مصحّح بخط العرض الأوسط."""
    g = shape(geom)
    minx, miny, maxx, maxy = g.bounds
    if maxx - minx > 180:  # دولة تعبر خط 180 (روسيا، فيجي): تُنقل أجزاؤها الغربية شرقاً
        from shapely.affinity import translate
        from shapely.geometry import MultiPolygon
        parts = [translate(p, 360 if p.bounds[2] < 0 else 0) for p in (g.geoms if g.geom_type == "MultiPolygon" else [g])]
        g = MultiPolygon(parts)
        minx, miny, maxx, maxy = g.bounds
    k = math.cos(math.radians((miny + maxy) / 2))
    w, h = max((maxx - minx) * k, 1e-6), max(maxy - miny, 1e-6)
    s = 96 / max(w, h)
    tol = max(w, h) / 220
    g = g.simplify(tol / max(k, 0.2), preserve_topology=True)
    ox, oy = (100 - w * s) / 2, (100 - h * s) / 2
    out = []
    for p in (g.geoms if g.geom_type == "MultiPolygon" else [g]):
        if p.area < (g.area / 400):
            continue
        ring = list(p.exterior.coords)
        pts = [f"{ox + (x - minx) * k * s:.1f},{oy + (maxy - y) * s:.1f}" for x, y in ring]
        out.append("M" + "L".join(pts) + "Z")
    return "".join(out)


def sunan_meta():
    """لكل سُنّة: اسمها، وتقديرها العام (من حواف عقل الأطلس)، وفرضيتها، ورابطها في الخريطة."""
    lik = {e["sunna"]: e["assessment"]["likelihood_ar"] for e in MIND["edges"]}
    return {sid: [s["name"], lik.get(sid, ""), s["hypothesis"], sid.replace("sn_", "").replace("_", "")] for sid, s in SUNAN.items()}


# التكتلات المعروضة أولاً في فهرس التكتلات: اختيار تحريري معلن (تكتلات سياسية واقتصادية وأمنية إقليمية ودولية)،
# وكل ما سواها من سجل العضويات معروض تحتها بالبحث.
FEATURED_BLOCS = ["Q217172", "Q7172", "Q47543", "Q7159", "Q7768", "Q458", "Q7184", "Q243630", "Q19771", "Q7795", "Q485207",
                  "Q7779", "Q193272", "Q816706", "Q4264", "Q123759", "Q205995", "Q170481", "Q41550", "Q7785", "Q134102", "Q50828855"]


def build_blocs(countries, rel_files, orgs):
    """لكل تكتل له ثلاثة أعضاء فأكثر من دول الأطلس: أعضاؤه، ووزنه، وتجارته البينية، وتماسكه في التصويت،
    وأكبر شركائه من خارجه، وأقرب غير الأعضاء إليه تصويتاً، والكيانات التاريخية التي حكمت أرض أكثر من عضو."""
    import statistics
    by_id = {c["id"]: n for n, c in countries.items()}
    members = {}
    for n, c in countries.items():
        for q in c["orgs"]:
            members.setdefault(q, []).append(n)
    out = {}
    for q, ms in members.items():
        if len(ms) < 3 or q not in orgs or (not orgs[q]["ar"] and orgs[q]["en"] == q):  # بلا اسم في ويكي بيانات
            continue
        ids = {countries[n]["id"] for n in ms}
        tot = sum(countries[n]["trade"] for n in ms)
        intra, ext = 0.0, {}
        for n in ms:
            for pid, v in rel_files[n]["trade"]["partners"].items():
                t = v[1] + v[3]
                if pid in ids:
                    intra += t
                elif pid in by_id:
                    ext[pid] = ext.get(pid, 0) + t
        votes = [countries[n]["unga"] for n in ms if countries[n]["unga"] is not None]
        mean = statistics.fmean(votes) if votes else None
        near = sorted((abs(c["unga"] - mean), c["id"]) for n, c in countries.items() if mean is not None and c["id"] not in ids and c["unga"] is not None)[:6]
        far = sorted(((abs(countries[n]["unga"] - mean), countries[n]["id"]) for n in ms if mean is not None and countries[n]["unga"] is not None), reverse=True)[:3]
        her = {}
        for i, y in enumerate(DEP["_meta"]["years"]):
            cnt = {}
            for n in ms:
                k = countries[n]["dna"][i]
                if k and DEP["entities"].get(k, {}).get("political"):
                    cnt[k] = cnt.get(k, 0) + 1
            for k, v in cnt.items():
                if v >= 2 and v > her.get(k, (0, None))[0]:
                    her[k] = (v, y)
        sc = {}
        for n in ms:
            if countries[n]["sc"]:
                sc[countries[n]["sc"]] = sc.get(countries[n]["sc"], 0) + 1
        pops = [countries[n]["pop"][0] for n in ms if countries[n]["pop"]]
        o = orgs[q]
        out[q] = {
            "ar": o["ar"] or o["en"], "en": o["en"], "n_wd": o["n"], "decl": o["decl"], "verified": o["verified"],
            # منظمة عضويتها أوسع من سجلها، وسجلها دون أربعة أخماس عددها المعلن (أو دون 150 دولة بلا عدد معلن): أرقام التكتل لأعضائه المسجّلين وحدهم، فلا تُقارن بغيره
            "partial": o["wide"] if o["wide"] and (len(ms) < 0.8 * o["decl"][0] if o["decl"] else len(ms) < 150) else None,
            "members": sorted((countries[n]["id"] for n in ms), key=lambda i: -countries[by_id[i]]["trade"]),
            "pop": sum(pops), "trade": round(tot), "intra": round(intra / tot, 4) if tot else None,
            "unga": [round(mean, 3), round(statistics.pstdev(votes), 3), len(votes)] if votes else None,
            "near": [[i, round(d, 3)] for d, i in near], "far": [[i, round(d, 3)] for d, i in far],
            "partners": [[i, round(t / 2)] for i, t in sorted(ext.items(), key=lambda x: -x[1])[:8]],
            "heritage": [[k, v, y] for k, (v, y) in sorted(her.items(), key=lambda x: -x[1][0])[:6]],
            "sc": sc,
        }
    return {"_meta": {"note": f"التكتلات من سجل العضويات في ويكي بيانات (CC0) كما في {PROFILE_DATE}، وقد ينقص أو يتأخر. الأرقام من ملفات غرفة القراءة ومختبر العلاقات.",
                      "featured": [q for q in FEATURED_BLOCS if q in out]}, "blocs": out}


def check_second(refs, what):
    """المراجع الصحفية والأممية: في المستودع العام بصمة الاقتباس وحدها، والاقتباس ونسخة الصفحة في private/references/events2/.
    يُطابَق الاقتباس بالبصمة وبنص الصفحة إن وُجدت النسخة."""
    import hashlib
    d = ROOT / "private/references/events2"
    if not (d / "quotes.json").exists():
        return
    Q = json.loads((d / "quotes.json").read_text(encoding="utf-8"))
    for r in refs:
        q = Q.get(r["quote_sha256"])
        if not q or hashlib.sha256(q["quote"].encode("utf-8")).hexdigest() != r["quote_sha256"] or q["quote"] not in page_text(d / q["file"], press=True).replace("\u200b", "").replace("\ufeff", ""):
            sys.exit(f"اقتباس المرجع الثاني لا يطابق نسخته: {what}")


def pair_events():
    """أحداث مفصلية بين أزواج الدول (scripts/config/pair_events.json) بمصادرها واقتباساتها المطابقة، لمختبر العلاقة وورقة المبادرة.
    ومفتاح من دولة واحدة حدثٌ داخلها (حرب أهلية): يظهر في ملفها وحده، ولا يدخل أحداث الأزواج."""
    cfg = json.loads((ROOT / "scripts/config/pair_events.json").read_text(encoding="utf-8"))
    out, by = {}, {}
    for key, evs in cfg.items():
        if key == "_meta":
            continue
        for e in evs:
            snap = ROOT / e["snapshot"] if e.get("snapshot") else None
            if snap and snap.exists() and e["quote"] not in page_text(snap):
                sys.exit(f"اقتباس حدث {key} ({e['date']}) لا يطابق نسخة مصدره")
            if not e.get("quote") and not e.get("quote_sha256"):
                sys.exit(f"حدث {key} ({e['date']}) بلا اقتباس ولا بصمته")
            check_second([*e.get("second", []), *([e] if e.get("quote_sha256") else [])], f"{key} ({e['date']})")
            e["more"] = [[r["name"], r["url"]] for r in e.get("second", [])]
        # حدث بتاريخ السنة وحدها (لا يذكر المصدر يومه) يتبع الحدث المؤرَّخ قبله في الإعداد: ردٌّ أو أثرٌ لا يسبق ما أثاره
        keyed, anchor = [], ""
        for i, e in enumerate(evs):
            anchor = e["date"] if len(e["date"]) > 4 or not anchor.startswith(e["date"]) else anchor
            when = (anchor if len(anchor) > 4 else anchor + "-03", i)  # السنة وحدها بلا سابق: في أول السنة
            keyed.append((when, {**{k: e.get(k) for k in ("date", "ar", "en", "source", "kind")}, **({"more": e["more"]} if e["more"] else {}), **({"note": e["note"]} if e.get("note") else {})}))
            for iso in key.split("-"):  # أحداث كل دولة: الواقعة الواحدة مع أكثر من دولة سطر واحد
                x = by.setdefault(iso, {}).setdefault(e["ar"], {"when": when, "date": e["date"], "with": [], "ar": e["ar"], "source": e["source"], "kind": e["kind"], "on": iso in e.get("on", []), "more": e["more"], "note": e.get("note")})
                x["with"] += [o for o in key.split("-") if o != iso and o not in x["with"]]
        if "-" in key:
            out["-".join(sorted(key.split("-")))] = [x for _, x in sorted(keyed, key=lambda t: t[0], reverse=True)]
    by = {iso: sorted(xs.values(), key=lambda x: x["when"], reverse=True) for iso, xs in by.items()}
    return {"_meta": {"note": cfg["_meta"]["note"]}, "pairs": out}, by


def conflict_end():
    """آخر سنة في بيانات النزاع التي تبني محور الدولة في المصفوفة، من تسمية مكوّنه («سنوات نزاع على أرضها 2016–2025»)."""
    import re
    ys = {int(m.group(1)) for c in FOR["countries"].values() for part in ((c.get("why") or {}).get("u_state") or []) for k, _ in part["facts"] for m in [re.search(r"نزاع.*–(\d{4})", k)] if m}
    if len(ys) != 1:
        sys.exit(f"سنة نهاية بيانات النزاع غير محسومة: {ys}")
    return ys.pop()


def time_warnings(countries, by):
    """أحداث كل دولة في ملفها، وتنبيه زمني لمن وصلت أعمال قتالية إلى أرضها أو أجوائها بعد آخر سنة في بيانات النزاع:
    أرقام الملف والمصفوفة لا ترى الحرب بعد. التنبيه يُبنى من الأحداث الموثّقة، ولا يُعدَّل به موقع ولا رقم."""
    end, ty = conflict_end(), RI["_meta"]["trade_years"][1]
    for c in countries.values():
        evs = by.get(c["id"], [])
        c["events"] = [[x["date"], x["with"], x["ar"], x["source"], x["kind"], 1 if x["on"] else 0, x["more"], x["note"]] for x in evs] or None
        late = sorted({x["date"][:4] for x in evs if x["on"] and x["kind"] == "war" and int(x["date"][:4]) > end})
        lines = []
        if late:
            c["post"] = int(late[-1])
            uy = next((ri["unga"][0] for ri in RI["countries"].values() if ri["id"] == c["id"] and ri["unga"] and ri["unga"][0]), None)
            lines.append(f"تنبيه زمني: وصلت أعمال قتالية إلى أرضها أو أجوائها في {' و'.join(late)}، وأرقام هذا الملف أقدم منها: النزاع حتى {end}، والتجارة السلعية {ty}"
                         f"{f'، والتصويت {uy}' if uy else ''}. فموقعها على المصفوفة لا يرى قتال {' و'.join(late)}.")
        if evs:
            lines.append(f"آخر حدث مفصلي موثّق ({evs[0]['date']}): {evs[0]['ar']}.")
        if lines and c.get("bluf"):
            # «أقرب السيناريوهات إليها اليوم» لا يُقال عن موقع يسبق الحرب
            rest = [x.replace(f"إلى {c['ar']} اليوم:", f"إلى {c['ar']} ببيانات {end}:") for x in c["bluf"]] if late else c["bluf"]
            c["bluf"] = lines + rest
    return end


def energy_doc(C):
    """مرصد الطاقة (#/energy): قوائم مرتّبة من مؤشرات البنك الدولي بين الدول التي يبلغ سكانها مليوناً فأكثر، وسياق الوقائع الكبرى
    من scripts/config/energy_context.json باقتباس مطابق. كل عنصر [المعرّف، القيمة، السنة]."""
    def ranked(fn, n=None, rev=True):  # كل الدول مرتّبة: الواجهة تقطع أولها بعد تصفية الإقليم
        xs = [(v, c["id"], y) for c in C.values() for v, y in [fn(c["econ"])] if v is not None]
        return [[i, round(v, 1), y] for v, i, y in sorted(xs, reverse=rev)[:n]]
    def one(k):
        return lambda e: (e[k][0], e[k][1]) if e.get(k) else (None, None)
    def rents(e):  # ريع النفط والغاز معاً من الناتج، في السنة نفسها
        o, g = e.get("oil_rent"), e.get("gas_rent")
        if not o and not g:
            return None, None
        if o and g and o[1] != g[1]:
            return None, None
        return (o[0] if o else 0) + (g[0] if g else 0), (o or g)[1]
    cfg = json.loads((ROOT / "scripts/config/energy_context.json").read_text(encoding="utf-8"))
    ctx = []
    for e in cfg["items"]:
        snap = ROOT / e["snapshot"] if e.get("snapshot") else None
        if snap and snap.exists():
            import html as _h
            import re as _re
            t = _re.sub(r"\s+", " ", _h.unescape(_re.sub(r"<[^>]+>", " ", _re.sub(r"(?s)<style.*?</style>|<sup.*?</sup>", " ", snap.read_text(encoding="utf-8")))))
            if _re.sub(r"\s+", " ", e["quote"]) not in t:
                sys.exit(f"اقتباس سياق الطاقة «{e['title']}» لا يطابق نسخة مصدره")
        ctx.append({k: e[k] for k in ("date", "title", "ar", "source")})
    return {"_meta": {"note": "مرصد الطاقة: قوائم من مؤشرات التنمية العالمية (البنك الدولي، CC BY 4.0) بين الدول التي يبلغ سكانها مليوناً فأكثر، آخر سنة منشورة لكل دولة؛ "
                              "وصافي واردات الطاقة والمتجددة أصلهما الوكالة الدولية للطاقة عبر البنك الدولي. والسياق من مصادر مقتبسة.", "min_pop": MIN_POP},
            "context": ctx,
            "lists": {
                "rents": ranked(rents),
                "exporters": ranked(one("energy_imp"), rev=False),
                "importers": ranked(one("energy_imp")),
                "fuel_x": ranked(one("fuel_x")),
                "dark": ranked(one("elec"), rev=False),
                "renew": ranked(one("renew")),
            }}


def verified_log(countries, orgs):
    """سجل التصحيحات الموثّقة لصفحة «ما الذي تغيّر؟»: ما صُحّح على سجل ويكي بيانات بمصدر واقتباس (قوائم أعضاء التكتلات من
    org_verified.json، وملامح الدول من profile_corrections.json)، الأحدث أولاً. بلا هذا يبقى أكبر تغيّر في السنة (خروج الإمارات
    من أوبك) غائباً عن الصفحة التي يُفترض أن تعلنه."""
    by_iso = {RI["countries"][n]["iso3"]: c for n, c in countries.items() if RI["countries"][n].get("iso3")}
    lab = {"head_of_government": "رئيس الحكومة", "head_of_state": "رئيس الدولة"}
    items = []
    for q, o in orgs.items():
        v = o.get("verified")
        if v and v.get("note") and not v["match"]:  # ختم المطابقة ليس تصحيحاً
            items.append({"date": v["checked"], "p": v.get("priority", 0), "kind": "bloc", "q": q, "title": o["ar"] or o["en"], "text": v["note"], "source": v["source"],
                          "official": (v.get("official") or {}).get("url")})
    for iso, props in CORR.items():
        if iso == "_meta" or iso not in by_iso:
            continue
        c = by_iso[iso]
        for prop, x in props.items():
            items.append({"date": x.get("verified") or x.get("since") or "", "p": x.get("priority", 0), "kind": "gov", "id": c["id"], "title": f"{c['ar']}: {lab.get(prop, prop)}",
                          "text": f"{'، '.join(PERSON_AR.get(a, a) for a in x['ar'])}{' منذ ' + x['since'] if x.get('since') else ''}. {x['why']}", "source": x["ref"]})
    return {"_meta": {"note": "تصحيحات موثّقة على سجل ويكي بيانات، بمصدر واقتباس مطابق؛ ويُتحقق من التكتلات البارزة ورؤساء الدول والحكومات شهرياً."},
            "items": sorted(items, key=lambda x: (x["date"], x["p"], x["title"]), reverse=True)}


def sources_doc():
    """سجل المصادر لصفحة المنهج: من sources/manifest.json نفسه (المصدر، والترخيص، والطبقة، والرابط، وتاريخ التحقق)."""
    keep = []
    for s in MAN.values():
        if not (s.get("status") in ("ok", "runtime")):
            continue
        keep.append({"id": s["id"], "attribution": s.get("attribution") or s["id"], "license": s.get("license"), "tier": s.get("tier"),
                     "landing": s.get("landing") or s.get("url"), "verified": s.get("license_verified_at") or (s.get("retrieved_at") or "")[:10] or None})
    return {"_meta": {"note": "من sources/manifest.json. الطبقة A: ترخيص مفتوح؛ B: مرخّصة أو بإذن مكتوب؛ C: مرجع فقط بلا استخراج."},
            "sources": sorted(keep, key=lambda s: (s["tier"] or "Z", s["attribution"]))}


PROFILE_DATE = (MAN["wikidata-state-profile"].get("retrieved_at") or "")[:10]  # يحدّثه refresh_data.py مع كل جلب

TRAVEL = "travel:usd"  # مشتق في econ(): نسبة السفر من صادرات الخدمات (BX.GSR.TRVL.ZS) × صادرات الخدمات (BX.GSR.NFSV.CD) للسنة نفسها
PANDEMIC = (2020, 2021)  # سنتا توقف السفر: من انتهت سلسلته عندهما تُؤخذ له آخر سنة قبلهما
WDI_KEYS = {  # المفتاح في الملف المنشور ← رمز المؤشر في البنك الدولي (data/raw/worldbank/wdi_series_licence.json)
    "gdp": "NY.GDP.MKTP.CD", "trade_gdp": "NE.TRD.GNFS.ZS", "fdi_in": "BX.KLT.DINV.CD.WD", "fdi_out": "BM.KLT.DINV.CD.WD",
    "remit_in": "BX.TRF.PWKR.CD.DT", "remit_out": "BM.TRF.PWKR.CD.DT", "remit_gdp": "BX.TRF.PWKR.DT.GD.ZS",
    "svc_x": "BX.GSR.NFSV.CD", "svc_m": "BM.GSR.NFSV.CD", "tourism": TRAVEL, "energy_imp": "EG.IMP.CONS.ZS",
    "fuel_x": "TX.VAL.FUEL.ZS.UN", "fuel_m": "TM.VAL.FUEL.ZS.UN", "migrants": "SM.POP.TOTL",
    "oil_rent": "NY.GDP.PETR.RT.ZS", "gas_rent": "NY.GDP.NGAS.RT.ZS", "elec": "EG.ELC.ACCS.ZS", "renew": "EG.FEC.RNEW.ZS",
}
AVG5 = {"fdi_in", "fdi_out"}  # الاستثمار المباشر متقلّب: متوسط آخر خمس سنوات منشورة بدل سنة واحدة
STALE = 10  # قيمة أقدم من آخر سنة منشورة للمؤشر (في كل الدول) بعشر سنوات أو أكثر لا تُعرض «آخرَ قيمة»: إيران 2000 ليست حاضرها
MIG_MIN = 500  # أقل جالية تُكتب في ملف الدولة


def raw_gz(source_id, path):
    """صفوف CSV مضغوط من data/raw بعد التحقق من تجزئته في المانيفست."""
    import csv
    import gzip
    import hashlib
    import io
    f = next(x for x in MAN[source_id]["files"] if x["file"] == path)
    b = (ROOT / path).read_bytes()
    if hashlib.sha256(b).hexdigest() != f["sha256"]:
        sys.exit(f"تجزئة {path} لا تطابق المانيفست")
    return list(csv.DictReader(io.StringIO(gzip.decompress(b).decode("utf-8"))))


def econ():
    """آخر قيمة منشورة لكل مؤشر لكل دولة (ISO3): [القيمة، السنة]، والاستثمار المباشر [متوسط خمس سنوات، من، إلى].
    وتُسقط السلسلة التي آخر قيمها أقدم من حدّ STALE، فيظهر المؤشر «غير متاح» بدل رقم من زمن آخر."""
    ser = {}
    for r in raw_gz("worldbank-wdi", "data/raw/worldbank/wdi_extract.csv.gz"):
        ser.setdefault(r["iso3"], {}).setdefault(r["series"], []).append((int(r["year"]), float(r["value"])))
    for d in ser.values():
        svc = dict(d.get("BX.GSR.NFSV.CD", []))
        pts = sorted((y, share / 100 * svc[y]) for y, share in d.get("BX.GSR.TRVL.ZS", []) if y in svc)
        if pts and pts[-1][0] in PANDEMIC:
            pts = [p for p in pts if p[0] < PANDEMIC[0]]
        d[TRAVEL] = pts
    top = {k: max((y for d in ser.values() for y, _ in d.get(code, [])), default=0)
           for k, code in WDI_KEYS.items()}
    out = {}
    for iso, d in ser.items():
        e = {}
        for k, code in WDI_KEYS.items():
            pts = sorted(d.get(code, []))
            if not pts or pts[-1][0] <= top[k] - STALE:
                continue
            if k in AVG5:
                last = pts[-5:]
                e[k] = [round(sum(v for _, v in last) / len(last)), last[0][0], last[-1][0]]
            else:
                y, v = pts[-1]
                e[k] = [round(v, 2) if abs(v) < 1000 else round(v), y]
        out[iso] = e
    # المساعدات الإنمائية المستلمة (OECD عبر OWID) بالدولار الثابت: آخر سنة، ومعها قيمة ما قبلها بسنتين لأن المقارنة بالأسعار الثابتة جائزة
    base = json.loads((ROOT / "data/raw/oecd/oda_meta.json").read_text(encoding="utf-8"))["base_year"]
    oda = {}
    for r in raw_gz("oecd-dac2a-oda", "data/raw/oecd/oda_received.csv.gz"):
        oda.setdefault(r["iso3"], {})[int(r["year"])] = round(float(r["value"]))
    last = max(y for d in oda.values() for y in d)
    for iso, d in oda.items():
        y = max(d)
        if y <= last - STALE:
            continue
        e = out.setdefault(iso, {})
        e["oda"] = [d[y], y]
        e["oda_ctx"] = {"base": base, "prev": [d[y - 2], y - 2] if y - 2 in d else None}
    return out


def migration(m49_to_id):
    """المهاجرون بين الدول: لكل دولة من وُلد فيها ويقيم في غيرها (out) ومن وُلد في غيرها ويقيم فيها (in): {id: [2010، 2024]}."""
    mo, mi = {}, {}
    for r in raw_gz("undesa-ims-2024", "data/raw/undesa/ims2024_destination_origin.csv.gz"):
        d, o = m49_to_id.get(int(r["dest_m49"])), m49_to_id.get(int(r["origin_m49"]))
        n24, n10 = int(r["y2024"]), int(r["y2010"])
        if not d or not o or d == o or n24 < MIG_MIN:
            continue
        mo.setdefault(o, {})[d] = [n10, n24]
        mi.setdefault(d, {})[o] = [n10, n24]
    srt = lambda x: dict(sorted(x.items(), key=lambda kv: -kv[1][1]))
    return {k: srt(v) for k, v in mo.items()}, {k: srt(v) for k, v in mi.items()}


NEAR_MIN_POP = 10_000_000
MISSION_MIN = 20  # قائمة أطراف مساندة بهذا الطول فأكثر قوةٌ متعددة الجنسيات كبيرة (بعثات حفظ السلام الأممية في مالي وأفريقيا الوسطى: 38–62 حكومة)؛ تحالفات القتال 3–12
EXT_YEARS = (2016, 2025)  # المدى نفسه في مؤشر النزاع على الأرض (scripts/config/observatory.json)
UCDP_GOV = {"Czech Republic": "Czechia", "Bosnia-Herzegovina": "Bosnia and Herz.", "Serbia (Yugoslavia)": "Serbia"}


def external_conflicts(names):
    """الانخراط في نزاع خارج الأرض (UCDP/PRIO، CC BY 4.0): حكومة الدولة طرف رئيسي (side_a/side_b) أو مساند (side_*_2nd)،
    أو ضمن قوة متعددة الجنسيات كبيرة (m: قائمة المساندين MISSION_MIN حكومة فأكثر، وأغلبها بعثات حفظ سلام أممية)
    في نزاع موقعه دولة أخرى. مؤشر النزاع في المصفوفة يقيس الأرض وحدها، فحرب اليمن لا تظهر في قراءة السعودية بغير هذا.
    {اسم الدولة: [[اسم الموقع، الدور p|s، أول سنة، آخر سنة، عدد السنوات]]}."""
    import zipfile
    import io as _io
    import csv as _csv
    f = next(x for x in MAN["ucdp-prio-acd-261"]["files"])
    al = json.loads((ROOT / "scripts/config/observatory.json").read_text(encoding="utf-8"))["aliases"]
    z = zipfile.ZipFile(_io.BytesIO((ROOT / f["file"]).read_bytes()))
    rows = _csv.DictReader(_io.StringIO(z.read(z.infolist()[0]).decode("utf-8")))
    acc = {}
    for r in rows:
        y = int(r["year"])
        if not EXT_YEARS[0] <= y <= EXT_YEARS[1]:
            continue
        locs = {al.get(x.strip(), x.strip()) for x in r["location"].split(", ")}
        govs = lambda *flds: {UCDP_GOV.get(g) or al.get(g, g) for f in flds for g in
                              (x.strip()[len("Government of "):] for x in r[f].split(", ") if x.strip().startswith("Government of "))}
        side = {"a": govs("side_a", "side_a_2nd"), "b": govs("side_b", "side_b_2nd")}
        for fld, role0 in (("side_a", "p"), ("side_b", "p"), ("side_a_2nd", "s"), ("side_b_2nd", "s")):
            role = "m" if role0 == "s" and len(govs(fld)) >= MISSION_MIN else role0
            for n in govs(fld):
                if n not in names:
                    continue
                # في النزاع بين الدول (type_of_conflict 2) تجعل UCDP حكومات الطرفين «موقعاً»: الحليف في الصف نفسه ليس موقعاً
                # لانخراطها. وفي النزاع الداخلي (3 و4) الموقع أرض القتال، فدعم حكومتها انخراط فيها
                for loc in locs - ({n} | (side[fld[5]] if r["type_of_conflict"] == "2" else set())):
                    if loc in names:
                        acc.setdefault(n, {}).setdefault((loc, role), set()).add(y)
    out = {}
    for n, d in acc.items():
        best = {}  # الموقع الواحد: سنوات الأدوار معاً، والدور الأقوى منها: رئيسي ثم مساند ثم ضمن قوة متعددة الجنسيات
        rank = {"p": 0, "s": 1, "m": 2}
        for (loc, role), ys in d.items():
            r0, y0 = best.get(loc, ("m", set()))
            best[loc] = (min(r0, role, key=rank.get), y0 | ys)
        out[n] = sorted(([names[loc]["id"], role, min(ys), max(ys), len(ys)] for loc, (role, ys) in best.items()), key=lambda x: (-x[4], x[0]))
    return out


def owns_iso(name, ri):
    """هل هذا الكيان صاحب رمز ISO3 نفسه؟ لا، إن كان رمزه في Natural Earth غير رمزه في ISO وكان لكيان آخر رمزه في ISO نفسه."""
    return ri["id"] == ri["iso3"] or not any(c["id"] == ri["iso3"] for c in RI["countries"].values())

def main():
    countries, shapes = {}, {}
    EC = econ()
    m49 = {}
    for f in NE:
        p = f["properties"]
        code = str(p.get("ISO_N3_EH") or "")
        # الرمز العددي يتشاركه البلد وأقاليمه في Natural Earth (أستراليا وجزر أشمور كلاهما 036): يأخذه صاحب رمز ISO وحده،
        # وإلا ذهبت جاليات أستراليا كلها إلى جزر غير مأهولة
        if code.lstrip("-").isdigit() and int(code) > 0 and p["NAME"] in RI["countries"] and owns_iso(p["NAME"], RI["countries"][p["NAME"]]):
            m49[int(code)] = RI["countries"][p["NAME"]]["id"]
    MO, MI = migration(m49)
    EXT = external_conflicts(RI["countries"])
    prof, orgs, mem, prof_en = profiles()
    cl, cl_notes = claims_by_country()
    rel_files = {}
    for f in NE:
        p = f["properties"]
        n = p["NAME"]
        if n not in DEP["countries"] or n not in RI["countries"]:
            continue
        rp = shape(f["geometry"]).representative_point()
        ri = RI["countries"][n]
        rc = rel_files[n] = json.loads((W / f"relations/c/{ri['id']}.json").read_text(encoding="utf-8"))
        d, fo = DEP["countries"][n], FOR["countries"].get(n, {})
        sig = fo.get("signals", {})
        pop, g = sig.get("pop"), sig.get("gdppc")
        tot = rc["trade"]["total"][1] + rc["trade"]["total"][3]
        partners = [[pid, round((v[1] + v[3]) / tot, 4) if tot else 0] for pid, v in list(rc["trade"]["partners"].items())[:TOP]]
        countries[n] = {
            # الإقليم من نقطة الدولة التمثيلية، وإن لم تقع في إقليم (جزر المحيط الهندي، القارة القطبية) فمن قارتها في Natural Earth
            "id": ri["id"], "ar": d["ar"], "en": p.get("NAME_LONG") or n, "region": region_of(rp.x, rp.y) or CONT.get(p.get("CONTINENT"), "africa" if p.get("CONTINENT") == "Seven seas (open ocean)" else "oceania"),
            "sc": fo.get("scenario"), "ax": [fo.get("axes", {}).get("u_state"), fo.get("axes", {}).get("u_exchange")], "edge": fo.get("edge", []),
            "move": fo.get("move"),
            "dna": [d["dominant"].get(y) for y in DEP["_meta"]["years"]],
            "dna_pop": [(d.get("pop") or {}).get("dominant", {}).get(y) for y in DEP["_meta"]["years"]] if d.get("pop") else None,
            "layers": d["distinct"], "states": d["states"],
            "pop": pop and [pop["pop"], pop["annual_recent"], pop["annual_projected"], round(pop["median_age"], 2), round(pop["median_age_2050"], 2), pop["pop_2050"]],
            "gdppc": g and [g["value"], g["annual"], g["from"], g["to"]],
            "trade": tot, "partners": partners,
            "unga": ri["unga"][1] if ri["unga"] and ri["unga"][0] else None, "unsc": ri["unsc"], "treaties": ri["treaties"],
            "knots": fo.get("context", {}).get("knots", []), "collapses": fo.get("context", {}).get("collapses", 0),
            "last_collapse": fo.get("context", {}).get("last_collapse"), "warn": [w for w in fo.get("warnings", []) if w.get("distinct")],
            "circles": [c[0] for c in d.get("circles", [])[:5]],
            # الأقاليم التابعة التي تحمل رمز دولتها (جزر المحيط الهندي وآشمور: AUS) لا ترث ملامحها ولا عضوياتها
            "gov": (prof.get(ri["iso3"]) or None) if owns_iso(n, ri) else None, "orgs": mem.get(ri["iso3"], []) if owns_iso(n, ri) else [],
            "claims": cl.get(n, []), "claim_notes": cl_notes.get(n, []), "sunan": sunan_for(fo),
            "bluf": fo.get("bluf"), "why": fo.get("why"),
            "econ": EC.get(ri["iso3"], {}) if owns_iso(n, ri) else {},
            "gov_en": (prof_en.get(ri["iso3"]) or None) if owns_iso(n, ri) else None,
            "gov_fix": ({k: {x: v.get(x) for x in ("since", "why", "ref", "verified")} for k, v in CORR.get(ri["iso3"], {}).items()} or None) if owns_iso(n, ri) else None,
            "gov_seal": SEAL.get(ri["iso3"]) if owns_iso(n, ri) else None,
            "ext": EXT.get(n, []),
            "mig_out": MO.get(ri["id"], {}), "mig_in": MI.get(ri["id"], {}),
        }
        shapes[ri["id"]] = shape_path(f["geometry"])
    # أقرب الدول تصويتاً (في آخر دورة مشتركة)
    for n, c in countries.items():
        me = RI["countries"][n]["unga"]
        if not me or me[0] is None:
            c["near"] = []
            continue
        # بين الدول ذات الوزن (عشرة ملايين نسمة فأكثر): أقرب الدول حسابياً دويلات جزرية تصوّت كتلةً، فلا تُفيد القارئ
        cand = sorted((abs(o["unga"][1] - me[1]), on) for on, o in RI["countries"].items() if on != n and on in countries and o["unga"] and o["unga"][0] == me[0]
                      and (countries[on]["pop"] or [0])[0] >= NEAR_MIN_POP)
        c["near"] = [[countries[on]["id"], round(dd, 3)] for dd, on in cand[:TOP]]
    # سياق كل رقم: نسبة الدول (من الدول التي لها الرقم نفسه) التي تقل عنها قيمته، فيُقرأ «أعلى من 80٪ من الدول»
    metrics = {
        "pop": lambda c: c["pop"] and c["pop"][0], "growth": lambda c: c["pop"] and c["pop"][1], "age": lambda c: c["pop"] and c["pop"][3],
        "gdppc": lambda c: c["gdppc"] and c["gdppc"][1], "trade": lambda c: c["trade"] or None, "unga": lambda c: c["unga"],
        "fdi_in": lambda c: (c["econ"].get("fdi_in") or [None])[0], "svc_x": lambda c: (c["econ"].get("svc_x") or [None])[0],
        "tourism": lambda c: (c["econ"].get("tourism") or [None])[0], "remit_gdp": lambda c: (c["econ"].get("remit_gdp") or [None])[0],
    }
    for key, fn in metrics.items():
        vals = sorted(v for v in (fn(c) for c in countries.values()) if v is not None)
        for c in countries.values():
            v = fn(c)
            if v is not None:
                c.setdefault("pct", {})[key] = round(sum(1 for x in vals if x < v) / len(vals), 3)
    ents = {k: {"ar": e.get("ar") or e.get("en"), "en": e.get("en") or e.get("ar"), "pol": e.get("political")} for k, e in DEP["entities"].items()
            if any(k in (c["dna"] + (c["dna_pop"] or [])) for c in countries.values())}
    # بطاقات الموجز: قوائم مرتّبة من البيانات، لا نص من خارجها
    # القوائم بين الدول التي يبلغ سكانها مليوناً فأكثر، فلا تتصدرها جزر وأقاليم صغيرة
    C = {n: c for n, c in countries.items() if c["pop"] and c["pop"][0] >= MIN_POP}
    def top(key, n=5, rev=True, cond=lambda c: True):
        xs = [(key(c), name) for name, c in C.items() if cond(c) and key(c) is not None]
        return [[C[name]["id"], round(v, 3) if isinstance(v, float) else v] for v, name in sorted(xs, reverse=rev)[:n]]
    pairs = {}
    for n, rc in rel_files.items():
        a = countries[n]["id"]
        for pid, v in rc["trade"]["partners"].items():
            k = tuple(sorted((a, pid)))
            pairs[k] = v[1] + v[3]
    big = sorted(pairs.items(), key=lambda x: -x[1])[:5]
    knots_ch = sorted(((k["changes"], k["id"], k["ar"]) for k in jl("knots.json")["knots"]), reverse=True)[:4]
    insights = [
        {"id": "deep", "title": "الأعمق ذاكرةً", "sub": "أكثر الدول طبقاتِ حكمٍ متمايزة على أرضها عبر خرائط الأطلس", "items": top(lambda c: c["layers"]), "unit": ["طبقة واحدة", "طبقتان", "طبقات", "طبقة"]},
        {"id": "edge", "title": "على الحد بين سيناريوهين", "sub": "دول قريبة من الحد على محوري الدولة والتبادل معاً: أكثرها حساسية لأي تحوّل", "items": [[c["id"], None] for c in sorted(C.values(), key=lambda c: -c["pop"][0]) if len(c["edge"]) == 2][:8], "unit": ""},
        {"id": "trade", "title": "أكبر العلاقات التجارية", "sub": "أكبر أزواج التجارة السلعية في العالم، 2024 (BACI)", "items": [[f"{a}|{b}", round(v)] for (a, b), v in big], "unit": "kusd"},
        {"id": "growth", "title": "أسرع نمو في دخل الفرد", "sub": "متوسط النمو السنوي لدخل الفرد في عشرين عاماً (Maddison)", "items": top(lambda c: c["gdppc"][1] if c["gdppc"] else None), "unit": "٪ سنوياً"},
        {"id": "aging", "title": "أسرع شيخوخة إلى 2050", "sub": "زيادة العمر الوسيط بين 2024 و2050 (الأمم المتحدة، المتغير المتوسط)", "items": top(lambda c: round(c["pop"][4] - c["pop"][3], 1) if c["pop"] else None), "unit": "سنة"},
        {"id": "unsc", "title": "الأكثر حضوراً في مجلس الأمن", "sub": "عدد القرارات التي تخص الدولة منذ 1946", "items": top(lambda c: c["unsc"]), "unit": ["قرار واحد", "قراران", "قرارات", "قراراً"]},
        {"id": "knots", "title": "الممرات الأكثر تبدّلاً", "sub": "عدد تبدّلات حائز العقدة عبر خرائط الأطلس", "items": [[kid, ch, ar] for ch, kid, ar in knots_ch], "unit": ["تبدّل واحد", "تبدّلان", "تبدّلات", "تبدّلاً"]},
    ]
    counts = {s["id"]: sum(1 for c in countries.values() if c["sc"] == s["id"]) for s in FOR["_meta"]["scenarios"]}
    blocs = build_blocs(countries, rel_files, orgs)
    energy = energy_doc(C)
    events, by_country = pair_events()
    end = time_warnings(countries, by_country)
    # تفاصيل الملف في ملف لكل دولة (d/<ID>.json) لا يُحمَّل إلا عند فتح ملفها أو علاقتها، فيبقى countries.json خفيفاً للموجز والقوائم.
    # المنظمات والسنن تُكتب فيه بأسمائها، فلا يحتاج الملف إلى فهرس عام.
    # وزن المنظمة: مجموع تجارة أعضائها السلعية بمليارات الدولارات، لترتيب «البوابات» بالأهمية لا بصغر العضوية
    tw = {}
    for c in countries.values():
        for q in c["orgs"]:
            tw[q] = tw.get(q, 0) + c["trade"]
    om, sm = {q: [o["ar"] or o["en"], o["en"], o["n"], 1 if o["wide"] else 0, round(tw.get(q, 0) / 1e6)] for q, o in orgs.items()}, sunan_meta()
    contested = json.loads((ROOT / "scripts/config/org_notes.json").read_text(encoding="utf-8"))["contested"]
    details = {}
    for n, c in countries.items():
        x = {k: c.pop(k) for k in DETAIL}
        cx = contested.get(RI["countries"][n]["iso3"], {})
        # [7] تاريخ التحقق من قائمة أعضاء التكتل بمصدر (org_verified.json)، أو 0: ختم الثقة على شارة التكتل
        x["orgs"] = [[q, *om[q], cx[q]["why"] if q in cx else 0, (orgs[q].get("verified") or {}).get("checked") or 0] for q in x["orgs"] if q in om]
        x["orgs_open"] = {q: {k: cx[q].get(k) for k in ("ref", "verified")} for q in cx} or None
        x["sunan"] = [[sid, *sm[sid]] for sid in x["sunan"] if sid in sm]
        details[f"d/{c['id']}.json"] = x
    return {
        "countries.json": {
            "_meta": {"note": "غرفة القراءة: موجز كل دولة من أدوات الأطلس كلها، وبطاقات الموجز. يُبنى من depth.json وforesight.json وrelations/ وNatural Earth.",
                      "years": DEP["_meta"]["years"], "regions": REG, "scenarios": FOR["_meta"]["scenarios"], "scenario_counts": counts,
                      "experimental": FOR["_meta"].get("experimental"), "split": FOR["_meta"]["split"], "insights": insights, "entities": ents,
                      "trade_year": RI["_meta"]["trade_years"][1], "profile_date": PROFILE_DATE, "conflict_end": end, "backtest": json.loads((ROOT / "analysis/backtest/summary.json").read_text(encoding="utf-8")), "featured_blocs": FEATURED_BLOCS,
                      "grade_scale": {k: GRADE_SCALE[k] for k in ("source", "info", "scope_note")},
                      "knots_en": {k["id"]: k["en"] for k in json.loads((ROOT / "scripts/config/knots.json").read_text(encoding="utf-8"))["knots"]},
                      "detail": "تفاصيل كل دولة في d/<ID>.json: " + "، ".join(DETAIL)},
            "countries": countries},
        "shapes.json": shapes,
        "blocs.json": blocs,
        "sources.json": sources_doc(),
        "verified.json": verified_log(countries, orgs),
        "events.json": events,
        "energy.json": energy,
        **details,
    }


files = main()
bad = [f"d/{f.name} (زائد)" for f in sorted((OUT / "d").glob("*.json")) if f"d/{f.name}" not in files] if CHECK and (OUT / "d").exists() else []
if not CHECK and (OUT / "d").exists():
    for f in (OUT / "d").glob("*.json"):
        if f"d/{f.name}" not in files:
            f.unlink()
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
    if bad:
        sys.exit(f"web/data/rr لا يطابق المصدر ({', '.join(bad[:8])}{'…' if len(bad) > 8 else ''}): شغّل python3 -I scripts/build_reading_room.py")
    print(f"غرفة القراءة: مطابقة ({len(files['countries.json']['countries'])} دولة)")
else:
    print(f"كُتب web/data/rr: {len(files['countries.json']['countries'])} دولة، {len(files['shapes.json'])} شكلاً")
