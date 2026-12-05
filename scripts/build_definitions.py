# يبني أجزاء web/data/names/defs/NN.json: تعريف وافٍ لكل اسم في كل خريطة، مختار لسنة تلك الخريطة.
#
# لماذا مسار جديد: التعريف القديم كان (1) مربوطاً بالاسم لا بالسنة في entity_info.json، فتأخذ «Egypt» سنة 1000 ق.م
# تعريف مصر الحديثة، و(2) يشترط تطابق الاسم الإنجليزي حرفياً مع صنف محدد في entity_defs.json، فبقي 772 اسماً من 1450
# بلا تعريف (الكيميريون، ومروي، والأنباط، وكوغوريو...)، و(3) يكتفي بسطر الوصف من ويكي بيانات.
#
# الربط (لكل اسم في كل سنة):
#   المرشحون بالترتيب: تثبيت معلن (entity_defs_overrides.json)، ثم معرّف الاسم المسجَّل في التسميات، ثم عنوان مقالة
#   ويكيبيديا الإنجليزية بالاسم وصيغه (مع تتبّع التحويلات، فيجد «Nabatean Kingdom» و«Koguryo»)، ثم ما في entity_info
#   وentity_defs، ثم نتائج البحث في ويكيبيديا. ويُقبل أول مرشح صالح:
#   - ليس صفحة توضيح، ولا شخصاً، ولا عملاً فنياً، ولا اسم علم، ولا قائمة.
#   - سنة الخريطة في مدته إن كانت له مدة (بتسامح يتسع كلما بعد الزمن، لأن الخرائط القديمة تقريبية).
#   - «بلد» أو «دولة ذات سيادة» بلا تواريخ لا يُقبل لسنة قبل 1800، فهو وصف لحاضر لا لماضٍ.
# المحتوى (لكل عنصر مختار):
#   - ملخص مقالته من ويكيبيديا العربية (فقرة المقدمة، CC BY-SA 4.0)، وإلا من الإنجليزية معلَّماً بأنه إنجليزي.
#   - وصفه ومدته وأبعاده (العاصمة، والحكم، واللغة، والدين، والسلف والخلف) من ويكي بيانات (CC0).
#
# اللقطة: كل ما يُجلب يُحفظ في data/raw/wikimedia/definitions_snapshot.json، فيُبنى الملف بلا شبكة ونتائجه ثابتة.
# الطلبات مجمّعة (50 عنواناً أو عنصراً في الطلب) وبطيئة، احتراماً لحدود ويكيميديا.
# الاستعمال: python3 -I scripts/build_definitions.py [--check | --refresh]
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "web/data/names/defs"
OLD_OUT = ROOT / "web/data/names/definitions.json"
SHARDS = 64
SNAP = ROOT / "data/raw/wikimedia/definitions_snapshot.json"
UA = "al-atlas-definitions/1.0 (https://github.com/aabdulladel-bot/al-atlas-al-shamil)"
CHECK = "--check" in sys.argv
REFRESH = "--refresh" in sys.argv
PAUSE = 0.5  # ثوانٍ بين طلبات QLever

OVR = json.loads((ROOT / "scripts/config/entity_defs_overrides.json").read_text(encoding="utf-8"))
PIN, REJECT, PREFER = OVR.get("pin_years", {}), OVR.get("reject_items", {}), OVR.get("prefer_items", {})
GAPS, ALLOW = OVR.get("gap_years", {}), OVR.get("allow_outside", {})
FIX = {k: v for k, v in OVR.get("title_fixes", {}).items() if not k.startswith("_")}
INFO = json.loads((ROOT / "web/data/names/entity_info.json").read_text(encoding="utf-8"))["entities"]
DEFS = json.loads((ROOT / "web/data/names/entity_defs.json").read_text(encoding="utf-8"))
COLLECTIVE = DEFS.get("collective", {})

