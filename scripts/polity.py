# هوية الكيانات التاريخية وصنفها، مشتركة بين محرك العمق (build_depth.py) ورادار الفراغ (build_vacuum.py)،
# فلا يختلف تعريف «الكيان السياسي» ولا توحيد الهوية بين الأداتين.
import json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NAMES = json.loads((ROOT / "web/data/names/hb_names.json").read_text(encoding="utf-8"))["names"]


# الكيان السياسي: اسمه في تلك الخريطة مربوط في التعريفات (web/data/names/defs، من ويكي بيانات) بعنصر صنفه سياسي
# (دولة، إمبراطورية، سلطنة، خلافة، مملكة، أسرة حاكمة، مستعمرة...). وما سواه (شعب، أو ثقافة أثرية، أو اسم بلا عنصر)
# يُعرض طبقةً في سجل الدولة ولا يُعدّ في دوائر الإرث المشترك، فالإرث المشترك إرث كيانات سياسية لا نمط عيش. الحكم محافظ:
# الكيان الذي لا تعريف له لا يُعدّ سياسياً
POLITICAL = {"historical country", "sovereign state", "country", "dynasty", "colony", "republic", "kingdom", "realm", "empire",
             "sultanate", "caliphate", "khanate", "emirate", "principality", "duchy", "grand duchy", "county", "state", "unitary state",
             "crown colony", "protectorate", "successor state", "historical Chinese state", "city-state", "federation", "confederation",
             "monarchy", "constitutional monarchy", "theocracy", "chiefdom", "tributary state", "vassal state", "client state",
             "state in the Holy Roman Empire", "political territorial entity", "dependent territory", "Islamic state", "absolute monarchy"}
NON_POLITICAL = {"ethnic group", "indigenous people", "historical ethnic group", "archaeological culture", "tribe", "people",
                 "Native American tribe", "isolated human group", "human population", "Indigenous Australians"}
DEF_ITEMS, DEF_NAMES = {}, {}
for f in sorted((ROOT / "web/data/names/defs").glob("*.json")):
    d = json.loads(f.read_text(encoding="utf-8"))
    DEF_ITEMS.update(d["items"])
    DEF_NAMES.update(d["names"])


def is_political(name, year):
    q = (DEF_NAMES.get(name) or {}).get(year, {}).get("q")
    types = {t.get("en") for t in (DEF_ITEMS.get(q) or {}).get("types") or []}
    return bool(types & POLITICAL) and not (types & NON_POLITICAL)


# اسم بلا معرّف يُوحَّد مع كيان له معرّف إذا حمل الاسمَ العربي نفسه (تسمية معلنة في المصدر أو تعديل تحريري)، وكان
# لهذا الاسم العربي معرّف واحد، ومدة ذلك المعرّف في ويكي بيانات تغطي سنوات ظهور الاسم (بتسامح نصف قرن).
# فيتوحد «Eastern Roman Empire» (700) مع الإمبراطورية البيزنطية، ولا يتوحد «Tunis» (القرنان 17 و18) مع تونس الحديثة (1956)
AR2Q = defaultdict(set)
QSPAN = {}
for _n, _v in NAMES.items():
    if _v.get("qid") and _v.get("ar"):
        AR2Q[_v["ar"]].add(_v["qid"])
        QSPAN[_v["qid"]] = (_v.get("inception"), _v.get("dissolved"))
TOL = 50


def key_of(name):
    # هوية الكيان عبر الخرائط: معرّف ويكي بيانات إن وُجد، وإلا الاسم
    v = NAMES.get(name) or {}
    if v.get("qid"):
        return v["qid"]
    ar = v.get("ar") or (v.get("fill") or {}).get("ar")
    qs = AR2Q.get(ar, set()) if ar else set()
    ys = v.get("years") or []
    if len(qs) == 1 and ys:
        q = next(iter(qs))
        a, b = QSPAN.get(q, (None, None))
        if (a is None or a <= min(ys) + TOL) and (b is None or b >= max(ys) - TOL):
            return q
    return f"n:{name}"
