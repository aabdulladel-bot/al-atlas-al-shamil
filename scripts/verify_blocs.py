"""التحقق الشهري من التكتلات البارزة: يقرأ مقالة كل تكتل في ويكيبيديا الإنجليزية ويقارنها بالأطلس، فيكشف ما تأخر فيه سجل ويكي بيانات.

الدافع: انسحبت الإمارات من أوبك في مايو 2026، وبقي الأطلس يعدّها عضواً سبعة أشهر لأن ويكي بيانات لم تُحدَّث.

ثلاث إشارات، كلها للمراجعة لا للتطبيق الآلي (التصحيح يُكتب في scripts/config/org_verified.json باقتباس مطابق):
1. اقتباس موثّق تغيّر: اقتباس في org_verified.json لم يعد في نص المقالة، فالمقالة تغيّرت وقد تغيّرت العضوية.
2. عدد مختلف: لا عدد مما تذكره مقدمة المقالة للأعضاء («currently comprises 11 member countries») يطابق عدد الأطلس،
   إلا فرقاً معروفاً مقصوداً في scripts/config/bloc_known_diffs.json.
3. إشارات تغيّر حديثة: جمل فيها انسحاب أو انضمام أو تعليق أو طرد بتاريخ في السنتين الأخيرتين.

يكتب out/bloc_check.json وout/bloc_check.md. الاستعمال: python3 -I scripts/verify_blocs.py [--offline DIR]
"""
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = "AlAtlasAlShamil/0.1 (https://github.com/aabdulladel-bot/al-atlas-al-shamil; non-commercial research)"
OUT = ROOT / "out"
WORDS = {"two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10, "eleven": 11, "twelve": 12,
         "thirteen": 13, "fourteen": 14, "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18, "nineteen": 19, "twenty": 20}
NUM = r"(\d{1,3}|" + "|".join(WORDS) + r")"
# صيغ العدد في مقدمات المقالات، مرتبة من الأدق إلى الأعم
COUNT_PATTERNS = [
    rf"(?:currently|today) (?:comprises|has|consists of|includes) {NUM} (?:full )?member",
    rf"(?:has|comprises|consists of|composed of) {NUM} (?:full )?member (?:states|countries|nations)",
    rf"[Aa]s of [A-Za-z]* ?\d{{4}},? [^.]{{0,60}}? (?:has|comprises) {NUM} (?:full )?member",
    rf"membership of {NUM} (?:states|countries)",
    rf"association of {NUM} member states",
    rf"{NUM} member (?:states|countries|nations)",
    rf"(?:the|of|its) {NUM} members\b",
    rf"has {NUM} members\b",
    rf"{NUM} states [^.]{{0,40}} are [A-Z]+ members",
]
CHANGE = re.compile(r"\b(withdr[ae]w\w*|withdrawal|left|leave|leaving|quit\w*|joined|admitted|accession|acceded|suspended|suspension|expelled|readmitted|rejoined)\b", re.I)


def get(url, tries=5):
    for k in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=90).read()
        except Exception as e:  # 429 وانقطاعات عابرة: تمهّل متزايد
            if k == tries - 1:
                raise
            time.sleep(20 * (k + 1))


def text_of(h):
    h = re.sub(r"(?s)<style.*?</style>|<sup.*?</sup>|<script.*?</script>", " ", h)
    t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h)))
    return re.sub(r'\{"[^}]*\}', " ", t)  # بقايا بيانات القوالب في نسخة Parsoid


def flat(t):
    """المسافة قبل علامة الترقيم أثرُ حذف الوسوم لا فرقٌ في النص (كما في build_reading_room.py)."""
    return re.sub(r"([(\[])\s+", r"\1", re.sub(r"\s+([,.;:)\]])", r"\1", t))


def num(s):
    return int(s) if s.isdigit() else WORDS.get(s.lower())


def stated_counts(t):
    """كل الأعداد التي تذكرها المقدمة وصندوق المعلومات للأعضاء، بأول صيغة لكلٍّ. أكثر من عدد واحد طبيعي («سبع إمارات» في
    مقالة مجلس التعاون، و«خمس دول مؤسسة» في بريكس)، فلا يُنبَّه إلا إن لم يطابق أيٌّ منها عدد الأطلس."""
    head, out = t[:40000], {}  # المقدمة وصندوق المعلومات وقسم الأعضاء غالباً
    for pat in COUNT_PATTERNS:
        for m in re.finditer(pat, head):
            n = num(m.group(1))
            if n and n not in out:
                out[n] = m.group(0)
    return out


def recent_changes(t, year):
    out = []
    for s in re.split(r"(?<=[.!?])\s+", t):
        if len(s) > 400 or not CHANGE.search(s):
            continue
        if any(str(y) in s for y in (year, year - 1)):
            out.append(s.strip())
    seen, uniq = set(), []
    for s in out:
        k = s[:80]
        if k not in seen:
            seen.add(k)
            uniq.append(s)
    return uniq[:4]