# أصناف لا تكون تعريفاً لكيان على الخريطة
BAD = {"Q4167410": "صفحة توضيح", "Q5": "شخص", "Q101352": "اسم عائلة", "Q202444": "اسم علم", "Q12308941": "اسم علم مذكر",
       "Q11879590": "اسم علم مؤنث", "Q16521": "مرتبة تصنيفية", "Q11424": "فيلم", "Q215380": "فرقة", "Q482994": "ألبوم",
       "Q7366": "أغنية", "Q13406463": "قائمة", "Q5398426": "مسلسل", "Q7725634": "عمل أدبي", "Q571": "كتاب",
       "Q47461344": "عمل مكتوب", "Q4830453": "شركة", "Q3305213": "لوحة", "Q4167836": "تصنيف", "Q17442446": "صفحة داخلية",
       "Q15632617": "شخصية خيالية", "Q105543609": "عمل موسيقي", "Q134556": "أغنية منفردة", "Q4502142": "عمل فني",
       "Q1190554": "حدث", "Q178561": "معركة", "Q13442814": "مقالة علمية", "Q3331189": "طبعة"}
MODERN = {"Q6256", "Q3624078"}  # بلد، دولة ذات سيادة
TIME_START = ("P571", "P580")
TIME_END = ("P576", "P582")
DIMS = {"capital": ("P36", "العاصمة"), "gov": ("P122", "شكل الحكم"), "lang": ("P37", "اللغة الرسمية"),
        "lang_used": ("P2936", "اللغات المستعملة"), "religion": ("P140", "الدين"), "replaces": ("P1365", "حلّ محل"),
        "replaced_by": ("P1366", "حلّ محله"), "follows": ("P155", "سبقه"), "followed_by": ("P156", "تلاه")}
KEEP = {"P31", *TIME_START, *TIME_END, *[p for p, _ in DIMS.values()]}

snap = {} if REFRESH or not SNAP.exists() else json.loads(SNAP.read_text(encoding="utf-8"))
for k in ("titles", "search", "items", "labels", "x_ar", "x_en"):
    snap.setdefault(k, {})
stats = {"requests": 0}


def need_network(what):
    if CHECK:
        sys.exit(f"اللقطة ناقصة ({what})، و--check لا يستعمل الشبكة. شغّل البناء بلا --check ليكملها.")


def save_snap():
    SNAP.parent.mkdir(parents=True, exist_ok=True)
    SNAP.write_text(json.dumps(snap, ensure_ascii=False, sort_keys=True, indent=0) + "\n", encoding="utf-8")


def http_json(url, data=None, headers=None):
    """طلب JSON بإعادة محاولة متدرجة؛ 404 يعني «لا صفحة» فيعود None."""
    for attempt in range(6):
        try:
            req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, **(headers or {})})
            with urllib.request.urlopen(req, timeout=90) as r:
                out = json.load(r)
            stats["requests"] += 1
            time.sleep(PAUSE)
            return out
        except urllib.error.HTTPError as e:
            if e.code == 404:
                stats["requests"] += 1
                time.sleep(PAUSE)
                return None
            wait = 60 * (attempt + 1) if e.code == 429 else 8 * (attempt + 1)
            print(f"  {url[:70]}: {e.code}، انتظار {wait} ثانية", flush=True)
            time.sleep(wait)
        except Exception as e:  # noqa: BLE001
            print(f"  {url[:70]}: {e}", flush=True)
            time.sleep(8 * (attempt + 1))
    raise RuntimeError(f"تعذّر الطلب: {url[:90]}")


QLEVER = "https://qlever.dev/api/wikidata"
QPFX = ("PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wdt: <http://www.wikidata.org/prop/direct/> "
        "PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> PREFIX schema: <http://schema.org/> ")


# خدمة ويكي بيانات الرسمية للاستعلام نفسه عن الأسماء البديلة: البيانات نفسها (CC0)، والبحث بالنص الحرفي مفهرس فيها
# فيُجاب في أقل من ثانية، بينما يرده QLever بحد الطلبات لثقله
WDQS = "https://query.wikidata.org/sparql"


DBPEDIA = "https://qlever.dev/api/dbpedia"
DPFX = ("PREFIX dbo: <http://dbpedia.org/ontology/> PREFIX owl: <http://www.w3.org/2002/07/owl#> ")


def sparql(q, endpoint=QLEVER, pfx=QPFX):
    d = http_json(endpoint, data=urllib.parse.urlencode({"query": pfx + q}).encode(),
                  headers={"Accept": "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded"})
    return (d or {}).get("results", {}).get("bindings", [])


def chunks(xs, n):
    for i in range(0, len(xs), n):
        yield xs[i:i + n]


