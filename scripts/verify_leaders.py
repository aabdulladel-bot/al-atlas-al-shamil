"""التحقق من رؤساء الدول والحكومات: يقارن ما في ملامح الأطلس (ويكي بيانات) بصندوق معلومات مقالة الدولة في ويكيبيديا الإنجليزية.

الدافع: ويكي بيانات تأخرت عن وقائع رسمية (رئيس الحكومة السعودي منذ 2022، ورئيس وزراء السودان بعد 2022، وكوريا الجنوبية).
للمراجعة لا للتطبيق: التصحيح في scripts/config/profile_corrections.json بمرجع واقتباس مطابق.

يقرأ من كل مقالة حقلي leader_title/leader_name في صندوق المعلومات (wikitext القسم الأول وحده، خفيف)، ويُنبّه إن لم يرد
اسم من أسماء الأطلس لرئيس الدولة أو الحكومة بين قادة الصندوق. الأسماء تُقارن بكلماتها المميزة (لقب العائلة غالباً).
يكتب out/leader_check.json وout/leader_check.md. الاستعمال: python3 -I scripts/verify_leaders.py [ISO3 ...]
"""
import json
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = "AlAtlasAlShamil/0.1 (https://github.com/aabdulladel-bot/al-atlas-al-shamil; non-commercial research)"
OUT = ROOT / "out"
STOP = {"of", "the", "al", "bin", "ibn", "von", "van", "de", "da", "dos", "der", "la", "le", "el", "ii", "iii", "x", "king", "prince", "sheikh", "emir"}


def get(url, tries=5):
    for k in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=90).read()
        except Exception:
            if k == tries - 1:
                raise
            time.sleep(10 * (k + 1))


