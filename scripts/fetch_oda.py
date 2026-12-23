"""يجلب صافي المساعدات الإنمائية الرسمية المستلمة لكل دولة، 2000 فما بعد، إلى data/raw/oecd/oda_received.csv.gz (iso3، السنة، القيمة)،
وبياناته الوصفية (سنة الأساس، والاستشهاد، والترخيص) إلى data/raw/oecd/oda_meta.json.

الأصل: منظمة التعاون الاقتصادي والتنمية (OECD)، DAC2A، بمعالجة Our World in Data (رسم foreign-aid-received-net)، بالدولار الثابت.
حلّ محل DT.ODA.ODAT.CD من البنك الدولي في 2026-12-23، لأنه أحدث منه بسنتين.
الترخيص: شروط OECD، القسم 3 (Data): النسخ والتعديل والنشر لأي غرض مع الإسناد وتمرير شرطه. ويتوقف الجلب إن تغيّر الترخيص المسجّل على السلسلة
أو وحدتها، فلا يُنشر رقم بترخيص أو تعريف لم يُراجَع.
الاستعمال: python3 -I scripts/fetch_oda.py
"""
import csv
import gzip
import io
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/raw/oecd/oda_received.csv.gz"
META = ROOT / "data/raw/oecd/oda_meta.json"
UA = "AlAtlasAlShamil/0.1 (https://github.com/aabdulladel-bot/al-atlas-al-shamil; non-commercial research)"
CHART = "https://ourworldindata.org/grapher/foreign-aid-received-net"
LICENSE = {"name": "OECD Terms & conditions", "url": "https://www.oecd.org/en/about/terms-conditions.html"}
ISO = {"OWID_KOS": "XKX"}  # كوسوفو برمز البنك الدولي المستعمل في الأطلس
FROM = 2000
MIN_COUNTRIES = 120  # أقل من ذلك في آخر سنة ملف ناقص لا تحديث


def get(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=90) as r:
                return r.read().decode("utf-8")
        except Exception as e:  # noqa: BLE001
            print("إعادة", attempt + 1, url, e, file=sys.stderr)
            time.sleep(5 + attempt * 10)
    sys.exit(f"تعذّر جلب {url}")


def main():
    cols = json.loads(get(CHART + ".metadata.json"))["columns"]
    col = next((c for c in cols.values() if "DAC2A" in (c.get("citationLong") or "")), None)
    if not col:
        sys.exit("السلسلة لم تعد من DAC2A")
    base = re.fullmatch(r"constant (\d{4}) US\$", col["unit"])
    if not base:
        sys.exit(f"تغيّرت الوحدة: {col['unit']}")
    full = json.loads(get(f"https://api.ourworldindata.org/v1/indicators/{int(col['owidVariableId'])}.metadata.json"))
    lic = [o.get("license") for o in full.get("origins", [])]
    if lic != [LICENSE]:
        sys.exit(f"تغيّر الترخيص المسجّل على السلسلة: {lic}")
    rows, last = [], {}
    for r in csv.DictReader(io.StringIO(get(CHART + ".csv"))):
        iso, y, v = ISO.get(r["Code"], r["Code"]), int(r["Year"]), r[col["titleShort"]]
        if len(iso) == 3 and y >= FROM and v:
            rows.append((iso, y, v))
            last[y] = last.get(y, 0) + 1
    if not last or last[max(last)] < MIN_COUNTRIES:
        sys.exit(f"ملف ناقص: {last}")
    rows.sort()
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(["iso3", "year", "value"])
    w.writerows(rows)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with gzip.GzipFile(OUT, "wb", mtime=0) as g:
        g.write(buf.getvalue().encode("utf-8"))
    META.write_text(json.dumps({"base_year": int(base[1]), "unit": col["unit"], "citation": col["citationLong"], "updated": col["lastUpdated"],
                                "license": LICENSE}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("كُتب", OUT, len(rows), "قيمة، آخر سنة", max(last), f"({last[max(last)]} دولة)")


if __name__ == "__main__":
    main()