# ---------- 1. أسماء الخرائط وسنواتها ----------
def map_names():
    names = {}
    for f in sorted((ROOT / "web/data/borders").glob("labels_*.json")) + [ROOT / "web/data/borders/modern_labels.json"]:
        y = "modern" if f.name == "modern_labels.json" else f.stem.split("_", 1)[1]
        for lab in json.loads(f.read_text(encoding="utf-8"))["labels"]:
            n = lab["en"]
            e = names.setdefault(n, {"years": [], "qid": None, "ar": None})
            if y not in e["years"]:
                e["years"].append(y)
            e["qid"] = e["qid"] or lab.get("qid")
            e["ar"] = e["ar"] or lab.get("ar")
    return names


def is_ancient(e):
    return any(y != "modern" and int(y) < 500 for y in e["years"])


def year_num(y):
    return 2025 if y == "modern" else int(y)


def variants(n, ancient=False):
    b = re.sub(r"\s+", " ", n).strip()
    out = [FIX[n]["t"]] if n in FIX else []
    out.append(b)
    m = re.match(r"^(.*) (Kingdom|Empire|Sultanate|Khanate|Caliphate|Emirate|Confederacy|Confederation)$", b)
    if m:
        out += [f"{m.group(2)} of {m.group(1)}", m.group(1)]
    if re.search(r" Culture$", b):
        out.append(b[:-8] + " culture")
    # صيغ عامة لاسم مجرد («Kush» صفحة توضيح، ومقالتها «Kingdom of Kush»)
    if not m and not re.search(r"(culture|Culture|people|tribes|of )", b):
        out += [f"Kingdom of {b}", f"{b} Empire", f"{b} Kingdom", f"{b} people"]
    if ancient and not b.startswith("Ancient "):
        out.append("Ancient " + b)
    return list(dict.fromkeys(out))


# ---------- 2. عناوين ويكيبيديا الإنجليزية بالاسم وصيغه (مجمّعة، مع التحويلات) ----------
def dbr(title):
    """مورد DBpedia لعنوان مقالة ويكيبيديا الإنجليزية."""
    t = title.strip().replace(" ", "_")
    return "<http://dbpedia.org/resource/" + urllib.parse.quote(t[:1].upper() + t[1:], safe="_()',-.:!&*+;=@~") + ">"


def lookup_titles(titles):
    """العنوان: يتبع التحويل، ويعلّم صفحة التوضيح، ويأخذ معرّف ويكي بيانات (owl:sameAs). مجمّعاً عبر QLever."""
    todo = [t for t in dict.fromkeys(titles) if t not in snap["titles"]]
    if todo:
        need_network(f"{len(todo)} عنواناً")
    for i, batch in enumerate(chunks(todo, 120)):
        iri = {dbr(t): t for t in batch}
        final = {k: k for k in iri}
        for b in sparql(f"SELECT ?s ?t WHERE {{ VALUES ?s {{ {' '.join(iri)} }} ?s dbo:wikiPageRedirects ?t }}", DBPEDIA, DPFX):
            final["<" + b["s"]["value"] + ">"] = "<" + b["t"]["value"] + ">"
        targets = " ".join(sorted(set(final.values())))
        qid_of, dis = {}, set()
        for b in sparql(f"SELECT DISTINCT ?t ?w WHERE {{ VALUES ?t {{ {targets} }} ?t owl:sameAs ?w . "
                        f"FILTER(STRSTARTS(STR(?w), \"http://www.wikidata.org/entity/\")) }}", DBPEDIA, DPFX):
            qid_of["<" + b["t"]["value"] + ">"] = b["w"]["value"].rsplit("/", 1)[-1]
        for b in sparql(f"SELECT DISTINCT ?t WHERE {{ VALUES ?t {{ {targets} }} ?t dbo:wikiPageDisambiguates ?x }}", DBPEDIA, DPFX):
            dis.add("<" + b["t"]["value"] + ">")
        for k, t in iri.items():
            f = final[k]
            q = qid_of.get(f)
            snap["titles"][t] = {"final": urllib.parse.unquote(f[1:-1].rsplit("/", 1)[-1]).replace("_", " ") if (q or f in dis) else None,
                                 "q": q, "dis": f in dis}
        print(f"العناوين {min((i + 1) * 120, len(todo))}/{len(todo)}", flush=True)
        save_snap()