def main():
    offline = sys.argv[sys.argv.index("--offline") + 1] if "--offline" in sys.argv else None
    blocs = json.loads((ROOT / "web/data/rr/blocs.json").read_text(encoding="utf-8"))
    ver = json.loads((ROOT / "scripts/config/org_verified.json").read_text(encoding="utf-8"))
    known = json.loads((ROOT / "scripts/config/bloc_known_diffs.json").read_text(encoding="utf-8"))
    feat = blocs["_meta"]["featured"]
    if offline:
        titles = json.loads(Path(offline, "meta.json").read_text(encoding="utf-8"))["titles"]
    else:
        vals = " ".join("wd:" + q for q in feat)
        q = f'SELECT ?org ?t WHERE {{ VALUES ?org {{ {vals} }} ?a schema:about ?org ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?t }}'
        res = json.loads(get("https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": q, "format": "json"})))
        titles = {r["org"]["value"].rsplit("/", 1)[1]: r["t"]["value"] for r in res["results"]["bindings"]}
    year = datetime.now(timezone.utc).year
    rows = []
    for q in feat:
        b, title = blocs["blocs"].get(q), titles.get(q)
        if not b or not title:
            continue
        url = "https://en.wikipedia.org/wiki/" + title.replace(" ", "_")
        try:
            h = Path(offline, f"{q}.html").read_text(encoding="utf-8") if offline else get(
                "https://en.wikipedia.org/api/rest_v1/page/html/" + urllib.parse.quote(title.replace(" ", "_"), safe="")).decode("utf-8")
        except Exception as e:
            rows.append({"q": q, "ar": b["ar"], "url": url, "error": str(e)[:120]})
            continue
        t = text_of(h)
        counts = stated_counts(t)
        n_at = len(b["members"])
        v, kd = ver.get(q), known.get(q)
        # قائمة موثّقة كاملة (set) باقتباس قائم: الاقتباس هو الحَكَم، وأعداد المقدمة التاريخية («أربع دول مؤسسة») لا تُنبّه
        said_n = {num(x) for x in re.findall(rf"\b{NUM}\b", v["quote"])} if v else set()  # واقتباس قائم يذكر عدد الأطلس نفسه حَكَم كذلك
        settled = bool(v and ("set" in v or n_at in said_n) and flat(v["quote"]) in flat(t))
        n_wp = None if settled or not counts or n_at in counts else min(counts, key=lambda n: abs(n - n_at))
        said = counts.get(n_wp) if n_wp else None
        known_ok = bool(kd and n_wp == kd["article"] and n_at == kd["atlas"])
        row = {"q": q, "ar": b["ar"], "url": url, "atlas": n_at, "article": n_wp, "said": said, "known": kd["why"] if known_ok else None,
               "quote_ok": (flat(v["quote"]) in flat(t)) if v else None, "recent": recent_changes(t, year)}
        row["flags"] = [f for f in (
            "count" if n_wp and not known_ok else None,
            "quote" if row["quote_ok"] is False else None,
            "recent" if row["recent"] else None) if f]
        rows.append(row)
        if not offline:
            time.sleep(8)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "bloc_check.json").write_text(json.dumps({"date": datetime.now(timezone.utc).strftime("%Y-%m-%d"), "rows": rows}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    hard = [r for r in rows if {"count", "quote"} & set(r.get("flags", []))]
    soft = [r for r in rows if r.get("flags") == ["recent"]]
    err = [r for r in rows if r.get("error")]
    md = ["### التحقق من التكتلات البارزة (ويكيبيديا الإنجليزية)", "",
          f"قُرئت {len(rows) - len(err)} مقالة من {len(rows)}. للمراجعة لا للتطبيق: التصحيح في `scripts/config/org_verified.json` باقتباس مطابق.", ""]
    if hard:
        md += ["**تحتاج مراجعة:**", ""]
        for r in hard:
            why = []
            if "count" in r["flags"]:
                why.append(f"عدد الأعضاء في المقالة {r['article']} («{r['said']}»)، وفي الأطلس {r['atlas']}")
            if "quote" in r["flags"]:
                why.append("الاقتباس الموثّق لم يعد في نص المقالة: تغيّرت المقالة")
            md.append(f"- [{r['ar']}]({r['url']}): " + "؛ ".join(why))
            md += [f"  - {s}" for s in r["recent"]]
        md.append("")
    if soft:
        md += ["**إشارات تغيّر حديثة (العدد مطابق):**", ""]
        for r in soft:
            md.append(f"- [{r['ar']}]({r['url']})")
            md += [f"  - {s}" for s in r["recent"][:2]]
        md.append("")
    if err:
        md += ["**تعذّرت قراءتها:** " + "، ".join(f"{r['ar']} ({r['error']})" for r in err), ""]
    if not (hard or soft or err):
        md.append("لا إشارة: الأعداد مطابقة والاقتباسات الموثّقة قائمة.")
    (OUT / "bloc_check.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"التكتلات: {len(rows)}، تحتاج مراجعة: {len(hard)}، إشارات حديثة: {len(soft)}، تعذّرت: {len(err)}")
    return len(hard)


if __name__ == "__main__":
    main()
