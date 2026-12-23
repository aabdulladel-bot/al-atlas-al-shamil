"""يجلب من مؤشرات التنمية العالمية (البنك الدولي، WDI) مؤشرات الاقتصاد الخارجي والنفوذ لكل دولة، 2000 فما بعد،
إلى data/raw/worldbank/wdi_extract.csv.gz (iso3، المؤشر، السنة، القيمة)، ومعها لقطة ترخيص كل مؤشر من بياناته الوصفية
إلى data/raw/worldbank/wdi_series_licence.json.

الترخيص: لكل مؤشر حقل License_Type في بياناته الوصفية على واجهة البنك الدولي، وكل المؤشرات هنا CC BY-4.0.
ويُستبعد الإنفاق العسكري (MS.MIL.*) لأن ترخيصه «SIPRI terms and conditions» لا CC BY. ويتوقف الجلب إن صار ترخيص مؤشر غير CC BY-4.0.
الاستعمال: python3 -I scripts/fetch_wdi.py [رمز مؤشر ...]
والمؤشر الذي يتعذّر جلبه بعد خمس محاولات تبقى قيمه السابقة ويُسجَّل في out/wdi_kept.json، فلا يسقط التحديث الشهري بخطأ خادم؛
أما تغيّر ترخيص مؤشر عن CC BY-4.0 فيوقف الجلب كله.
وبرموز مؤشرات يُجلب ما سُمّي وحده ويُدمج في المستخلص القائم (تبقى قيم المؤشرات الأخرى كما هي): أخف على واجهة البنك الدولي
التي تعيد 502 أحياناً للمؤشرات الكبيرة.
"""
import csv
import gzip
import io
import json
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/raw/worldbank/wdi_extract.csv.gz"
LIC = ROOT / "data/raw/worldbank/wdi_series_licence.json"
UA = "AlAtlasAlShamil/0.1 (https://github.com/aabdulladel-bot/al-atlas-al-shamil; non-commercial research)"
SERIES = [
    "NY.GDP.MKTP.CD", "NE.TRD.GNFS.ZS",
    "BX.KLT.DINV.CD.WD", "BM.KLT.DINV.CD.WD",
    "BX.TRF.PWKR.CD.DT", "BM.TRF.PWKR.CD.DT", "BX.TRF.PWKR.DT.GD.ZS",
    "BX.GSR.NFSV.CD", "BM.GSR.NFSV.CD", "BX.GSR.TRVL.ZS",  # السفر نسبةً من صادرات الخدمات: منه إيرادات السفر (ST.INT.RCPT.CD توقفت عند 2020)
    "EG.IMP.CONS.ZS", "TX.VAL.FUEL.ZS.UN", "TM.VAL.FUEL.ZS.UN",
    "SM.POP.TOTL",  # والمساعدات الإنمائية من fetch_oda.py منذ 2026-12-23
    # مرصد الطاقة: ريع النفط والغاز من الناتج، والحصول على الكهرباء، والمتجددة من الاستهلاك النهائي
    "NY.GDP.PETR.RT.ZS", "NY.GDP.NGAS.RT.ZS", "EG.ELC.ACCS.ZS", "EG.FEC.RNEW.ZS",
]
FROM = 2000


class FetchError(Exception):
    pass


def get(url):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=120) as r:
                return json.loads(r.read())
        except Exception as e:  # noqa: BLE001
            print("إعادة", attempt + 1, url, e, file=sys.stderr)
            time.sleep(5 + attempt * 10)
    raise FetchError(url)


def series_rows(s):
    """قيم المؤشر لكل الدول. الصفحة بحجم 20000 (طلب واحد لكل مؤشر، ويخدمه التخزين المؤقت حين يتعثّر الخادم الأصلي:
    اختبار 2026-12-18: 200 لحجم 20000، و502 لأحجام 5000 و1000)، وتُتبع الصفحات إن زاد المؤشر عليها."""
    out, page, pages = [], 1, 1
    while page <= pages:
        more = f"&page={page}" if page > 1 else ""  # الصفحة الأولى بلا page: عنوانها نفسه في التخزين المؤقت
        data = get(f"https://api.worldbank.org/v2/country/all/indicator/{s}?format=json&per_page=20000{more}&date={FROM}:2026")
        pages = int(data[0].get("pages") or 1)
        for d in data[1] or []:
            if d["value"] is not None and d["countryiso3code"]:
                out.append((d["countryiso3code"], s, int(d["date"]), d["value"]))
        page += 1
        time.sleep(0.5)
    return out


def main():
    only = [a for a in sys.argv[1:] if not a.startswith("-")]
    if any(a not in SERIES for a in only):
        sys.exit("مؤشر ليس في قائمة SERIES")
    # الصفوف والتراخيص القائمة: يُدمج فيها ما سُمّي، ويبقى منها المؤشر الذي تعذّر جلبه (لا يُسقط التحديثَ الشهري كلَّه خطأُ خادم)
    prev_rows, prev_lic = {}, {}
    if OUT.exists():
        with gzip.open(OUT, "rt", encoding="utf-8") as g:
            for r in csv.DictReader(g):
                prev_rows.setdefault(r["series"], []).append((r["iso3"], r["series"], int(r["year"]), r["value"]))  # القيمة نصّها كما كُتب
    if LIC.exists():
        prev_lic = json.loads(LIC.read_text(encoding="utf-8"))
    lic, rows, kept = {}, [], []
    for s in SERIES:
        if only and s not in only:
            rows += prev_rows.get(s, [])
            if s in prev_lic:
                lic[s] = prev_lic[s]
            continue
        try:
            meta = get(f"https://api.worldbank.org/v2/sources/2/series/{s}/metadata?format=json")
            v = {x["id"]: x["value"] for x in meta["source"][0]["concept"][0]["variable"][0]["metatype"]}
            if v.get("License_Type") != "CC BY-4.0":  # تغيّر الترخيص يوقف الجلب كله: لا يُنشر رقم بترخيص لم يُراجع
                sys.exit(f"ترخيص {s} ليس CC BY-4.0: {v.get('License_Type')}")
            got = series_rows(s)
        except FetchError as e:
            if s not in prev_rows:
                sys.exit(f"تعذّر جلب {s} ولا نسخة سابقة له: {e}")
            print(f"تعذّر جلب {s}: تبقى قيمه السابقة ({e})", file=sys.stderr)
            kept.append(s)
            rows += prev_rows[s]
            lic[s] = prev_lic[s]
            continue
        lic[s] = {"name": v.get("IndicatorName"), "license": v.get("License_Type"), "license_url": v.get("License_URL"), "source": v.get("Source")}
        rows += got
    rows.sort(key=lambda r: r[:3])  # (الدولة، المؤشر، السنة) فريد
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(["iso3", "series", "year", "value"])
    w.writerows(rows)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with gzip.GzipFile(OUT, "wb", mtime=0) as g:
        g.write(buf.getvalue().encode("utf-8"))
    LIC.write_text(json.dumps(lic, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    # ما بقي على قيمه السابقة يُكتب لملخص التحديث الشهري (scripts/refresh_data.py)، فلا يمرّ صامتاً
    (ROOT / "out").mkdir(exist_ok=True)
    (ROOT / "out/wdi_kept.json").write_text(json.dumps(kept) + "\n", encoding="utf-8")
    print("كُتب", OUT, len(rows), "قيمة لـ", len(SERIES), "مؤشراً", f"(بقيت قيم سابقة لـ {len(kept)}: {', '.join(kept)})" if kept else "")


if __name__ == "__main__":
    main()
