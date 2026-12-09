"""يستخرج من «رصيد المهاجرين الدولي 2024» (إدارة الشؤون الاقتصادية والاجتماعية بالأمم المتحدة، شعبة السكان؛ CC BY 3.0 IGO)
عدد المهاجرين بين كل دولتين: المقيمون في بلد المقصد من مواليد بلد المنشأ، للجنسين معاً، في 2010 و2020 و2024،
إلى data/raw/undesa/ims2024_destination_origin.csv.gz (رمزا M49 للمقصد والمنشأ، والأعداد).

الأصل (ملف xlsx، نحو 6 م.ب) يُحفظ في .cache/ ولا يُلتزم، وتجزئته في المانيفست. تُستبعد صفوف الأقاليم والمجموعات
(رموز M49 من 900 فما فوق) فيبقى ما بين دولة ودولة.
الاستعمال: python3 -I scripts/fetch_ims.py [--xlsx مسار_محلي]
"""
import csv
import gzip
import hashlib
import io
import sys
import urllib.request
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
URL = "https://www.un.org/development/desa/pd/sites/www.un.org.development.desa.pd/files/undesa_pd_2024_ims_stock_by_sex_destination_and_origin.xlsx"
CACHE = ROOT / ".cache/undesa_pd_2024_ims_stock_by_sex_destination_and_origin.xlsx"
OUT = ROOT / "data/raw/undesa/ims2024_destination_origin.csv.gz"
UA = "AlAtlasAlShamil/0.1 (https://github.com/aabdulladel-bot/al-atlas-al-shamil; non-commercial research)"
YEARS = {"2010": 11, "2020": 13, "2024": 14}  # أعمدة الجنسين معاً في الجدول 1 (بعد الفهرس والأسماء والرموز)


def main():
    src = Path(sys.argv[sys.argv.index("--xlsx") + 1]) if "--xlsx" in sys.argv else CACHE
    if not src.exists():
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(URL, headers={"User-Agent": UA}), timeout=300) as r:
            CACHE.write_bytes(r.read())
    b = src.read_bytes()
    print("الأصل", src.name, len(b), hashlib.sha256(b).hexdigest())
    ws = openpyxl.load_workbook(io.BytesIO(b), read_only=True)["Table 1"]
    rows, head_ok = [], False
    for r in ws.iter_rows(values_only=True):
        if not head_ok:
            head_ok = r and r[0] == "Index"
            if head_ok:
                assert [str(r[i]) for i in YEARS.values()] == list(YEARS), f"أعمدة السنوات تغيّرت: {r[:16]}"
            continue
        dest, orig = r[4], r[6]
        if not isinstance(dest, int) or not isinstance(orig, int) or dest >= 900 or orig >= 900:
            continue
        vals = [r[i] if isinstance(r[i], (int, float)) else 0 for i in YEARS.values()]
        if any(vals):
            rows.append((dest, orig, *[int(v) for v in vals]))
    rows.sort()
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(["dest_m49", "origin_m49", *[f"y{y}" for y in YEARS]])
    w.writerows(rows)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with gzip.GzipFile(OUT, "wb", mtime=0) as g:
        g.write(buf.getvalue().encode("utf-8"))
    print("كُتب", OUT, len(rows), "زوجاً")


if __name__ == "__main__":
    main()
