"""يولّد REPORT.md وsummary.json من results.json: كل رقم وكل حكم يُقرأ من النتائج، فلا رقم مكتوب يدوياً.

summary.json يقرؤه scripts/build_reading_room.py وscripts/build_foresight.py لعرض النتيجة بجانب العدسة في الموقع.
الاستعمال: python3 -I analysis/backtest/build_report.py [--check]
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
R = json.loads((HERE / "results.json").read_text(encoding="utf-8"))
P = json.loads((HERE / "protocol.json").read_text(encoding="utf-8"))
AR = {c: v["ar"] for c, v in json.loads((ROOT / "web/data/foresight.json").read_text(encoding="utf-8"))["countries"].items()}
NAME = {m["id"]: m["ar"] for m in P["models"] + P["exploratory"]["models"]}
SHORT = {"base": "النسبة العامة", "persist": "يستمر الوضع كما هو", "lens": "عدسة الموقع", "full": "النموذج الموسّع", "memory": "ذاكرة النزاع وحدها", "nolens": "الموسّع بلا العدسة"}
ORDER = ["base", "persist", "lens", "full", "memory", "nolens"]
PH = next(h for h in P["horizons"] if h["id"] == P["primary_horizon"])
SH = next(h for h in P["horizons"] if h["id"] != P["primary_horizon"])


def win(key, cutoff):
    return next(w for w in R["runs"][key] if w["cutoff"] == cutoff)


ALL, NEW = win(f"{PH['id']}.conflict.all", PH["primary"]), win(f"{PH['id']}.conflict.quiet", PH["primary"])
LAST, LASTNEW = win(f"{SH['id']}.conflict.all", SH["primary"]), win(f"{SH['id']}.conflict.quiet", SH["primary"])
V, VN = R["verdicts"][f"{PH['id']}.conflict.all"], R["verdicts"][f"{PH['id']}.conflict.quiet"]
VL = R["verdicts"][f"{SH['id']}.conflict.all"]
LN = R["lists"][f"{PH['id']}.conflict.quiet"]
span = f"{ALL['from']}–{ALL['to']}"
lspan = f"{LAST['from']}–{LAST['to']}"


def h(x):
    return round(x * 100)


def ci(v):
    return f"{v[0]:.3f} إلى {v[1]:.3f}"


def better(d):
    """هل الفرقان معاً في صالح النموذج خارج هامش الصدفة؟"""
    return d["d_auc_ci"][0] > 0 and d["d_brier_ci"][1] < 0


lens, full = ALL["models"]["lens"], ALL["models"]["full"]
abl = ALL["contrasts"]["full-nolens"]
adds_lens = better(abl)
worse = lens["d_brier_ci"][0] > 0
head = ("عدسة الاستشراف تتفوق على «يستمر الوضع كما هو» في توقع النزاع." if V["lens"]["rule_met"]
        else "عدسة الاستشراف وحدها لا تتوقع النزاع أفضل من «يستمر الوضع كما هو»" + ("، واحتمالاتها أقل دقة منه." if worse else "."))
lines = [
    f"وقفنا عند نهاية {ALL['cutoff']} ببيانات لا تتجاوزها، وسألنا: أي الدول ستشهد نزاعاً مسلحاً على أرضها في {span}؟ شهدته {ALL['events']} من {ALL['n']} دولة.",
    f"من كل 100 مقارنة بين دولة شهدت نزاعاً ودولة لم تشهده، أعطت العدسة الأولى خطراً أعلى في {h(lens['auc'])}، وأعطاه «يستمر الوضع كما هو» في {h(ALL['models']['persist']['auc'])}. ورمي العملة يعطي 50.",
    f"نموذج أوسع يجمع ذاكرة النزاع والسكان ووفيات الرضع ونزاعات الجوار مع العدسة بلغ {h(full['auc'])}"
    + ("، واجتاز قاعدة الحكم المسجّلة" if V["full"]["rule_met"] else "، ولم يجتز قاعدة الحكم المسجّلة")
    + (f". لكنه بلا العدسة بلغ {h(ALL['models']['nolens']['auc'])}، فتفوّقه ليس منها." if not adds_lens else "، وللعدسة نصيب في تفوّقه."),
    f"في أحدث نافذة ({lspan}) " + ("تأكد تفوّق النموذج الأوسع." if VL["full"]["primary_ci"] else "لم يثبت تفوّق النموذج الأوسع على «يستمر الوضع كما هو»."),
    f"والنزاع الجديد أصعب: من {NEW['n']} دولة بلا نزاع في العشر السابقة شهدته {NEW['events']}. وفي قائمة أعلى {LN['full']['k']} دولة خطراً وقع {LN['full']['hits']} بالنموذج الأوسع و{LN['lens']['hits']} بالعدسة، فمعظم أسماء القائمة إنذار لم يتحقق.",
]
note = head + f" اختُبرت على {span}، والتفاصيل في المنهج."
summary = {
    "registered": P["registered"], "span": span, "head": head, "note": note, "lines": lines,
    "rows": [{"id": m, "ar": SHORT[m], "all": h(ALL["models"][m]["auc"]), "all_ci": [h(x) for x in ALL["models"][m]["auc_ci"]], "brier": ALL["models"][m]["brier"],
              "new": h(NEW["models"][m]["auc"]), "new_ci": [h(x) for x in NEW["models"][m]["auc_ci"]]} for m in ORDER],
    "n": ALL["n"], "events": ALL["events"], "n_new": NEW["n"], "events_new": NEW["events"],
}


def table(key):
    o = [f"| النافذة | الدول | شهدت | النموذج | AUC | فاصله 95٪ | Brier | فرق AUC عن المرجع | فرق Brier عن المرجع |", "|---|---|---|---|---|---|---|---|---|"]
    for w in R["runs"][key]:
        for m in ORDER:
            v = w["models"][m]
            d = (f"{v['d_auc']:+.3f} ({ci(v['d_auc_ci'])})", f"{v['d_brier']:+.3f} ({ci(v['d_brier_ci'])})") if "d_auc" in v else ("المرجع", "المرجع")
            o.append(f"| {w['from']}–{w['to']} | {w['n']} | {w['events']} | {SHORT[m]}{'*' if m in ('memory', 'nolens') else ''} | {v['auc']:.3f} | {ci(v['auc_ci'])} | {v['brier']:.3f} | {d[0]} | {d[1]} |")
    return "\n".join(o)


def yes(b):
    return "نعم" if b else "لا"


def report():
    q = R["quadrants"][PH["id"]][str(PH["primary"])]
    sc = {s["poles"]["u_state"] + "+" + s["poles"]["u_exchange"]: s["name"] for s in json.loads((ROOT / "web/data/foresight.json").read_text(encoding="utf-8"))["_meta"]["scenarios"]}
    o = ["# تقرير الاختبار على الماضي", "", "يُولَّد من `results.json` عبر `build_report.py`، ولا يُعدَّل يدوياً. البروتوكول المسجَّل قبل التشغيل في `PROTOCOL.md`.", "",
         "## الخلاصة", "", f"**{head}**", "", *[f"- {x}" for x in lines], "",
         "## الحكم بالقاعدة المسجّلة", "", "| السؤال | النموذج | الفاصلان في النافذة الأساسية | اتفاق الاتجاه في البقية | استوفى القاعدة |", "|---|---|---|---|---|"]
    for key, ar in ((f"{PH['id']}.conflict.all", f"أي نزاع، {span}"), (f"{PH['id']}.conflict.quiet", f"نزاع جديد، {span}"),
                    (f"{PH['id']}.war.all", f"حرب، {span}"), (f"{SH['id']}.conflict.all", f"أي نزاع، {lspan}"),
                    (f"{SH['id']}.conflict.quiet", f"نزاع جديد، {lspan}"), (f"{SH['id']}.war.all", f"حرب، {lspan}")):
        for m in ("lens", "full"):
            v = R["verdicts"][key][m]
            o.append(f"| {ar} | {SHORT[m]} | {yes(v['primary_ci'])} | {yes(v['same_direction'])} | {yes(v['rule_met'])} |")
    o += ["", "القاعدة المسجّلة تخص السؤالين الأولين، والبقية للتثبّت. وفي «النزاع الجديد» يكفي بنص البروتوكول فاصلا النافذة الأساسية، فاقرأ معه عمود اتفاق الاتجاه.", "",
          "## ما مصدر تفوّق النموذج الموسّع؟ (استكشافي)", "", f"| المقارنة في {span} | فرق AUC | فرق Brier |", "|---|---|---|"]
    for k, v in ALL["contrasts"].items():
        a, b = k.split("-")
        o.append(f"| {SHORT[a]} مقابل {SHORT[b]} | {v['d_auc']:+.3f} ({ci(v['d_auc_ci'])}) | {v['d_brier']:+.3f} ({ci(v['d_brier_ci'])}) |")
    o += ["", "## السيناريوهات الأربعة وما جرى بعدها", "", f"| موقع الدولة في نهاية {PH['primary']} | الدول | شهدت نزاعاً في {span} | النسبة | منها بلا نزاع سابق | شهدت نزاعاً جديداً |", "|---|---|---|---|---|---|"]
    for k in ("held+connected", "eroded+connected", "held+fragmented", "eroded+fragmented"):
        a, b = q.get(k, {"n": 0, "events": 0, "rate": None}), q.get(k + "|quiet", {"n": 0, "events": 0})
        o.append(f"| {sc[k]} | {a['n']} | {a['events']} | {h(a['rate']) if a['rate'] is not None else '—'}٪ | {b['n']} | {b['events']} |")
    o += ["", f"## النزاعات الجديدة في {span}: أين كانت في الترتيب؟", "", f"الترتيب بين {NEW['n']} دولة، والأول أعلاها خطراً.", "", "| الدولة | ترتيبها بالنموذج الموسّع | احتمالها | ترتيبها بالعدسة |", "|---|---|---|---|"]
    lr = {e["c"]: e["rank"] for e in LN["lens"]["events"]}
    o += [f"| {AR.get(e['c'], e['c'])} | {e['rank']} | {h(e['p'])}٪ | {lr[e['c']]} |" for e in LN["full"]["events"]]
    for hz in P["horizons"]:
        for sub, ar in (("conflict.all", "أي نزاع، كل الدول"), ("conflict.quiet", "نزاع جديد (المرجع: النسبة العامة)"), ("war.all", "حرب، كل الدول")):
            o += ["", f"## الجداول: {ar}، أفق {hz['years']} سنوات", "", table(f"{hz['id']}.{sub}")]
    o += ["", "\\* نموذج استكشافي أُضيف بعد رؤية النتيجة الأولى، ولا يدخل قاعدة الحكم.", "", "## الانحرافات عن البروتوكول", "",
          f"1. {P['exploratory']['_why']}", "2. كان السكربت الأول يشترط في «النزاع الجديد» اتفاق الاتجاه في كل النوافذ، وهو أشد من نص البروتوكول، فصُحّح إلى نصه ويُعرض الاتفاق في عمود مستقل. لم يتغير رقم.", "",
          "## ما لا يثبته هذا الاختبار", "", "- حدوده المسجّلة سلفاً في `PROTOCOL.md`: بيانات منقّحة لاحقاً، ومنهج صُمّم بعد الأحداث، وحالات جديدة قليلة.",
          "- يقيس النزاع المسلح وحده، لا الانقلاب ولا الأزمة الاقتصادية ولا مسار العلاقات بين دولتين.", "- نجاح النموذج الأوسع في الترتيب لا يعني معرفة موعد النزاع أو سببه.", ""]
    return "\n".join(o)


files = {HERE / "summary.json": json.dumps(summary, ensure_ascii=False, indent=1) + "\n", HERE / "REPORT.md": report()}
if "--check" in sys.argv:
    bad = [f.name for f, t in files.items() if not f.exists() or f.read_text(encoding="utf-8") != t]
    if bad:
        raise SystemExit(f"ملفات لا تطابق مولّدها: {bad}. شغّل npm run build:backtest")
    print("تقرير الاختبار على الماضي: مطابق")
else:
    for f, t in files.items():
        f.write_text(t, encoding="utf-8")
    print("كُتب REPORT.md وsummary.json")
