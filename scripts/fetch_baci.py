"""يجلب قاعدة BACI للتجارة الثنائية (CEPII، ترخيص Etalab 2.0) ويستخرج منها مستخلصاً صغيراً يُلتزم في المستودع.

الملف الأصلي (نحو 300 م.ب، تجارة كل سلعة بين كل دولتين) أكبر من أن يُلتزم، فيُحفظ في .cache/ غير المتتبَّع،
ويُستخرج منه data/raw/cepii-baci/baci_hs22_pairs.csv.gz:
  * لكل زوج (مصدِّر، مستورِد) ولكل سنة: القيمة الكلية بآلاف الدولارات.
  * لكل زوج في آخر سنة: أكبر خمسة فصول سلعية (أول رقمين من النظام المنسق) بقيمتها.
وتُكتب تجزئة الأصل والمستخلص في sources/manifest.json يدوياً بعد التحقق.
الاستعمال: python3 -I scripts/fetch_baci.py [--zip مسار_محلي]
"""
import csv
import gzip
import hashlib
import io
import sys
import urllib.request
import zipfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
URL = "https://www.cepii.fr/DATA_DOWNLOAD/baci/data/BACI_HS22_V202601.zip"
CACHE = ROOT / ".cache/BACI_HS22_V202601.zip"
OUT = ROOT / "data/raw/cepii-baci/baci_hs22_pairs.csv.gz"
CODES = ROOT / "data/raw/cepii-baci/country_codes_V202601.csv"
TOP = 5


def main():
    src = Path(sys.argv[sys.argv.index("--zip") + 1]) if "--zip" in sys.argv else CACHE
    if not src.exists():
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(URL, CACHE)
        src = CACHE
    print("الأصل:", src, hashlib.sha256(src.read_bytes()).hexdigest())
    z = zipfile.ZipFile(src)
    years = sorted(i.filename for i in z.infolist() if i.filename.startswith("BACI_HS22_Y"))
    CODES.write_bytes(z.read("country_codes_V202601.csv"))
    totals = defaultdict(float)          # (السنة، المصدِّر، المستورِد) ← القيمة
    chapters = defaultdict(float)        # (المصدِّر، المستورِد، الفصل) ← القيمة في آخر سنة
    last = years[-1]
    for name in years:
        y = name.split("_Y")[1][:4]
        with z.open(name) as f:
            r = csv.reader(io.TextIOWrapper(f, encoding="utf-8"))
            next(r)
            for t, i, j, k, v, q in r:
                v = float(v)
                totals[(y, i, j)] += v
                if name == last:
                    chapters[(i, j, k[:2])] += v
        print("سنة", y, "أزواج:", sum(1 for key in totals if key[0] == y))
    by_pair = defaultdict(list)
    for (i, j, ch), v in chapters.items():
        by_pair[(i, j)].append((v, ch))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    # تجزئة ثابتة: بلا وقت في ترويسة gzip، فيعطي الأصل نفسه المستخلصَ نفسه
    with open(OUT, "wb") as raw, gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as gz, io.TextIOWrapper(gz, encoding="utf-8", newline="") as g:
        w = csv.writer(g)
        w.writerow(["kind", "year", "exporter", "importer", "chapter", "value_kusd"])
        for (y, i, j), v in sorted(totals.items(), key=lambda x: (x[0][0], int(x[0][1]), int(x[0][2]))):
            w.writerow(["total", y, i, j, "", round(v, 1)])
        ly = last.split("_Y")[1][:4]
        for (i, j), lst in sorted(by_pair.items(), key=lambda x: (int(x[0][0]), int(x[0][1]))):
            for v, ch in sorted(lst, reverse=True)[:TOP]:
                w.writerow(["chapter", ly, i, j, ch, round(v, 1)])
    print("المستخلص:", OUT, OUT.stat().st_size, hashlib.sha256(OUT.read_bytes()).hexdigest())


if __name__ == "__main__":
    main()
