"""يجلب من مؤشرات التنمية العالمية (البنك الدولي، WDI) مؤشرات الاقتصاد الخارجي والنفوذ لكل دولة، 2000 فما بعد،
إلى data/raw/worldbank/wdi_extract.csv.gz (iso3، المؤشر، السنة، القيمة)، ومعها لقطة ترخيص كل مؤشر من بياناته الوصفية
إلى data/raw/worldbank/wdi_series_licence.json.

الترخيص: لكل مؤشر حقل License_Type في بياناته الوصفية على واجهة البنك الدولي، وكل المؤشرات هنا CC BY-4.0.
ويُستبعد الإنفاق العسكري (MS.MIL.*) لأن ترخيصه «SIPRI terms and conditions» لا CC BY. ويتوقف الجلب إن صار ترخيص مؤشر غير CC BY-4.0.
الاستعمال: python3 -I scripts/fetch_wdi.py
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
    lic, rows = {}, []
    for s in SERIES:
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
    rows.sort()
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(["iso3", "series", "year", "value"])
    w.writerows(rows)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with gzip.GzipFile(OUT, "wb", mtime=0) as g:
        g.write(buf.getvalue().encode("utf-8"))
    LIC.write_text(json.dumps(lic, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("كُتب", OUT, len(rows), "قيمة لـ", len(SERIES), "مؤشراً")


if __name__ == "__main__":
    main()
