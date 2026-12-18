"""يجلب من مؤشرات التنمية العالمية (البنك الدولي، WDI) مؤشرات الاقتصاد الخارجي والنفوذ لكل دولة، 2000 فما بعد،
إلى data/raw/worldbank/wdi_extract.csv.gz (iso3، المؤشر، السنة، القيمة)، ومعها لقطة ترخيص كل مؤشر من بياناته الوصفية
إلى data/raw/worldbank/wdi_series_licence.json.

الترخيص: لكل مؤشر حقل License_Type في بياناته الوصفية على واجهة البنك الدولي، وكل المؤشرات هنا CC BY-4.0.
ويُستبعد الإنفاق العسكري (MS.MIL.*) لأن ترخيصه «SIPRI terms and conditions» لا CC BY. ويتوقف الجلب إن صار ترخيص مؤشر غير CC BY-4.0.
الاستعمال: python3 -I scripts/fetch_wdi.py [رمز مؤشر ...]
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
    "BX.GSR.NFSV.CD", "BM.GSR.NFSV.CD", "ST.INT.RCPT.CD",
    "EG.IMP.CONS.ZS", "TX.VAL.FUEL.ZS.UN", "TM.VAL.FUEL.ZS.UN",
    "DT.ODA.ODAT.CD", "SM.POP.TOTL",
    # مرصد الطاقة: ريع النفط والغاز من الناتج، والحصول على الكهرباء، والمتجددة من الاستهلاك النهائي
    "NY.GDP.PETR.RT.ZS", "NY.GDP.NGAS.RT.ZS", "EG.ELC.ACCS.ZS", "EG.FEC.RNEW.ZS",
]
FROM = 2000


def get(url):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=120) as r:
                return json.loads(r.read())
        except Exception as e:  # noqa: BLE001
            print("إعادة", attempt + 1, url, e, file=sys.stderr)
            time.sleep(5 + attempt * 10)
    sys.exit(f"تعذّر الجلب: {url}")


def main():
    only = [a for a in sys.argv[1:] if not a.startswith("-")]
    if any(a not in SERIES for a in only):
        sys.exit("مؤشر ليس في قائمة SERIES")
    lic, rows = {}, []
    if only:  # دمج: صفوف المؤشرات الأخرى وتراخيصها من المستخلص القائم
        with gzip.open(OUT, "rt", encoding="utf-8") as g:
            rows = [(r["iso3"], r["series"], int(r["year"]), r["value"]) for r in csv.DictReader(g) if r["series"] not in only]  # القيمة نصّها كما كُتب
        lic = {k: v for k, v in json.loads(LIC.read_text(encoding="utf-8")).items() if k not in only}
    for s in only or SERIES:
        meta = get(f"https://api.worldbank.org/v2/sources/2/series/{s}/metadata?format=json")
        v = {x["id"]: x["value"] for x in meta["source"][0]["concept"][0]["variable"][0]["metatype"]}
        if v.get("License_Type") != "CC BY-4.0":
            sys.exit(f"ترخيص {s} ليس CC BY-4.0: {v.get('License_Type')}")
        lic[s] = {"name": v.get("IndicatorName"), "license": v.get("License_Type"), "license_url": v.get("License_URL"), "source": v.get("Source")}
        data = get(f"https://api.worldbank.org/v2/country/all/indicator/{s}?format=json&per_page=20000&date={FROM}:2026")
        for d in data[1] or []:
            if d["value"] is not None and d["countryiso3code"]:
                rows.append((d["countryiso3code"], s, int(d["date"]), d["value"]))
        time.sleep(0.5)
    rows.sort(key=lambda r: r[:3])  # (الدولة، المؤشر، السنة) فريد
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(["iso3", "series", "year", "value"])
    w.writerows(rows)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with gzip.GzipFile(OUT, "wb", mtime=0) as g:
        g.write(buf.getvalue().encode("utf-8"))
    lic = {k: lic[k] for k in SERIES if k in lic}
    LIC.write_text(json.dumps(lic, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("كُتب", OUT, len(rows), "قيمة لـ", len(SERIES), "مؤشراً")


if __name__ == "__main__":
    main()
