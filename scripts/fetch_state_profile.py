"""يجلب من ويكي بيانات (CC0) ملامح الدول ذات السيادة اليوم وعضوياتها في المنظمات الدولية، إلى data/raw/wikidata/:

- state_profile.csv: لكل دولة (رمز ISO3، P298): شكل الحكم (P122)، ورئيس الدولة (P35)، ورئيس الحكومة (P6)، واللغات الرسمية
  (P37)، والعاصمة (P36)، والعملة (P38)، بأسمائها العربية إن وُجدت وإلا الإنجليزية. ما في ويكي بيانات يوم الجلب،
  وقد يتأخر عن تغيّر المناصب.
- memberships.csv: كل عضوية لدولة في منظمة (P463)، مع اسم المنظمة بالعربية والإنجليزية وعدد أعضائها.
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
MEMBERS = """SELECT ?iso ?org ?orgAr ?orgEn WHERE {
  ?c wdt:P31 wd:Q3624078 ; wdt:P298 ?iso ; wdt:P463 ?org .
  OPTIONAL { ?org rdfs:label ?orgAr FILTER(LANG(?orgAr) = "ar") }
  OPTIONAL { ?org rdfs:label ?orgEn FILTER(LANG(?orgEn) = "en") }
} ORDER BY ?iso ?org"""


def get(q):
    url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": q})
    req = urllib.request.Request(url, headers={"Accept": "text/csv", "User-Agent": UA})
    return urllib.request.urlopen(req, timeout=300).read()


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "state_profile.csv").write_bytes(get(PROFILE))
    time.sleep(3)
    (OUT / "memberships.csv").write_bytes(get(MEMBERS))
    for f in ("state_profile.csv", "memberships.csv"):
        print("كُتب", OUT / f, (OUT / f).stat().st_size)


if __name__ == "__main__":
    main()