def search_titles(names):
    """احتياط بلا محرك بحث: مطابقة الاسم باسم عنصر في ويكي بيانات أو أحد أسمائه البديلة (حرفياً، بالإنجليزية).
    يُسأل عنها خدمة ويكي بيانات الرسمية (WDQS). --no-search: يُسجَّل ما لم يُطابَق بعد قائمةً فارغة، لبناء بلا شبكة لهذه المرحلة."""
    todo = [n for n in names if n not in snap["search"]]
    if "--no-search" in sys.argv:
        for n in todo:
            snap["search"][n] = []
        todo = []
    if todo:
        need_network(f"مطابقة {len(todo)} اسماً")
    for batch in chunks(todo, 60):
        vals = " ".join(json.dumps(n) + "@en" for n in batch)
        got = {n: [] for n in batch}
        for b in sparql(f"SELECT ?l ?item WHERE {{ VALUES ?l {{ {vals} }} ?item rdfs:label|<http://www.w3.org/2004/02/skos/core#altLabel> ?l }} LIMIT 3000", WDQS):
            n = b["l"]["value"]
            q = _q(b["item"]["value"])
            if n in got and q not in got[n]:
                got[n].append(q)
        snap["search"].update(got)
        save_snap()


# ---------- 3. عناصر ويكي بيانات (مجمّعة) ----------
def _q(uri):
    return uri.rsplit("/", 1)[-1] if uri else None


def fetch_items(qs):
    todo = [q for q in dict.fromkeys(qs) if q and re.match(r"^Q\d+$", q) and q not in snap["items"]]
    if todo:
        need_network(f"{len(todo)} عنصراً")
    props = " ".join(f"wdt:{p}" for p in sorted(KEEP))
    for i, batch in enumerate(chunks(todo, 80)):
        vals = " ".join(f"wd:{q}" for q in batch)
        got = {q: {"labels": {}, "desc": {}, "sw": {}, "claims": {}, "missing": True} for q in batch}
        for b in sparql(f"SELECT ?item ?l ?d ?ar ?en WHERE {{ VALUES ?item {{ {vals} }} "
                        f"OPTIONAL {{ ?item rdfs:label ?l . FILTER(LANG(?l) IN ('ar','en')) }} "
                        f"OPTIONAL {{ ?item schema:description ?d . FILTER(LANG(?d) IN ('ar','en')) }} "
                        f"OPTIONAL {{ ?a schema:about ?item ; schema:isPartOf <https://ar.wikipedia.org/> ; schema:name ?ar }} "
                        f"OPTIONAL {{ ?e schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?en }} }}"):
            it = got[_q(b["item"]["value"])]
            it["missing"] = False
            for k, dst in (("l", "labels"), ("d", "desc")):
                if k in b:
                    it[dst][b[k]["xml:lang"]] = b[k]["value"]
            if "ar" in b:
                it["sw"]["arwiki"] = b["ar"]["value"]
            if "en" in b:
                it["sw"]["enwiki"] = b["en"]["value"]
        for b in sparql(f"SELECT ?item ?p ?v WHERE {{ VALUES ?item {{ {vals} }} VALUES ?p {{ {props} }} ?item ?p ?v }}"):
            it = got[_q(b["item"]["value"])]
            it["missing"] = False
            p = _q(b["p"]["value"])
            v = b["v"]["value"]
            v = _q(v) if v.startswith("http://www.wikidata.org/entity/") else v if re.match(r"^-?\d+-", v) else None
            if v is not None and v not in it["claims"].setdefault(p, []):
                it["claims"][p].append(v)
        snap["items"].update(got)
        print(f"العناصر {min((i + 1) * 80, len(todo))}/{len(todo)}", flush=True)
        save_snap()


def fetch_labels(qs):
    todo = [q for q in dict.fromkeys(qs) if q and re.match(r"^Q\d+$", q) and q not in snap["labels"] and q not in snap["items"]]
    if todo:
        need_network(f"أسماء {len(todo)} عنصراً")
    for batch in chunks(todo, 150):
        vals = " ".join(f"wd:{q}" for q in batch)
        got = {q: {} for q in batch}
        for b in sparql(f"SELECT ?item ?l WHERE {{ VALUES ?item {{ {vals} }} ?item rdfs:label ?l . FILTER(LANG(?l) IN ('ar','en')) }}"):
            got[_q(b["item"]["value"])][b["l"]["xml:lang"]] = b["l"]["value"]
        snap["labels"].update(got)


