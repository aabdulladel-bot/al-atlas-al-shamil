"""يستخرج من قاعدة BACI بتصنيف HS92 (CEPII، Etalab 2.0) تاريخ التجارة الثنائية 1995–2024: القيمة الكلية لكل زوج
(مصدِّر، مستورِد) في كل سنة، بآلاف الدولارات، إلى data/raw/cepii-baci/baci_hs92_history.csv.gz.

الأصل (BACI_HS92_V202601.zip، نحو 2.4 غ.ب) لا يُلتزم لحجمه، ويُحفظ في .cache/. تُحذف الأزواج التي تقل قيمتها في السنة
عن MIN_KUSD (مئة ألف دولار) فيبقى المستخلص صغيراً، ويُذكر ذلك في منهج الأطلس.
الاستعمال: python3 -I scripts/fetch_baci_history.py [--zip مسار_محلي]
"""
import gzip
import hashlib
import io
import sys
import urllib.request
import zipfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
URL = "https://www.cepii.fr/DATA_DOWNLOAD/baci/data/BACI_HS92_V202601.zip"
CACHE = ROOT / ".cache/BACI_HS92_V202601.zip"
OUT = ROOT / "data/raw/cepii-baci/baci_hs92_history.csv.gz"
MIN_KUSD = 100


def year_totals(args):
    src, name = args
    with zipfile.ZipFile(src) as z, z.open(name) as f:
        df = pd.read_csv(f, usecols=["t", "i", "j", "v"], dtype={"t": "int16", "i": "int32", "j": "int32", "v": "float64"})
    g = df.groupby(["t", "i", "j"], sort=True)["v"].sum().reset_index()
    return g[g["v"] >= MIN_KUSD]


def main():
    src = Path(sys.argv[sys.argv.index("--zip") + 1]) if "--zip" in sys.argv else CACHE
    if not src.exists():
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(URL, CACHE)
        src = CACHE
    h = hashlib.sha256()
    with open(src, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 22), b""):
            h.update(chunk)
    print("الأصل:", src, h.hexdigest())
    names = sorted(i.filename for i in zipfile.ZipFile(src).infolist() if i.filename.startswith("BACI_HS92_Y"))
    with ProcessPoolExecutor(max_workers=4) as ex:
        parts = list(ex.map(year_totals, [(src, n) for n in names]))
    allp = pd.concat(parts).sort_values(["t", "i", "j"])
    allp["v"] = allp["v"].round(1)
    buf = io.StringIO()
    allp.to_csv(buf, index=False, header=["year", "exporter", "importer", "value_kusd"])
    with open(OUT, "wb") as raw, gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as gz:
        gz.write(buf.getvalue().encode("utf-8"))
    print("المستخلص:", OUT, len(allp), "صفاً", OUT.stat().st_size, hashlib.sha256(OUT.read_bytes()).hexdigest())


if __name__ == "__main__":
    main()
