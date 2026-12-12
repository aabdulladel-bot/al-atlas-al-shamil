"""يجلب من ويكي بيانات (CC0) ملامح الدول ذات السيادة اليوم وعضوياتها في المنظمات الدولية، إلى data/raw/wikidata/:

- state_profile.csv: لكل دولة (رمز ISO3، P298): شكل الحكم (P122)، ورئيس الدولة (P35)، ورئيس الحكومة (P6)، واللغات الرسمية
  (P37)، والعاصمة (P36)، والعملة (P38)، بأسمائها العربية إن وُجدت وإلا الإنجليزية. ما في ويكي بيانات يوم الجلب،
  وقد يتأخر عن تغيّر المناصب.
- memberships.csv: كل عضوية قائمة لدولة في منظمة، من الجهتين: «عضو في» على الدولة (P463)، و«يضم» على المنظمة (P527)
  للمنظمات التي لها عضو واحد على الأقل بالطريقة الأولى (فلا تدخل الأقاليم الجغرافية). وتُستبعد العضوية المنتهية (لها
  تاريخ نهاية P582)، والمهملة الرتبة، وأدوار غير العضوية الكاملة (مراقب، ومرشح، ودولة مشاركة، وعضو منتسب) في P2868 وP3831 وP1552.
  السبب: كثير من التكتلات تسجّل أعضاءها على المنظمة لا على الدول (مجلس التعاون الخليجي: ثلاثة أعضاء بالطريقة الأولى وحدها).
  وتُستبعد المنظمات المنحلّة (لها تاريخ انحلال P576)، كعصبة الأمم وسياتو وبعثة دارفور، فلا تُعرض عضويةً قائمة.
- الدول: كل عنصر «دولة ذات سيادة» (Q3624078) له رمز P298، وما في ISO_ALIAS لدولة سيادية لا يحمل عنصرها الرمز
  (مملكة الدنمارك Q756617 بلا P298، والرمز DNK على عنصر «الدنمارك» Q35 غير المصنّف دولةً ذات سيادة).
- org_meta.csv: لكل منظمة في سجل العضويات: هل هي من منظومة الأمم المتحدة (P31 وكالة متخصصة Q15925165 أو منظمة
  أنشأتها الأمم المتحدة Q15285626)، وآخر عدد أعضاء معلن مؤرَّخ (P2124 مع P585). سجل الأعضاء في ويكي بيانات ناقص لكثير
  من المنظمات العالمية (صندوق النقد الدولي: سبعة أعضاء مسجّلون)، فهذا ما يمنع عدّها «تكتلاً انتقائياً» بعددها المسجّل.
الاستعمال: python3 -I scripts/fetch_state_profile.py
"""
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/raw/wikidata"
UA = "AlAtlasAlShamil/0.1 (https://github.com/aabdulladel-bot/al-atlas-al-shamil; non-commercial research)"
ISO_ALIAS = {"Q756617": "DNK"}
# عضويات الدولة المسجّلة على عنصر «البلد المكوِّن» لا على عنصر المملكة: الاتحاد الأوروبي والناتو لهولندا على Q55 (66 منظمة)
# لا على Q29999 (23)، ولبعض عضويات الدنمارك على Q35. تُضم إلى عضويات الدولة نفسها، ولا تدخل ملامح الحكم
MEMBER_ALIAS = {"Q35": "DNK", "Q55": "NLD"}
STATE = "{ ?c wdt:P31 wd:Q3624078 ; wdt:P298 ?iso . } UNION { VALUES (?c ?iso) { " + " ".join(
    f'(wd:{q} "{iso}")' for q, iso in ISO_ALIAS.items()) + " } }"
MSTATE = "{ ?c wdt:P31 wd:Q3624078 ; wdt:P298 ?iso . } UNION { VALUES (?c ?iso) { " + " ".join(
    f'(wd:{q} "{iso}")' for q, iso in {**ISO_ALIAS, **MEMBER_ALIAS}.items()) + " } }"
PROFILE = """SELECT ?iso ?prop ?val ?valAr ?valEn WHERE {
  """ + STATE + """
  VALUES (?p ?prop) { (wdt:P122 "government") (wdt:P35 "head_of_state") (wdt:P6 "head_of_government") (wdt:P37 "official_language") (wdt:P36 "capital") (wdt:P38 "currency") }
  ?c ?p ?val .
  OPTIONAL { ?val rdfs:label ?valAr FILTER(LANG(?valAr) = "ar") }
  OPTIONAL { ?val rdfs:label ?valEn FILTER(LANG(?valEn) = "en") }
} ORDER BY ?iso ?prop ?val"""
NOT_MEMBER = "wd:Q818553 wd:Q54875338 wd:Q1138279 wd:Q47165448"  # مراقب، مرشح، دولة مشاركة، عضو منتسب
STATEMENT = f"""?st wikibase:rank ?rk . FILTER(?rk != wikibase:DeprecatedRank)
  FILTER NOT EXISTS {{ ?st pq:P582 ?end }}
  FILTER NOT EXISTS {{ VALUES ?role {{ {NOT_MEMBER} }} {{ ?st pq:P2868 ?role }} UNION {{ ?st pq:P3831 ?role }} UNION {{ ?st pq:P1552 ?role }} }}"""