# ---------- 4. ملخصات ويكيبيديا (مقدمة المقالة) ----------
def fetch_extracts(qs):
    """مقدمة المقالة بالعربية والإنجليزية من DBpedia (مستخرجة من ويكيبيديا)، بمعرّف ويكي بيانات."""
    todo = [q for q in dict.fromkeys(qs) if q and q not in snap["x_ar"]]
    if todo:
        need_network(f"مقدمات {len(todo)} عنصراً")
    for i, batch in enumerate(chunks(todo, 100)):
        vals = " ".join(f"<http://www.wikidata.org/entity/{q}>" for q in batch)
        got_ar, got_en = {q: "" for q in batch}, {q: "" for q in batch}
        for b in sparql(f"SELECT ?w ?a WHERE {{ VALUES ?w {{ {vals} }} ?r owl:sameAs ?w ; dbo:abstract ?a . FILTER(LANG(?a) IN (\"ar\", \"en\")) }}", DBPEDIA, DPFX):
            q = b["w"]["value"].rsplit("/", 1)[-1]
            (got_ar if b["a"]["xml:lang"] == "ar" else got_en)[q] = b["a"]["value"]
        snap["x_ar"].update(got_ar)
        snap["x_en"].update(got_en)
        print(f"المقدمات {min((i + 1) * 100, len(todo))}/{len(todo)}", flush=True)
        save_snap()


def trim(text, limit=900):
    """فقرة المقدمة، أو فقرتان إن كانت الأولى قصيرة، مقطوعة عند نهاية جملة."""
    paras = [p.strip() for p in (text or "").split("\n") if p.strip()]
    if not paras:
        return ""
    out = paras[0]
    if len(out) < 260 and len(paras) > 1:
        out += "\n" + paras[1]
    if len(out) <= limit:
        return out
    cut = out[:limit]
    # نهاية جملة تامة أولاً؛ فإن لم توجد في النصف الثاني قُطع عند الفاصلة المنقوطة أو المسافة، وخُتم بعلامة الحذف
    m = max(cut.rfind(". "), cut.rfind("۔"), cut.rfind(".\n"), cut.rfind(".") if cut.endswith(".") else -1)
    if m > limit * 0.5:
        return cut[: m + 1].strip()
    m = max(cut.rfind("؛"), cut.rfind(";"), cut.rfind("، "), cut.rfind(" "))
    return (cut[:m] if m > limit * 0.5 else cut).rstrip(" ،,؛;") + "…"


# ---------- 5. الصلاحية والاختيار ----------
def years_of(item, props, pick):
    ys = []
    for p in props:
        for t in item["claims"].get(p, []):
            m = re.match(r"^([+-]?\d+)-", t or "")
            if m:
                ys.append(int(m.group(1)))
    return pick(ys) if ys else None


def tolerance(y):
    return 150 if y < -1000 else 80 if y < 0 else 40 if y < 1500 else 20


def check(q, name, ykey):
    """(صالح؟، سبب الرفض)"""
    it = snap["items"].get(q)
    if not it or it.get("missing"):
        return False, "عنصر غير موجود"
    if q in REJECT.get(name, {}):
        return False, REJECT[name][q]
    types = set(it["claims"].get("P31", []))
    bad = types & set(BAD)
    if bad:
        return False, BAD[next(iter(bad))]
    y = year_num(ykey)
    start, end = years_of(it, TIME_START, min), years_of(it, TIME_END, max)
    tol = tolerance(y)
    if ALLOW.get(name, {}).get(str(ykey)):
        return True, ""
    if start is not None and y < start - tol:
        return False, f"يبدأ سنة {start}"
    if end is not None and y > end + tol:
        return False, f"ينتهي سنة {end}"
    if start is None and end is None and types & MODERN and y < 1800:
        return False, "بلد بلا تواريخ يصف حاضره"
    return True, ""