def words(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return {w for w in re.findall(r"[a-z]{3,}", s) if w not in STOP}


def near(ours, box):
    """تطابق كلمة مميزة واحدة على الأقل، مع تسامح في التهجئة (Sarra Zaafrani وSara Zaafarani): نسبة تشابه 0.85 فأعلى."""
    import difflib
    return bool(ours & box) or any(difflib.SequenceMatcher(None, a, b).ratio() >= 0.85 for a in ours for b in box if min(len(a), len(b)) >= 5)


def clean(x):
    x = re.sub(r"<ref[^>]*/>|<ref[^>]*>.*?</ref>", "", x)
    x = re.sub(r"\{\{(?:nowrap|nobr|lang\|[a-z-]+)\|([^{}]*)\}\}", r"\1", x, flags=re.I)  # قوالب تلف الاسم: يبقى الاسم
    x = re.sub(r"\{\{(?:refn|efn|sfn|citation needed)[^\n]*", "", x, flags=re.I)      # الحواشي إلى آخر السطر
    x = re.sub(r"\{\{[^{}]*\}\}", "", x)                                             # ما بقي من القوالب
    x = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", x)
    return re.sub(r"\s+", " ", x).strip(" ,;")


def leaders_from_wikitext(wt):
    """أزواج (المنصب، الاسم) من أسطر leader_titleN/leader_nameN في صندوق المعلومات، كلُّ سطر كاملاً.
    قالب «Current leader» يحسب الاسم عند العرض فلا يُقرأ: يُترك فارغاً ولا يُنبَّه عليه."""
    wt = re.sub(r"(?s)<!--.*?-->", "", wt)  # تعليق محرر قبل الحقل في السطر نفسه يُخفيه (رئيس وزراء الكونغو الديمقراطية)
    fields = dict(re.findall(r"(?m)^\s*\|\s*(leader_(?:title|name)\d+)\s*=\s*(.*)$", wt))
    out = []
    for k, v in fields.items():
        if k.startswith("leader_name"):
            # قالب يمتد على أسطر (plainlist، unbulleted list: مجلس جماعي أو أميران شريكان) أو اسم محسوب: لا يُقرأ، فلا يُحكم
            unreadable = "Current leader" in v or ("{{" in v and v.count("{{") > v.count("}}"))
            out.append((clean(fields.get(k.replace("name", "title"), "")), "" if unreadable else clean(v)))
    return out


def main():
    # ميزانية وقت داخلية (ثوانٍ): ويكيبيديا تخنق الطلبات أحياناً، فيُكتب ما قُرئ ويُذكر ما لم يُبلغ، بدل أن يضيع كله بمهلة خارجية
    budget = float(next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--budget=")), 2400))
    gap = float(next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--sleep=")), 1.5))  # مهلة بين الطلبات، تُطال حين تخنق ويكيبيديا
    t0 = time.time()
    want = {a for a in sys.argv[1:] if not a.startswith("--")}
    q = ('SELECT ?iso ?t WHERE { { ?c wdt:P31 wd:Q3624078 ; wdt:P298 ?iso } UNION { VALUES (?c ?iso) { (wd:Q756617 "DNK") } } '
         '?a schema:about ?c ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?t }')
    res = json.loads(get("https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": q, "format": "json"})))
    titles = {r["iso"]["value"]: r["t"]["value"] for r in res["results"]["bindings"]}
    rows = []
    for f in sorted((ROOT / "web/data/rr/d").glob("*.json")):
        iso = f.stem
        if (want and iso not in want) or iso not in titles:
            continue
        if time.time() - t0 > budget:
            rows.append({"iso": iso, "error": "لم يُبلغ: انتهت ميزانية الوقت"})
            continue
        d = json.loads(f.read_text(encoding="utf-8"))
        g = d.get("gov_en") or {}
        ours = {k: g.get(k) or [] for k in ("head_of_state", "head_of_government")}
        if not any(ours.values()):
            continue
        title = titles[iso]
        try:
            # action=raw تخدمه طبقة التخزين المؤقت، فلا يخنقه ما يخنق action=parse (اختبار 2026-12-15: 429 على parse و200 على raw)
            wt = get("https://en.wikipedia.org/w/index.php?" + urllib.parse.urlencode({"title": title, "action": "raw", "section": 0})).decode("utf-8")
        except Exception as e:
            rows.append({"iso": iso, "error": str(e)[:100]})
            continue
        box = leaders_from_wikitext(wt)
        known = [n for _, n in box if n]
        boxwords = set().union(*(words(n) for n in known)) if known else set()
        if len(known) < len(box):  # اسمٌ لم يُقرأ (قالب محسوب): لا حكم على هذه الدولة، تجنباً لتنبيه كاذب
            box = []
        miss = {}
        for k, names in ours.items():
            fixed = k in (d.get("gov_fix") or {})
            if not any(words(n) for n in names):  # الاسم في السجل بلا صيغة لاتينية (تسمية عربية وحدها): لا مقارنة، فلا حكم
                continue
            if names and box and not fixed and not any(near(words(n), boxwords) for n in names):
                miss[k] = names
        rows.append({"iso": iso, "url": "https://en.wikipedia.org/wiki/" + title.replace(" ", "_"), "ours": ours, "box": box, "miss": miss})
        time.sleep(gap)
    # ختم التحقق الدائم (data/verify/leaders.json): لكل دولة قُرئت آخرُ تاريخ تحقق ونتيجته، يُدمج مع ما سبق فلا يمحو تشغيلٌ
    # مختنق نتائجَ تشغيل أتم. يقرؤه scripts/build_reading_room.py فيُظهر بجانب كل اسم: متحقَّق، أو مخالف للمصدر، أو بلا تحقق
    store = ROOT / "data/verify/leaders.json"
    seal = json.loads(store.read_text(encoding="utf-8")) if store.exists() else {"_meta": {}, "countries": {}}
    seal["_meta"] = {"note": "نتائج scripts/verify_leaders.py: رؤساء الدول والحكومات في الأطلس مقارنين بصندوق معلومات مقالة الدولة في ويكيبيديا الإنجليزية. ok: الاسمان مطابقان؛ miss: ما خالف المقالة."}
    today = time.strftime("%Y-%m-%d", time.gmtime())
    for r in rows:
        if r.get("error"):
            continue
        if not r.get("box"):  # قُرئت المقالة وصندوقها لا يُقرأ (مجلس جماعي، قالب محسوب): يسقط أي ختم سابق لها، فلا يبقى حكم قديم
            seal["countries"].pop(r["iso"], None)
            continue
        seal["countries"][r["iso"]] = {"checked": today, "url": r["url"], "ok": not r["miss"], "miss": sorted(r["miss"])}
    store.parent.mkdir(parents=True, exist_ok=True)
    store.write_text(json.dumps(seal, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "leader_check.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    bad = [r for r in rows if r.get("miss")]
    err = [r["iso"] for r in rows if r.get("error")]
    lab = {"head_of_state": "رئيس الدولة", "head_of_government": "رئيس الحكومة"}
    md = ["### التحقق من رؤساء الدول والحكومات (ويكيبيديا الإنجليزية)", "",
          f"قُورنت {len(rows)} دولة. للمراجعة لا للتطبيق: التصحيح في `scripts/config/profile_corrections.json` بمرجع واقتباس.", ""]
    for r in bad:
        box = "؛ ".join(f"{t}: {n}" for t, n in r["box"][:4])
        md.append(f"- [{r['iso']}]({r['url']}): " + "، ".join(f"{lab[k]} في الأطلس {' / '.join(v)}" for k, v in r["miss"].items()) + f" — وفي المقالة: {box}")
    if not bad:
        md.append("لا فرق فيما قُرئ.")
    if err:
        md += ["", f"لم تُقرأ {len(err)} دولة (اختناق الطلبات أو انتهاء الميزانية): {'، '.join(err[:40])}{'…' if len(err) > 40 else ''}"]
    (OUT / "leader_check.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"الدول: {len(rows)}، فروق: {len(bad)}، لم تُقرأ: {len(err)}")


if __name__ == "__main__":
    main()