MEMBERS = f"""SELECT DISTINCT ?iso ?org ?orgAr (COALESCE(?orgEn0, ?orgMul) AS ?orgEn) WHERE {{
  {MSTATE} ?c p:P463 ?st . ?st ps:P463 ?org .
  FILTER NOT EXISTS {{ ?org wdt:P576 ?dissolved }}
  {STATEMENT}
  OPTIONAL {{ ?org rdfs:label ?orgAr FILTER(LANG(?orgAr) = "ar") }}
  OPTIONAL {{ ?org rdfs:label ?orgEn0 FILTER(LANG(?orgEn0) = "en") }}
  OPTIONAL {{ ?org rdfs:label ?orgMul FILTER(LANG(?orgMul) = "mul") }}  # التسمية متعددة اللغات حين لا إنجليزية (مجلس سيرن)
}} ORDER BY ?iso ?org"""
HAS_PART = f"""SELECT DISTINCT ?iso ?org WHERE {{
  {MSTATE} ?org p:P527 ?st . ?st ps:P527 ?c .
  {STATEMENT}
}} ORDER BY ?iso ?org"""

UN_SYSTEM = "wd:Q15925165 wd:Q15285626"
ORG_META = """SELECT ?org ?un ?declared ?declared_date WHERE {{
  VALUES ?org {{ {orgs} }}
  OPTIONAL {{ VALUES ?t {{ """ + UN_SYSTEM + """ }} ?org wdt:P31 ?t . BIND(1 AS ?un) }}
  OPTIONAL {{ ?org p:P2124 ?s . ?s ps:P2124 ?declared ; pq:P585 ?declared_date ; wikibase:rank ?rk . FILTER(?rk != wikibase:DeprecatedRank) }}
}}"""


def get(q):
    url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": q})
    req = urllib.request.Request(url, headers={"Accept": "text/csv", "User-Agent": UA})
    return urllib.request.urlopen(req, timeout=300).read()


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "state_profile.csv").write_bytes(get(PROFILE))
    time.sleep(3)
    import csv
    import io
    rows = list(csv.DictReader(io.StringIO(get(MEMBERS).decode("utf-8"))))
    time.sleep(3)
    labels = {r["org"]: (r["orgAr"], r["orgEn"]) for r in rows}
    have = {(r["iso"], r["org"]) for r in rows}
    for r in csv.DictReader(io.StringIO(get(HAS_PART).decode("utf-8"))):
        if r["org"] in labels and (r["iso"], r["org"]) not in have:
            have.add((r["iso"], r["org"]))
            rows.append({"iso": r["iso"], "org": r["org"], "orgAr": labels[r["org"]][0], "orgEn": labels[r["org"]][1]})
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=["iso", "org", "orgAr", "orgEn"], lineterminator="\r\n")
    w.writeheader()
    w.writerows(sorted(rows, key=lambda r: (r["iso"], r["org"])))
    (OUT / "memberships.csv").write_bytes(buf.getvalue().encode("utf-8"))
    time.sleep(3)
    qs = sorted({r["org"].rsplit("/", 1)[1] for r in rows}, key=lambda q: int(q[1:]))
    meta = []
    for i in range(0, len(qs), 200):
        meta += list(csv.DictReader(io.StringIO(get(ORG_META.format(orgs=" ".join("wd:" + q for q in qs[i:i + 200]))).decode("utf-8"))))
        time.sleep(3)
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=["org", "un", "declared", "declared_date"], lineterminator="\r\n")
    w.writeheader()
    best = {}  # لكل منظمة: أحدث عدد معلن (أكبر P585)، وعلامة منظومة الأمم المتحدة
    for r in meta:
        o = best.setdefault(r["org"], {"org": r["org"], "un": "", "declared": "", "declared_date": ""})
        o["un"] = o["un"] or r["un"]
        if r["declared_date"] and r["declared_date"] > o["declared_date"]:
            o["declared"], o["declared_date"] = str(round(float(r["declared"]))), r["declared_date"][:10]
    w.writerows(sorted((o for o in best.values() if o["un"] or o["declared"]), key=lambda r: r["org"]))
    (OUT / "org_meta.csv").write_bytes(buf.getvalue().encode("utf-8"))
    for f in ("state_profile.csv", "memberships.csv", "org_meta.csv"):
        print("كُتب", OUT / f, (OUT / f).stat().st_size)


if __name__ == "__main__":
    main()