def candidates(name, e, ykey):
    out = []
    pin = PIN.get(name, {}).get(str(ykey))
    if pin:
        return [("pin", pin["q"])]
    out += [("prefer", q) for q in PREFER.get(name, {})]
    if e["qid"]:
        out.append(("label", e["qid"]))
    for t in variants(name, is_ancient(e)):
        r = snap["titles"].get(t)
        if r and r["q"] and not r["dis"]:
            out.append(("fix" if FIX.get(name, {}).get("t") == t else "title", r["q"]))
    if INFO.get(name, {}).get("q"):
        out.append(("info", INFO[name]["q"]))
    slot = DEFS.get("entities", {}).get(name, {}).get("by_year", {}).get(str(ykey))
    if slot and slot.get("q"):
        out.append(("defs", slot["q"]))
    for q in snap["search"].get(name, []):
        out.append(("label", q))
    seen, uniq = set(), []
    for src, q in out:
        if q not in seen:
            seen.add(q)
            uniq.append((src, q))
    return uniq


def resolve(names):
    res, why_not = {}, {}
    for name, e in names.items():
        if name in COLLECTIVE:
            continue
        for y in e["years"]:
            if GAPS.get(name, {}).get(str(y)):
                why_not.setdefault(name, {})[y] = GAPS[name][str(y)]
                continue
            chosen, rejected = None, []
            for src, q in candidates(name, e, y):
                ok, why = check(q, name, y)
                if ok:
                    chosen = (src, q)
                    break
                rejected.append(f"{q}: {why}")
            if chosen:
                res.setdefault(name, {})[y] = {"q": chosen[1], "m": chosen[0], **({"why": FIX[name]["why"]} if chosen[0] == "fix" else {})}
            else:
                why_not.setdefault(name, {})[y] = "لا مرشح صالح" + (f" (رُفض: {'، '.join(rejected[:3])})" if rejected else "")
    return res, why_not


# ---------- التشغيل ----------
names = map_names()
plain = [n for n in names if n not in COLLECTIVE]
lookup_titles([t for n in plain for t in variants(n, is_ancient(names[n]))])
seed = [q for n in plain for q in [names[n]["qid"], INFO.get(n, {}).get("q")] if q]
seed += [s["q"] for n in plain for s in DEFS.get("entities", {}).get(n, {}).get("by_year", {}).values() if s and s.get("q")]
seed += [p["q"] for n in PIN.values() for p in n.values()] + [q for n in PREFER.values() for q in n]
seed += [r["q"] for t, r in snap["titles"].items() if r.get("q")]
fetch_items(seed)
res, why_not = resolve(names)
# البحث احتياط لما بقي بلا تعريف
left = sorted({n for n in why_not if n in plain and not all(GAPS.get(n, {}).get(str(y)) for y in why_not[n])})
search_titles(left)
fetch_items([q for n in left for q in snap["search"].get(n, [])])
res, why_not = resolve(names)

chosen = sorted({s["q"] for ys in res.values() for s in ys.values()})
fetch_labels([v for q in chosen for p, _ in DIMS.values() for v in snap["items"][q]["claims"].get(p, [])] +
             [t for q in chosen for t in snap["items"][q]["claims"].get("P31", [])])
fetch_extracts(chosen)
if not CHECK:
    save_snap()


def lab(q):
    l = snap["items"].get(q, {}).get("labels") or snap["labels"].get(q) or {}
    return {k: l[k] for k in ("ar", "en") if k in l}


items = {}
for q in chosen:
    it = snap["items"][q]
    ar_t, en_t = it["sw"].get("arwiki"), it["sw"].get("enwiki")
    x_ar = trim(snap["x_ar"].get(q, ""))
    x_en = "" if x_ar else trim(snap["x_en"].get(q, ""))
    dims = {k: [lab(v) for v in it["claims"].get(p, [])[:4]] for k, (p, _) in DIMS.items() if it["claims"].get(p)}
    items[q] = {k: v for k, v in {
        "ar": it["labels"].get("ar"), "en": it["labels"].get("en"),
        "d_ar": it["desc"].get("ar"), "d_en": it["desc"].get("en"),
        "x_ar": x_ar or None, "x_en": x_en or None,
        "wp_ar": ar_t, "wp_en": en_t,
        "from": years_of(it, TIME_START, min), "to": years_of(it, TIME_END, max),
        "types": [lab(t) for t in it["claims"].get("P31", [])[:3]],
        "dims": dims or None,
    }.items() if v not in (None, [], "")}

