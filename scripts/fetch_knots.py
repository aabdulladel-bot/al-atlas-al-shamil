# يجلب من ويكي بيانات (CC0) إحداثيات العُقد المدرجة في scripts/config/knots.json وتسميتيها، إلى لقطة data/raw/wikidata/knots.json.
# البناء (scripts/build_knots.py) يقرأ اللقطة وحدها، فنتائجه ثابتة بلا شبكة. طلب واحد إلى خدمة ويكي بيانات الرسمية.
# الاستعمال: python3 -I scripts/fetch_knots.py
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "scripts/config/knots.json").read_text(encoding="utf-8"))
OUT = ROOT / "data/raw/wikidata/knots.json"
UA = "al-atlas-knots/1.0 (https://github.com/aabdulladel-bot/al-atlas-al-shamil)"
qids = [k["qid"] for k in CFG["knots"]]
q = ("SELECT ?item ?coord ?en ?ar WHERE { VALUES ?item { " + " ".join(f"wd:{x}" for x in qids) + " } ?item wdt:P625 ?coord . "
     "OPTIONAL { ?item rdfs:label ?en FILTER(LANG(?en)=\"en\") } OPTIONAL { ?item rdfs:label ?ar FILTER(LANG(?ar)=\"ar\") } }")
r = subprocess.run(["curl", "-sS", "-m", "120", "-A", UA, "-H", "Accept: application/sparql-results+json", "--data-urlencode", "query=" + q,
                    "https://query.wikidata.org/sparql"], capture_output=True, text=True)
rows = json.loads(r.stdout)["results"]["bindings"]
got = {}
for b in rows:
    k = b["item"]["value"].rsplit("/", 1)[1]
    lon, lat = (float(v) for v in b["coord"]["value"].removeprefix("Point(").removesuffix(")").split())
    # إن كان للعنصر أكثر من إحداثية، تُحفظ الأولى بترتيب ثابت
    cur = got.get(k)
    cand = {"lon": lon, "lat": lat, "en": b.get("en", {}).get("value"), "ar": b.get("ar", {}).get("value")}
    if cur is None or (cand["lon"], cand["lat"]) < (cur["lon"], cur["lat"]):
        got[k] = cand
missing = [x for x in qids if x not in got]
if missing:
    sys.exit(f"عناصر بلا إحداثيات: {missing}")
OUT.write_text(json.dumps({"_meta": {"source": "Wikidata (CC0)، الخاصية P625", "retrieved_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                                     "query": q}, "items": dict(sorted(got.items()))}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(f"كُتب {OUT.relative_to(ROOT)}: {len(got)} عقدة")
