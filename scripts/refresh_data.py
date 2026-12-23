"""تحديث المصادر سريعة التغيّر وكتابة «ما الذي تغيّر؟»:
1. يقرأ ملفات الدول المنشورة (web/data/rr/d/) قبل التحديث.
2. يعيد جلب ملامح الدول وعضوياتها من ويكي بيانات (fetch_state_profile.py) ومؤشرات البنك الدولي (fetch_wdi.py، ويتحقق من ترخيص كل مؤشر)
   والمساعدات الإنمائية (fetch_oda.py، ويتوقف إن تغيّر ترخيصها أو وحدتها).
3. يحدّث تجزئات الملفات المتغيرة في sources/manifest.json وتاريخ جلبها.
4. يعيد بناء غرفة القراءة (build_reading_room.py).
5. يقارن الجديد بالقديم: تغيّر رئيس الدولة أو الحكومة أو شكل الحكم (بالمعرّف لا بكتابة الاسم)، والانضمام إلى تكتل أو الخروج منه، وأرقام سنة جديدة من البنك الدولي،
   ويضيف ذلك إلى web/data/rr/changes.json (آخر 24 تحديثاً)، ويكتب ملخصاً لطلب الدمج في out/refresh_summary.md.
الاستعمال: python3 -I scripts/refresh_data.py [--no-fetch]   (--no-fetch: يقارن ما في data/raw بالمنشور دون جلب، للتجربة)
وتشغّله .github/workflows/refresh-data.yml شهرياً، ثم يُفتح طلب دمج لا يُدمج إلا بقرار صاحب المشروع.
"""
import csv
import hashlib
import io
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
D = ROOT / "web/data/rr/d"
CHANGES = ROOT / "web/data/rr/changes.json"
SUMMARY = ROOT / "out/refresh_summary.md"
MAN = ROOT / "sources/manifest.json"
SOURCES = {  # المصدر ← سكربت جلبه
    "wikidata-state-profile": "scripts/fetch_state_profile.py",
    "worldbank-wdi": "scripts/fetch_wdi.py",
    "oecd-dac2a-oda": "scripts/fetch_oda.py",
}
GOV = {"head_of_state": "رئيس الدولة", "head_of_government": "رئيس الحكومة", "government": "شكل الحكم"}
KEEP = 24
BULK = 20  # عضوية واحدة تظهر في هذا العدد من الدول دفعة: استكمال في السجل لا حدث في كل دولة، فتُكتب سطراً واحداً
# ملفات أسماؤها من تسميات ويكي بيانات: (عمود المعرّف، أعمدة التسمية)
LABELS = {"data/raw/wikidata/state_profile.csv": ("val", ("valAr", "valEn")), "data/raw/wikidata/memberships.csv": ("org", ("orgAr", "orgEn"))}


def stabilize(old, new, key, cols):
    """المعرّف نفسه يحتفظ بتسميته السابقة. التسمية في ويكي بيانات يحررها أي زائر، وقد خُرّبت فعلاً
    (2026-12-23: التسمية الإنجليزية لمرشد إيران صارت جملة لا اسماً)، والتحقق من الرؤساء لا يكشف ذلك لأن الاسم ما زال داخل الجملة.
    تُملأ التسمية الفارغة، ويُكتب كل اختلاف في الملخص للمراجعة. يعيد (المحتوى، الملاحظات)."""
    rd = lambda b: list(csv.DictReader(io.StringIO(b.decode("utf-8"), newline="")))
    was = {}
    for r in rd(old):
        for c in cols:
            if r[c]:
                was.setdefault((r[key], c), r[c])
    rows, notes = rd(new), {}
    for r in rows:
        for c in cols:
            o = was.get((r[key], c))
            if o and r[c] != o:
                notes[(r[key], c)] = f"{r[key].rsplit('/', 1)[-1]}: بقي «{o}»، وفي ويكي بيانات الآن {'«' + r[c] + '»' if r[c] else 'بلا تسمية'}"
                r[c] = o
            elif not o and r[c] and any((r[key], k) in was for k in cols):
                notes[(r[key], c)] = f"{r[key].rsplit('/', 1)[-1]}: مُلئت تسمية كانت فارغة: «{r[c]}»"
    if not notes:
        return new, []
    buf = io.StringIO(newline="")
    w = csv.DictWriter(buf, fieldnames=list(rows[0]), lineterminator="\r\n")
    w.writeheader()
    w.writerows(rows)
    return buf.getvalue().encode("utf-8"), sorted(notes.values())


