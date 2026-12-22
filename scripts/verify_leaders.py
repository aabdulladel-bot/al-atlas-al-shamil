"""التحقق من رؤساء الدول والحكومات: يقارن ما في ملامح الأطلس (ويكي بيانات) بصندوق معلومات مقالة الدولة في ويكيبيديا الإنجليزية.

الدافع: ويكي بيانات تأخرت عن وقائع رسمية (رئيس الحكومة السعودي منذ 2022، ورئيس وزراء السودان بعد 2022، وكوريا الجنوبية).
للمراجعة لا للتطبيق: التصحيح في scripts/config/profile_corrections.json بمرجع واقتباس مطابق.

يقرأ من كل مقالة حقلي leader_title/leader_name في صندوق المعلومات (wikitext القسم الأول وحده)، ويقارن كل اسم في الأطلس
بصاحب المنصب نفسه في الصندوق، لا بأي قائد فيه: كان ذلك يختم رئيساً سابقاً لأن اسماً آخر طابق (تشاد، وقرغيزستان، ولاوس حتى 2026-12-22).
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


COMMON = {"mohamed", "mohammed", "muhammad", "mohammad", "ahmed", "ahmad", "ali", "hassan", "hussein", "abdul", "abdel", "jose", "maria", "john"}  # أسماء شائعة لا تميّز شخصاً
ALIAS = {"Rama X": "Vajiralongkorn", "Abd al-Hamid Al-Dabiba": "Abdul Hamid Dbeibeh"}  # اسمان معروفان لشخص واحد لا يتشابه رسمهما


def same(a, b):
    """هل الاسمان لشخص واحد؟ كلمتان مشتركتان على الأقل (بتسامح في التهجئة) إن كان لكل منهما كلمتان فأكثر، وإلا فالكلمة الواحدة.
    كلمة واحدة لا تكفي: «Sabah Al-Khalid Al-Sabah» ليس «Ahmad Al-Abdullah Al-Sabah»، و«Phạm Minh Chính» ليس «Lê Minh Hưng»."""
    import difflib
    a = re.sub(r" of (?:the )?[A-Z].*$", "", a)  # «Mohammed VI of Morocco» ← «Mohammed VI»
    wa, wb = words(ALIAS.get(a, a)), words(b)
    if not wa or not wb:
        return False
    hits, left = [], set(wb)
    for x in sorted(wa):
        r, y = max(((1.0 if x == y else difflib.SequenceMatcher(None, x, y).ratio() if min(len(x), len(y)) >= 4 else 0, y) for y in left), default=(0, ""))
        if r >= 0.7:
            hits.append((x, r))
            left.discard(y)
    need = min(2, len(wa), len(wb))
    return len(hits) >= need and max(r for _, r in hits) >= 0.8 and (any(x not in COMMON for x, _ in hits) or not (wa - COMMON))


def clean(x):
    x = re.sub(r"(?s)<ref[^>]*/>|<ref[^>]*>.*?</ref>", "", x)
    x = re.sub(r"(?is)\{\{\s*(?:refn|efn|sfn|citation needed|cn)\b(?:[^{}]|\{\{[^{}]*\}\})*\}\}", "", x)  # الحواشي
    for _ in range(3):  # قوالب تلف الاسم: يبقى الاسم
        x = re.sub(r"(?is)\{\{\s*(?:no ?wrap|nobr|small|lang\|[a-z-]+)\s*\|([^{}]*)\}\}", r"\1", x)
    x = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", x)
    return x


def names_of(v):
    """أسماء الحقل قائمةً: قد يكون سطراً، أو قائمة (plainlist، ubl) على أسطر، أو أسماء تفصلها <br>."""
    v = clean(v)
    v = re.sub(r"(?i)\{\{\s*(?:plainlist|unbulleted list|ubl|ublist|flatlist|hlist|indented plainlist)\b[^|{}\n]*\|?|\{\{\s*end ?plainlist\s*\}\}", "\n", v)
    v = re.sub(r"\{\{[^{}]*\}\}", "", v).replace("}}", "")
    parts = [re.sub(r"\s+", " ", re.sub(r"<[^>]+>|\([^)]*\)|'{2,}", "", x)).strip(" ,;*|") for x in re.split(r"<br\s*/?>|\n|\|", v)]
    return [x for x in parts if words(x)]


def leaders_from_wikitext(wt, expand=None):
    """[(المنصب، [الأسماء])] من حقلي leader_titleN/leader_nameN في صندوق المعلومات، بكل أسطر الحقل.
    expand: قاموس لقوالب تحسب الاسم عند العرض ({{Current leader|United States|President}}) بعد فكّها من ويكيبيديا."""
    wt = re.sub(r"(?s)<!--.*?-->", "", wt)  # تعليق محرر قبل الحقل في السطر نفسه يُخفيه (رئيس وزراء الكونغو الديمقراطية)
    fields = {k: v.strip() for k, v in re.findall(r"(?ms)^\s*\|\s*(leader_(?:title|name)\d+)\s*=[ \t]*(.*?)(?=^\s*\|\s*[a-z_]+\d*\s*=|^\}\})", wt)}
    out = []
    for k, v in fields.items():
        if k.startswith("leader_name") and v:
            for t in COMPUTED.findall(v):
                v = v.replace(t, (expand or {}).get(t, ""))
            title = re.sub(r"\{\{[^{}]*\}\}|<[^>]+>", "", clean(fields.get(k.replace("name", "title"), "")))
            out.append((re.sub(r"\s+", " ", title).strip(), names_of(v)))
    return out


COMPUTED = re.compile(r"\{\{\s*(?:Current [^{}]*|Incumbent [^{}]*|#invoke:[^{}]*)\}\}", re.I)
# المنصب من عنوان الحقل: رئيس الحكومة، ورأس الدولة. والنائب والبرلمان والقضاء ليسوا منهما
NOT_OFFICE = re.compile(r"^(?:\w+ )?(?:deputy|vice)\b|senate|assembly|parliament|chamber|congress|house|speaker|supreme (?:court|people)|justice|queen mother|crown prince|court|shura|riksdag|khural|majlis|judiciary", re.I)
HOG = re.compile(r"prime minister|\bpremier\b|head of (?:the )?government|president of the government|council of ministers|minister of state|chief minister|taoiseach|^chancellor$|president of the council|chief administrator|governorate", re.I)
HOS = re.compile(r"presiden(?:t|cy)|monarch|\bking\b|\bqueen\b|\bemir\b|sultan|grand duke|\bprinces?\b|pope|supreme leader|co-princes|captains regent|ao o le malo|yang di-pertuan|federal council|head of state|amir|emperor|chairman|ngwenyama|leader", re.I)


def offices(box):
    """أسماء كل منصب في الصندوق: {"head_of_government": [...], "head_of_state": [...]}. وحيث لا رئيس وزراء (نظام رئاسي)
    فرئيس الدولة هو رئيس الحكومة. منصب لم يُقرأ اسمه لا يُحكم عليه."""
    hog = [n for t, ns in box if HOG.search(t) and not re.match(r"^(?:\w+ )?(?:deputy|vice)\b", t, re.I) for n in ns]
    hos = [n for t, ns in box if HOS.search(t) and not NOT_OFFICE.search(t) and not (HOG.search(t) and not re.search(r"sultan|king|emir|president of", t, re.I)) for n in ns]
    has_hog = any(HOG.search(t) and not re.match(r"^(?:\w+ )?(?:deputy|vice)\b", t, re.I) for t, _ in box)
    return {"head_of_state": hos, "head_of_government": hog if has_hog else hos}


def judge(ours, box):
    """لكل منصب في الأطلس: seen إن طابقت أسماؤه كلُّها صاحبَ المنصب نفسه في الصندوق، وmiss إن خالفه اسم منها (سابق أو شخص آخر).
    وما لا يُقارَن (الاسم بلا صيغة لاتينية، أو المنصب غير مقروء) لا في هذا ولا في ذاك: يبقى «بلا تحقق»."""
    off, miss, seen = offices(box), {}, []
    for k, names in ours.items():
        latin = [n for n in names if words(n)]
        if not names or len(latin) < len(names) or not off[k]:
            continue
        # هيئة جماعية (المجلس الاتحادي السويسري) تُقارن بعنوان المنصب لا بأسماء أعضائه
        body = [t for t, ns in box if ns and re.search(r"council", t, re.I)]
        bad = [n for n in latin if not any(same(n, m) for m in off[k]) and not (re.search(r"council", n, re.I) and any(same(n, t) for t in body))]
        if bad:
            miss[k] = bad
        else:
            seen.append(k)
    return miss, seen


def wikitexts(titles, budget_end, gap):
    """القسم الأول من مقالات الدول: دفعات من 50 عنواناً في الطلب، وما تعذّر منها يُقرأ مقالةً مقالةً بـ action=raw."""
    out, ts = {}, sorted(set(titles))
    batches = [ts[a:a + 50] for a in range(0, len(ts), 50)]
    for k in range(8):  # الدفعة التي خُنقت تعود إلى آخر الصف: الدفعة طلب واحد، وبديلها خمسون طلباً
        failed = []
        for b in batches:
            if time.time() > budget_end:
                failed.append(b)
                continue
            try:
                j = json.loads(get("https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode(
                    {"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main", "rvsection": 0, "titles": "|".join(b),
                     "format": "json", "formatversion": 2}), tries=1))
                for p in j["query"]["pages"]:
                    if p.get("revisions"):
                        out[p["title"]] = p["revisions"][0]["slots"]["main"]["content"]
            except Exception as e:  # noqa: BLE001
                print("تعذّرت دفعة، تُعاد:", str(e)[:60], file=sys.stderr)
                failed.append(b)
            time.sleep(gap)
        batches = failed
        if not batches or time.time() > budget_end:
            break
        time.sleep(8)
    for t in ts:
        if t in out or time.time() > budget_end:
            continue
        try:
            out[t] = get("https://en.wikipedia.org/w/index.php?" + urllib.parse.urlencode({"title": t, "action": "raw", "section": 0})).decode("utf-8")
        except Exception as e:  # noqa: BLE001
            print(t, str(e)[:80], file=sys.stderr)
        time.sleep(gap)
    return out


def expand_computed(texts):
    """يفكّ قوالب الاسم المحسوب كلها في طلب واحد (expandtemplates)."""
    ts = sorted({t for wt in texts for line in re.findall(r"(?m)^\s*\|\s*leader_name\d+\s*=.*$", wt) for t in COMPUTED.findall(line)})
    if not ts:
        return {}
    try:
        j = json.loads(get("https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode(
            {"action": "expandtemplates", "prop": "wikitext", "format": "json", "formatversion": 2, "text": "\n@@@\n".join(ts)}), tries=4))
        return dict(zip(ts, [x.strip() for x in j["expandtemplates"]["wikitext"].split("@@@")]))
    except Exception as e:  # noqa: BLE001
        print("تعذّر فكّ القوالب المحسوبة:", str(e)[:80], file=sys.stderr)
        return {}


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
    # ملف الدولة باسم معرّفها، والختم برمزها الدولي: يختلفان في فلسطين (PSX وPSE) وجنوب السودان (SDS وSSD)
    file_of = {c["iso3"]: c["id"] for c in json.loads((ROOT / "web/data/relations/index.json").read_text(encoding="utf-8"))["countries"].values() if c.get("iso3") in titles}
    file_of.update({i: i for i in titles if (ROOT / f"web/data/rr/d/{i}.json").exists()})
    isos = [i for i in sorted(file_of) if (ROOT / f"web/data/rr/d/{file_of[i]}.json").exists() and (not want or i in want)]
    texts = wikitexts([titles[i] for i in isos], t0 + budget, gap)
    exp = expand_computed(texts.values())
    snaps = OUT / "leader_wikitext"  # نص المقالة لكل دولة خالفت: نسخة المرجع عند كتابة التصحيح
    snaps.mkdir(parents=True, exist_ok=True)
    rows = []
    for iso in isos:
        g = json.loads((ROOT / f"web/data/rr/d/{file_of[iso]}.json").read_text(encoding="utf-8")).get("gov_en") or {}
        ours = {k: g.get(k) or [] for k in ("head_of_state", "head_of_government")}
        if not any(ours.values()):
            continue
        title = titles[iso]
        if title not in texts:
            rows.append({"iso": iso, "error": "لم تُقرأ"})
            continue
        box = leaders_from_wikitext(texts[title], exp)
        miss, seen = judge(ours, box)  # التصحيحات المعلنة تُقارن أيضاً: قد يتأخر التصحيح نفسه عن المقالة
        if miss:
            (snaps / f"{iso}.wikitext").write_text(texts[title], encoding="utf-8")
        rows.append({"iso": iso, "url": "https://en.wikipedia.org/wiki/" + title.replace(" ", "_"), "ours": ours, "box": box, "miss": miss, "seen": seen})
    # ختم التحقق الدائم (data/verify/leaders.json): لكل دولة قُرئت آخرُ تاريخ تحقق ونتيجته، يُدمج مع ما سبق فلا يمحو تشغيلٌ
    # مختنق نتائجَ تشغيل أتم. يقرؤه scripts/build_reading_room.py فيُظهر بجانب كل اسم: متحقَّق، أو مخالف للمصدر، أو بلا تحقق
    store = ROOT / "data/verify/leaders.json"
    seal = json.loads(store.read_text(encoding="utf-8")) if store.exists() else {"_meta": {}, "countries": {}}
    seal["_meta"] = {"note": "نتائج scripts/verify_leaders.py: رؤساء الدول والحكومات في الأطلس مقارنين بصندوق معلومات مقالة الدولة في ويكيبيديا الإنجليزية. seen: المناصب التي طابقت أسماؤها كلُّها صاحبَ المنصب نفسه في الصندوق؛ miss: المناصب التي خالفته؛ وما ليس في أيٍّ منهما لم يُقارَن."}
    today = time.strftime("%Y-%m-%d", time.gmtime())
    for r in rows:
        if r.get("error"):
            continue
        if not r["miss"] and not r["seen"]:  # قُرئت المقالة ولم يُقارَن منصب: يسقط أي ختم سابق لها، فلا يبقى حكم قديم
            seal["countries"].pop(r["iso"], None)
            continue
        seal["countries"][r["iso"]] = {"checked": today, "url": r["url"], "ok": not r["miss"], "miss": sorted(r["miss"]), "seen": sorted(r["seen"])}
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
        box = "؛ ".join(f"{t}: {'، '.join(n)}" for t, n in r["box"][:4])
        md.append(f"- [{r['iso']}]({r['url']}): " + "، ".join(f"{lab[k]} في الأطلس {' / '.join(v)}" for k, v in r["miss"].items()) + f" — وفي المقالة: {box}")
    if not bad:
        md.append("لا فرق فيما قُرئ.")
    if err:
        md += ["", f"لم تُقرأ {len(err)} دولة (اختناق الطلبات أو انتهاء الميزانية): {'، '.join(err[:40])}{'…' if len(err) > 40 else ''}"]
    (OUT / "leader_check.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"الدول: {len(rows)}، فروق: {len(bad)}، لم تُقرأ: {len(err)}")


if __name__ == "__main__":
    main()