total = sum(len(e["years"]) for n, e in names.items() if n not in COLLECTIVE)
done = sum(len(v) for v in res.values())
rich = sum(1 for ys in res.values() for s in ys.values() if items[s["q"]].get("x_ar") or items[s["q"]].get("x_en"))
out = {
    "_meta": {
        "built_by": "scripts/build_definitions.py من اللقطة data/raw/wikimedia/definitions_snapshot.json",
        "licence": "الملخصات من ويكيبيديا (CC BY-SA 4.0) بإسناد مقالتها في كل بطاقة؛ والوصف والمدة والأبعاد من ويكي بيانات (CC0).",
        "rule": "العنصر مختار لكل اسم في كل سنة خريطة: لا صفحة توضيح، ولا عنصر لا تقع سنة الخريطة في مدته.",
        "dims_labels": {k: lab_ for k, (_, lab_) in DIMS.items()},
        "counts": {"names": len(plain), "name_years": total, "defined": done, "with_summary": rich,
                   "undefined": total - done, "collective": len([n for n in names if n in COLLECTIVE])},
    },
    "names": {n: res[n] for n in sorted(res)},
    "gaps": {n: why_not[n] for n in sorted(why_not)},
    "items": items,
}
# الملف الواحد (1.5 م.ب، 430 ك.ب مضغوطاً) كان يُحمَّل كله لبطاقة واحدة فيتأخر التعريف ثواني.
# فيُقسَّم أجزاءً بحسب اسم الكيان: البطاقة تطلب جزء اسمها وحده (نحو 7 ك.ب مضغوطاً)، وفيه عناصره كاملة.
# ودالة التوزيع مطابقة لـ defShard في web/app.js: h = h*31 + رمز الحرف، بقسمة 2^32، ثم باقي القسمة على SHARDS.
def shard_of(name):
    h = 0
    for c in name:
        h = (h * 31 + ord(c)) & 0xFFFFFFFF
    return h % SHARDS

meta = dict(out["_meta"], shards=SHARDS, shard_rule="h = h*31 + رمز الحرف بقسمة 2^32، والجزء h % shards؛ مطابقة لـ defShard في web/app.js")
parts = {i: {"_meta": meta, "names": {}, "gaps": {}, "items": {}} for i in range(SHARDS)}
for n, ys in out["names"].items():
    part = parts[shard_of(n)]
    part["names"][n] = ys
    for s_ in ys.values():
        part["items"][s_["q"]] = items[s_["q"]]
for n, ys in out["gaps"].items():
    parts[shard_of(n)]["gaps"][n] = ys
texts = {OUT_DIR / f"{i:02d}.json": json.dumps(parts[i], ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n" for i in range(SHARDS)}
existing = set(OUT_DIR.glob("*.json")) if OUT_DIR.exists() else set()
if CHECK:
    stale = [str(f.relative_to(ROOT)) for f, t in texts.items() if not f.exists() or f.read_text(encoding="utf-8") != t]
    extra = [str(f.relative_to(ROOT)) for f in existing - set(texts)]
    if stale or extra or OLD_OUT.exists():
        sys.exit(f"أجزاء التعريفات في web/data/names/defs لا تطابق مولّدها من اللقطة ({len(stale)} مختلف، {len(extra)} زائد"
                 f"{'، والملف القديم definitions.json باقٍ' if OLD_OUT.exists() else ''}): شغّل python3 -I scripts/build_definitions.py")
    print(f"التعريفات: مطابقة ({done} من {total} اسماً-سنة معرّفة، {rich} بملخص، في {SHARDS} جزءاً)")
else:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for f in existing - set(texts):
        f.unlink()
    for f, t in texts.items():
        f.write_text(t, encoding="utf-8")
    if OLD_OUT.exists():
        OLD_OUT.unlink()
    sizes = sorted(len(t.encode("utf-8")) for t in texts.values())
    print(f"كُتب {OUT_DIR}: {done} من {total} اسماً-سنة معرّفة، {rich} بملخص، في {SHARDS} جزءاً "
          f"(أكبرها {sizes[-1] // 1024} ك.ب، ووسيطها {sizes[len(sizes) // 2] // 1024} ك.ب)، والطلبات {stats['requests']}")