def holders():
    """شاغلو المناصب بمعرّفاتهم: التغيّر تغيّر الشخص، لا تغيّر كتابة اسمه."""
    out = {}
    with open(ROOT / "data/raw/wikidata/state_profile.csv", encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            out.setdefault((r["iso"], r["prop"]), set()).add(r["val"])
    return out


def snapshot():
    out = {}
    for f in sorted(D.glob("*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        out[f.stem] = {"gov": d.get("gov") or {}, "orgs": {o[0]: o[1] for o in d.get("orgs") or []}, "econ": d.get("econ") or {}}
    return out


def manifest_update(changed_sources, now):
    text = MAN.read_text(encoding="utf-8")
    man = json.loads(text)
    touched = []
    for s in man["sources"]:
        if s["id"] not in SOURCES:
            continue
        moved = False
        for f in s.get("files", []):
            b = (ROOT / f["file"]).read_bytes()
            h = hashlib.sha256(b).hexdigest()
            if h != f["sha256"]:
                f["sha256"], f["bytes"], moved = h, len(b), True
        if moved:
            s["retrieved_at"] = now
            if s["id"] == "oecd-dac2a-oda":  # شروط OECD تطلب استشهاد السلسلة نفسه، وفيه سنة الإصدار
                s["attribution"] = json.loads((ROOT / "data/raw/oecd/oda_meta.json").read_text(encoding="utf-8"))["citation"]
            if s["id"] == "worldbank-wdi":
                s["license_verified_at"] = now[:10]  # fetch_wdi.py يتحقق من ترخيص كل مؤشر قبل جلبه
            touched.append(s["id"])
    changed_sources.extend(touched)
    MAN.write_text(json.dumps(man, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    before, held = snapshot(), holders()
    label_notes = []
    problems = []  # مصادر تعذّر جلبها: تبقى ملفاتها السابقة ويُكتب ذلك في الملخص، ولا يسقط التحديث كله (ولا التحقق بعده)
    if "--no-fetch" not in sys.argv:
        man = {x["id"]: x for x in json.loads(MAN.read_text(encoding="utf-8"))["sources"]}
        for sid, script in SOURCES.items():
            keep = {f["file"]: (ROOT / f["file"]).read_bytes() for f in man[sid].get("files", []) if (ROOT / f["file"]).exists()}
            try:
                subprocess.run([sys.executable, "-I", str(ROOT / script)], check=True, timeout=2400)
            except Exception as e:  # noqa: BLE001
                for path, b in keep.items():  # جلب انقطع في منتصفه لا يترك ملفاً نصف مكتوب
                    (ROOT / path).write_bytes(b)
                problems.append(f"{sid}: تعذّر الجلب فبقيت ملفاته السابقة ({str(e)[:160]})")
                continue
            for path, (key, cols) in LABELS.items():
                if path in keep:
                    b, notes = stabilize(keep[path], (ROOT / path).read_bytes(), key, cols)
                    (ROOT / path).write_bytes(b)
                    label_notes += notes
        kept = ROOT / "out/wdi_kept.json"
        if kept.exists() and json.loads(kept.read_text(encoding="utf-8")):
            problems.append("worldbank-wdi: بقيت القيم السابقة لمؤشرات تعذّر جلبها: " + "، ".join(json.loads(kept.read_text(encoding="utf-8"))))
    (ROOT / "out").mkdir(exist_ok=True)
    (ROOT / "out/fetch_problems.json").write_text(json.dumps(problems, ensure_ascii=False) + "\n", encoding="utf-8")
    changed = []
    manifest_update(changed, now)
    subprocess.run([sys.executable, "-I", str(ROOT / "scripts/build_reading_room.py")], check=True)
    after, held_now = snapshot(), holders()
    names = {k: v for k, v in json.loads((ROOT / "web/data/rr/countries.json").read_text(encoding="utf-8"))["countries"].items()}
    ar = {c["id"]: c["ar"] for c in names.values()}
    joins = {}
    for cid, a in after.items():
        for q in a["orgs"]:
            if cid in before and q not in before[cid]["orgs"]:
                joins.setdefault(q, []).append(cid)
    bulk = {q for q, c in joins.items() if len(c) >= BULK}
    items, econ_new = [], {}
    for q in sorted(bulk):
        items.append({"id": None, "kind": "join", "text": f"استكمال في السجل: {after[joins[q][0]]['orgs'][q]} صارت مسجّلة لـ{len(joins[q])} دولة دفعة واحدة"})
    for cid, a in after.items():
        b = before.get(cid)
        if not b:
            continue
        for k, label in GOV.items():
            old, new = b["gov"].get(k) or [], a["gov"].get(k) or []
            if old and new and set(old) != set(new) and (held.get((cid, k)) is None or held.get((cid, k)) != held_now.get((cid, k))):
                items.append({"id": cid, "kind": "gov", "text": f"{ar.get(cid, cid)}: تغيّر {label} في ويكي بيانات: {'، '.join(old)} ← {'، '.join(new)}"})
        joined = [a["orgs"][q] for q in a["orgs"] if q not in b["orgs"] and q not in bulk]
        left = [b["orgs"][q] for q in b["orgs"] if q not in a["orgs"]]
        if joined:
            items.append({"id": cid, "kind": "join", "text": f"{ar.get(cid, cid)}: عضوية جديدة في السجل: {'، '.join(joined[:6])}"})
        if left:
            items.append({"id": cid, "kind": "leave", "text": f"{ar.get(cid, cid)}: خرجت من السجل عضوية: {'، '.join(left[:6])}"})
        for k, v in a["econ"].items():
            ov = b["econ"].get(k)
            if ov and isinstance(v, list) and v[-1] > ov[-1]:
                econ_new.setdefault(k, set()).add(cid)
    run = {"date": now[:10], "sources": changed, "items": items, "econ_new_year": {k: len(v) for k, v in sorted(econ_new.items())}}
    log = json.loads(CHANGES.read_text(encoding="utf-8")) if CHANGES.exists() else {"_meta": {}, "runs": []}
    log["_meta"] = {"note": "سجل التحديثات الدورية (scripts/refresh_data.py): ما تغيّر في ملامح الدول وعضوياتها (ويكي بيانات) وفي سنوات المؤشرات الاقتصادية بين تحديث وآخر. التغيّر تغيّر في السجل، وقد يتأخر عن الواقع أو يسبقه."}
    if changed or items:
        log["runs"] = ([run] + log["runs"])[:KEEP]
    CHANGES.write_text(json.dumps(log, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    # التحقق من التكتلات البارزة بمقالاتها (scripts/verify_blocs.py): إشارات للمراجعة لا تُطبَّق آلياً، ولا يُفشل غيابُ الشبكة التحديث
    blocs_md = ""
    try:
        subprocess.run([sys.executable, "-I", str(ROOT / "scripts/verify_blocs.py")], check=True, timeout=1800)
        blocs_md = (ROOT / "out/bloc_check.md").read_text(encoding="utf-8")
    except Exception as e:  # noqa: BLE001
        blocs_md = f"### التحقق من التكتلات البارزة\n\nتعذّر: {str(e)[:200]}\n"
    # رؤساء الدول والحكومات بصناديق معلومات مقالاتهم (scripts/verify_leaders.py): ويكي بيانات تأخرت عن وقائع رسمية
    try:
        subprocess.run([sys.executable, "-I", str(ROOT / "scripts/verify_leaders.py"), "--budget=2700"], check=True, timeout=3300)
        blocs_md += "\n" + (ROOT / "out/leader_check.md").read_text(encoding="utf-8")
    except Exception as e:  # noqa: BLE001
        blocs_md += f"\n### التحقق من رؤساء الدول والحكومات\n\nتعذّر: {str(e)[:200]}\n"
    # التحقق من الرؤساء يكتب data/verify/leaders.json بعد البناء الأول، وغرفة القراءة تعرض أختامه: يُعاد البناء ليطابق مصدره
    subprocess.run([sys.executable, "-I", str(ROOT / "scripts/build_reading_room.py")], check=True)
    SUMMARY.parent.mkdir(parents=True, exist_ok=True)
    lines = [f"## تحديث البيانات الدوري ({now[:10]})", "", f"المصادر التي تغيّرت ملفاتها: {'، '.join(changed) or 'لا شيء'}", "",
             *(["### مصادر تعذّر جلبها", *[f"- {x}" for x in problems], ""] if problems else []),
             *([f"### تسميات اختلفت في ويكي بيانات ({len(label_notes)})", "", "للمراجعة: الاسم المعروض لا يتغير آلياً ما دام المعرّف نفسه.", "", *[f"- {x}" for x in label_notes[:40]], ""] if label_notes else []),
             f"### تغيّرات الدول ({len(items)})", *[f"- {i['text']}" for i in items[:80]], "" if len(items) <= 80 else f"- …و{len(items) - 80} غيرها",
             "", "### سنوات جديدة في المؤشرات الاقتصادية", *[f"- {k}: {n} دولة" for k, n in run["econ_new_year"].items()],
             "", blocs_md,
             "", "فُحص بـ `npm run check:all`. لا يُدمج إلا بقرار صاحب المشروع، ولا يُنشر قبل `check:launch`.",
             "", "🤖 تحديث آلي بسكربت scripts/refresh_data.py"]
    SUMMARY.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"المصادر المتغيرة: {changed or 'لا شيء'}، وتغيّرات الدول: {len(items)}")


if __name__ == "__main__":
    main()
