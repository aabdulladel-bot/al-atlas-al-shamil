"""يجلب من ويكي بيانات (CC0) ملامح الدول ذات السيادة اليوم وعضوياتها في المنظمات الدولية، إلى data/raw/wikidata/:

- state_profile.csv: لكل دولة (رمز ISO3، P298): شكل الحكم (P122)، ورئيس الدولة (P35)، ورئيس الحكومة (P6)، واللغات الرسمية
  (P37)، والعاصمة (P36)، والعملة (P38)، بأسمائها العربية إن وُجدت وإلا الإنجليزية. ما في ويكي بيانات يوم الجلب،
  وقد يتأخر عن تغيّر المناصب.
- memberships.csv: كل عضوية قائمة لدولة في منظمة، من الجهتين: «عضو في» على الدولة (P463)، و«يضم» على المنظمة (P527)
  للمنظمات التي لها عضو واحد على الأقل بالطريقة الأولى (فلا تدخل الأقاليم الجغرافية). وتُستبعد العضوية المنتهية (لها
  تاريخ نهاية P582)، والمهملة الرتبة، وأدوار غير العضوية الكاملة (مراقب، ومرشح، ودولة مشاركة، وعضو منتسب) في P2868 وP3831 وP1552.
  السبب: كثير من التكتلات تسجّل أعضاءها على المنظمة لا على الدول (مجلس التعاون الخليجي: ثلاثة أعضاء بالطريقة الأولى وحدها).
الاستعمال: python3 -I scripts/fetch_state_profile.py
"""
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/raw/wikidata"
UA = "AlAtlasAlShamil/0.1 (https://github.com/aabdulladel-bot/al-atlas-al-shamil; non-commercial research)"
PROFILE = """SELECT ?iso ?prop ?val ?valAr ?valEn WHERE {
  ?c wdt:P31 wd:Q3624078 ; wdt:P298 ?iso .
  VALUES (?p ?prop) { (wdt:P122 "government") (wdt:P35 "head_of_state") (wdt:P6 "head_of_government") (wdt:P37 "official_language") (wdt:P36 "capital") (wdt:P38 "currency") }
  ?c ?p ?val .
  OPTIONAL { ?val rdfs:label ?valAr FILTER(LANG(?valAr) = "ar") }
  OPTIONAL { ?val rdfs:label ?valEn FILTER(LANG(?valEn) = "en") }
} ORDER BY ?iso ?prop ?val"""
NOT_MEMBER = "wd:Q818553 wd:Q54875338 wd:Q1138279 wd:Q47165448"  # مراقب، مرشح، دولة مشاركة، عضو منتسب
STATEMENT = f"""?st wikibase:rank ?rk . FILTER(?rk != wikibase:DeprecatedRank)
  FILTER NOT EXISTS {{ ?st pq:P582 ?end }}
  FILTER NOT EXISTS {{ VALUES ?role {{ {NOT_MEMBER} }} {{ ?st pq:P2868 ?role }} UNION {{ ?st pq:P3831 ?role }} UNION {{ ?st pq:P1552 ?role }} }}"""
MEMBERS = f"""SELECT DISTINCT ?iso ?org ?orgAr ?orgEn WHERE {{
  ?c wdt:P31 wd:Q3624078 ; wdt:P298 ?iso ; p:P463 ?st . ?st ps:P463 ?org .
  {STATEMENT}
  OPTIONAL {{ ?org rdfs:label ?orgAr FILTER(LANG(?orgAr) = "ar") }}
  OPTIONAL {{ ?org rdfs:label ?orgEn FILTER(LANG(?orgEn) = "en") }}
}} ORDER BY ?iso ?org"""
HAS_PART = f"""SELECT DISTINCT ?iso ?org WHERE {{
  ?c wdt:P31 wd:Q3624078 ; wdt:P298 ?iso . ?org p:P527 ?st . ?st ps:P527 ?c .
  {STATEMENT}
}} ORDER BY ?iso ?org"""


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
    for f in ("state_profile.csv", "memberships.csv"):
        print("كُتب", OUT / f, (OUT / f).stat().st_size)


if __name__ == "__main__":
    main()
