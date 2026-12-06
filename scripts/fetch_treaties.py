"""يجلب المعاهدات وأطرافها الموقّعة من ويكي بيانات (CC0) إلى data/raw/wikidata/treaties.csv.

لكل معاهدة (عنصر من صنف «معاهدة» أو ما تحته) وكل دولة لها رمز ISO3 (P298) مرتبطة بها: موقّعة (P1891)، أو مشاركة
(P710)، أو «دولة المعاهدة» (P17، وأكثره في المعاهدات الثنائية)، مع نوع الصلة في عمود role: المعرّف،
والاسم الإنجليزي والعربي، والتاريخ (P585 أو P571 أو P580، أيها وُجد أولاً). السجل جزئي: ما أدخله محررو ويكي بيانات
لا كل معاهدات العالم، فيُعرض في الأطلس بهذا الوصف.
الاستعمال: python3 -I scripts/fetch_treaties.py
"""
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/raw/wikidata/treaties.csv"
UA = "AlAtlasAlShamil/0.1 (https://github.com/aabdulladel-bot/al-atlas-al-shamil; non-commercial research)"
QUERY = """SELECT ?t ?tEn ?tAr ?date ?iso ?role WHERE {
  ?t wdt:P31/wdt:P279* wd:Q131569 .
  { ?t wdt:P1891 ?s . BIND("signatory" AS ?role) } UNION { ?t wdt:P710 ?s . BIND("participant" AS ?role) } UNION { ?t wdt:P17 ?s . BIND("country" AS ?role) }
  ?s wdt:P298 ?iso .
  OPTIONAL { ?t wdt:P585 ?d1 } OPTIONAL { ?t wdt:P571 ?d2 } OPTIONAL { ?t wdt:P580 ?d3 }
  BIND(COALESCE(?d1, ?d2, ?d3) AS ?date)
  OPTIONAL { ?t rdfs:label ?tEn FILTER(LANG(?tEn) = "en") }
  OPTIONAL { ?t rdfs:label ?tAr FILTER(LANG(?tAr) = "ar") }
} ORDER BY ?t ?iso ?role"""


def main():
    url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": QUERY})
    req = urllib.request.Request(url, headers={"Accept": "text/csv", "User-Agent": UA})
    data = urllib.request.urlopen(req, timeout=300).read()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(data)
    print("كُتب", OUT, len(data))


if __name__ == "__main__":
    main()
