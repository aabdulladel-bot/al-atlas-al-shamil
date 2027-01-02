"""الاختبار على الماضي: قدرة عدسة الاستشراف على تمييز الدول التي ستشهد نزاعاً مسلحاً.

- البروتوكول في PROTOCOL.md وprotocol.json، وقد سُجّلا قبل التشغيل.
- درجات المحورين تُحسب بقارئات المرصد ودالة الرتب نفسها في الموقع، مع إزاحة السنوات إلى سنة الوقوف.
- الاستعمال: python3 -I analysis/backtest/backtest.py --inputs   (فحص المدخلات، بلا أي نتيجة)
            python3 -I analysis/backtest/backtest.py [--check]
"""
import csv
import gzip
import io
import json
import math
import sys
import zipfile
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import build_khaldun as K  # noqa: E402
import build_observatory as O  # noqa: E402

HERE = Path(__file__).resolve().parent
P = json.loads((HERE / "protocol.json").read_text(encoding="utf-8"))
OUT = HERE / "results.json"
OBS_CFG = json.loads(O.CFG.read_text(encoding="utf-8"))
KH_CFG = json.loads(K.CFG.read_text(encoding="utf-8"))
AXES = {k: v["conditions"] for k, v in json.loads((ROOT / "scripts/config/foresight.json").read_text(encoding="utf-8"))["axes"].items()}
NAMES = O.modern_names()
ISO = O.name_to_iso3()
ALIASES = {**OBS_CFG["aliases"], **P["aliases_historic"]}
BASE_EXCL = frozenset((x["conflict_id"], x["location"]) for x in OBS_CFG["location_exclusions"]["items"])
_cache = {}


def raw(source, file=None):
    key = (source, file)
    if key not in _cache:
        _cache[key] = O.verified_bytes(O.manifest_entry(source), file)
    return _cache[key]


def ucdp(source):
    z = zipfile.ZipFile(io.BytesIO(raw(source)))
    return list(csv.DictReader(io.StringIO(z.read(z.infolist()[0]).decode("utf-8-sig"))))


ACD = ucdp("ucdp-prio-acd-261")


def places(s):
    return [ALIASES.get(x.strip(), x.strip()) for x in s.split(", ")]


def no_battle_exclusions():
    """النزاع بين الدول: موقع لم تُسجَّل على أرضه معركة واحدة في ذلك النزاع (يُحكم فقط حيث للنزاع صفوف معارك)."""
    fought = {}
    for r in ucdp("ucdp-brd-conf-261"):
        fought.setdefault(r["conflict_id"], set()).update(places(r["battle_location"]))
    return frozenset((r["conflict_id"], n) for r in ACD if r["type_of_conflict"] == "2" and r["conflict_id"] in fought
                     for n in places(r["location"]) if n not in fought[r["conflict_id"]])


EXCL = BASE_EXCL | no_battle_exclusions()
YEARS = {1: {}, 2: {}}  # الشدة الدنيا -> {الدولة: سنوات}
for _r in ACD:
    for _n in places(_r["location"]):
        if (_r["conflict_id"], _n) in EXCL:
            continue
        for _lv in (1, 2):
            if int(_r["intensity_level"]) >= _lv:
                YEARS[_lv].setdefault(_n, set()).add(int(_r["year"]))


def wpp():
    if "wpp" not in _cache:
        out = {}
        for r in csv.DictReader(io.StringIO(gzip.decompress(raw("un-wpp-2024-medium")).decode("utf-8-sig"))):
            if r["LocTypeName"] == "Country/Area" and r["ISO3_code"] and 1995 <= int(r["Time"]) <= 2025:
                out[(r["ISO3_code"], int(r["Time"]))] = (float(r["TPopulation1July"] or 0), float(r["IMR"] or 0))
        _cache["wpp"] = out
    return _cache["wpp"]


def indicator(ind, lo, hi, excl, aliases, pop_year):
    i = {**ind, "years": [lo, hi]}
    data = raw(i["source"], i.get("file"))
    if i["reader"] == "ucdp_years":
        return O.read_ucdp_years(data, i, NAMES, aliases, excl)[0]
    if i["reader"] == "ucdp_sum":
        return O.read_ucdp_sum(data, i, NAMES, aliases, excl)[0]
    if i["reader"] == "gapminder_latest":
        return {k: v["value"] for k, v in O.read_gapminder_latest(data, i, NAMES)[0].items()}
    if i["reader"] == "gapminder_trade_volume":
        return {k: v["value"] for k, v in O.read_gapminder_trade_volume(data, raw(i["source"], i["file2"]), i, NAMES)[0].items()}
    if i["id"] == "population_2024":
        return {n: round(wpp()[(ISO[n], pop_year)][0], 1) for n in NAMES if (ISO.get(n), pop_year) in wpp()}
    raise SystemExit(f"مؤشر بلا قارئ في الاختبار: {i['id']}")


def axes_at(t, excl=EXCL, aliases=ALIASES, pop_year=None):
    """محورا العدسة في نهاية السنة t، بالمنهج نفسه في build_khaldun.py وbuild_foresight.py."""
    by = {i["id"]: i for i in OBS_CFG["indicators"]}
    pop_year = pop_year or t
    lo = t - P["window_years"] + 1
    pop = indicator(by["population_2024"], lo, t, excl, aliases, pop_year)
    conds = {}
    for c in KH_CFG["conditions"]:
        if c.get("scored") is False:
            continue
        per = {}
        for s in c["indicators"]:
            vals = indicator(by[s["id"]], lo, t, excl, aliases, pop_year)
            if "per" in s:
                vals = {k: v * 100 / pop[k] for k, v in vals.items() if pop.get(k)}
            for k, sc in K.rank_scores(vals, s["direction"] == "lower_is_better").items():
                per.setdefault(k, {}).setdefault(s.get("group", ""), []).append((sc, s.get("weight", 1)))
        out = {}
        for k, groups in per.items():
            gs = [sum(a * w for a, w in v) / sum(w for _, w in v) for v in groups.values()]
            if c.get("combine") == "harmonic":
                out[k] = 0.0 if min(gs) <= 0 else len(gs) / sum(1 / x for x in gs)
            else:
                out[k] = sum(gs) / len(gs)
        conds[c["id"]] = {k: round(v, 3) for k, v in out.items()}
    res = {}
    for a, ids in AXES.items():
        for n in NAMES:
            v = [conds[i][n] for i in ids if n in conds[i]]
            if v:
                res.setdefault(n, {})[a] = round(sum(v) / len(v), 3)
    return res


def neighbours():
    """الجوار البري: دولتان تشتركان في نقطتين فأكثر من الحد نفسه في Natural Earth (حدود اليوم)."""
    pts = {}

    def walk(c, n):
        if isinstance(c[0], (int, float)):
            pts.setdefault((round(c[0], 4), round(c[1], 4)), set()).add(n)
        else:
            for x in c:
                walk(x, n)
    for f in json.loads(O.NE_RAW.read_text(encoding="utf-8"))["features"]:
        walk(f["geometry"]["coordinates"], f["properties"]["NAME"])
    cnt = {}
    for s in pts.values():
        for a in s:
            for b in s:
                if a != b:
                    cnt[(a, b)] = cnt.get((a, b), 0) + 1
    out = {}
    for (a, b), c in cnt.items():
        if c >= 2:
            out.setdefault(a, set()).add(b)
    return out


NB = neighbours()


def members(t):
    inv = {c: n for n, c in ISO.items() if n in NAMES}
    text = raw("unga-ideal-points-voeten", "data/raw/unga-voeten/IdealpointestimatesFP_2026FP.csv").decode("utf-8")
    codes = {P["iso_aliases"].get(r["iso3c"], r["iso3c"]) for r in csv.DictReader(io.StringIO(text)) if r["year"] == str(t)}
    return {inv[c] for c in codes if c in inv}


def frame(t):
    """صفوف الدول في سنة الوقوف t: خصائص من سنوات ≤ t فقط."""
    key = ("frame", t)
    if key in _cache:
        return _cache[key]
    ax, rows, dropped = axes_at(t), [], []
    y1 = YEARS[1]
    lo = t - P["window_years"] + 1
    for n in sorted(members(t)):
        pop, imr = wpp().get((ISO[n], t), (0, 0))
        if pop * 1000 < P["min_population"]:
            continue
        if len(ax.get(n, {})) < 2:
            dropped.append(n)
            continue
        past = [y for y in y1.get(n, ()) if y <= t]
        nb = NB.get(n, set())
        rows.append({
            "name": n, "conflict_years": math.log1p(sum(y >= lo for y in past)),
            "quiet": not any(y >= lo for y in past),
            "since_last": math.log1p(t - max(past) if past else t - 1945),
            **ax[n], "log_pop": math.log(pop), "imr": math.log(imr),
            "neighbours": sum(any(t - 5 < y <= t for y in y1.get(b, ())) for b in nb) / len(nb) if nb else 0.0,
        })
    _cache[key] = (rows, dropped)
    return _cache[key]


def outcome(rows, t, h, level):
    return np.array([float(any(t < y <= t + h for y in YEARS[level].get(r["name"], ()))) for r in rows])


def fit(X, y, lam):
    """انحدار لوجستي بتنعيم ثابت (لا يُنعَّم الثابت)، بطريقة نيوتن."""
    A = np.c_[np.ones(len(X)), X]
    w = np.zeros(A.shape[1])
    R = lam * np.eye(A.shape[1])
    R[0, 0] = 0
    for _ in range(100):
        p = 1 / (1 + np.exp(-A @ w))
        step = np.linalg.solve(A.T @ (A * (p * (1 - p))[:, None]) + R + 1e-9 * np.eye(len(w)), A.T @ (y - p) - R @ w)
        w += step
        if np.abs(step).max() < 1e-10:
            break
    return w


def predict(feats, tr_rows, tr_y, te_rows):
    if not feats:
        return np.full(len(te_rows), tr_y.mean())
    X = np.array([[r[f] for f in feats] for r in tr_rows])
    Z = np.array([[r[f] for f in feats] for r in te_rows])
    m, s = X.mean(0), X.std(0)
    s[s == 0] = 1
    w = fit((X - m) / s, tr_y, P["ridge"])
    return 1 / (1 + np.exp(-np.c_[np.ones(len(Z)), (Z - m) / s] @ w))


def auc(p, y):
    a, b = p[y == 1], p[y == 0]
    if not len(a) or not len(b):
        return float("nan")
    d = a[:, None] - b[None, :]
    return float(((d > 1e-12) + 0.5 * (np.abs(d) <= 1e-12)).mean())


def r3(x):
    return None if x is None or not math.isfinite(x) else round(float(x), 3)


def ci(v):
    v = v[np.isfinite(v)]
    return [r3(np.percentile(v, 2.5)), r3(np.percentile(v, 97.5))] if len(v) else [None, None]


def boot_aucs(p, y, counts):
    """AUC لكل عيّنة معاد سحبها، من عدد مرات سحب كل دولة: مساوٍ تماماً لحسابها عيّنةً عيّنة، وأسرع."""
    pos, neg = y == 1, y == 0
    d = p[pos][:, None] - p[neg][None, :]
    W = (d > 1e-12) + 0.5 * (np.abs(d) <= 1e-12)
    a, b = counts[:, pos], counts[:, neg]
    with np.errstate(invalid="ignore", divide="ignore"):
        return ((a @ W) * b).sum(1) / (a.sum(1) * b.sum(1))


def evaluate(t, h, level, quiet_only):
    def take(c):
        rows = [r for r in frame(c)[0] if r["quiet"] or not quiet_only]
        return rows, outcome(rows, c, h, level)
    cuts = [c for c in range(P["first_training_cutoff"], t, P["step"]) if c + h <= t]
    tr = [take(c) for c in cuts]
    tr_rows, tr_y = [r for a, _ in tr for r in a], np.concatenate([b for _, b in tr])
    rows, y = take(t)
    preds = {m["id"]: predict(m["features"], tr_rows, tr_y, rows) for m in P["models"] + P["exploratory"]["models"]}
    ref = "base" if quiet_only else "persist"
    idx = np.random.default_rng(P["seed"]).integers(0, len(y), (P["bootstrap"], len(y)))
    counts = np.stack([np.bincount(i, minlength=len(y)) for i in idx]).astype(float)
    bs = {k: (p - y) ** 2 for k, p in preds.items()}
    point = {k: 0.5 if k == "base" else auc(p, y) for k, p in preds.items()}
    boot = {k: np.full(len(idx), 0.5) if k == "base" else boot_aucs(p, y, counts) for k, p in preds.items()}

    def diff(k, other):
        d = bs[k] - bs[other]
        return {"d_auc": r3(point[k] - point[other]), "d_auc_ci": ci(boot[k] - boot[other]),
                "d_brier": r3(d.mean()), "d_brier_ci": ci(counts @ d / len(y))}
    res = {k: {"auc": r3(point[k]), "auc_ci": ci(boot[k]), "brier": r3(bs[k].mean()), "mean_p": r3(p.mean()),
               **(diff(k, ref) if k != ref else {})} for k, p in preds.items()}
    return {"cutoff": t, "from": t + 1, "to": t + h, "train_cutoffs": cuts, "n_train": len(tr_y), "events_train": int(tr_y.sum()),
            "n": len(y), "events": int(y.sum()), "ref": ref, "models": res,
            "contrasts": {f"{a}-{b}": diff(a, b) for a, b in P["exploratory"]["contrasts"]}}, rows, y, preds


def verdict(wins, model, primary, quiet_only):
    """قاعدة الحكم المسجّلة. البند 1 (كل الدول): الفاصلان في النافذة الأساسية واتفاق الاتجاه في البقية.
    والبند 2 (النزاع الجديد): الفاصلان في النافذة الأساسية وحدها، ويُسجَّل اتفاق الاتجاه للقارئ."""
    main = next(w for w in wins if w["cutoff"] == primary)["models"][model]
    ok = main["d_auc_ci"][0] is not None and main["d_auc_ci"][0] > 0 and main["d_brier_ci"][1] < 0
    same = all(w["models"][model]["d_auc"] > 0 and w["models"][model]["d_brier"] < 0 for w in wins if w["cutoff"] != primary)
    return {"primary_ci": ok, "same_direction": same, "rule_met": ok and (quiet_only or same)}


def lists(rows, y, preds, model, k=20):
    o = np.argsort(-preds[model], kind="stable")
    rank = {rows[i]["name"]: n + 1 for n, i in enumerate(o)}
    return {"k": k, "hits": int(y[o[:k]].sum()),
            "top": [{"c": rows[i]["name"], "p": r3(preds[model][i]), "y": int(y[i])} for i in o[:k]],
            "events": sorted(({"c": rows[i]["name"], "rank": rank[rows[i]["name"]], "p": r3(preds[model][i])} for i in np.flatnonzero(y)), key=lambda e: e["rank"])}


def quadrants(t, h):
    rows = frame(t)[0]
    y = outcome(rows, t, h, 1)
    out = {}
    for r, v in zip(rows, y):
        q = ("held" if r["u_state"] >= 0.5 else "eroded") + "+" + ("connected" if r["u_exchange"] >= 0.5 else "fragmented")
        for key, on in ((q, True), (q + "|quiet", r["quiet"])):
            if on:
                e = out.setdefault(key, {"n": 0, "events": 0})
                e["n"] += 1
                e["events"] += int(v)
    for e in out.values():
        e["rate"] = r3(e["events"] / e["n"])
    return dict(sorted(out.items()))


def check_inputs():
    """لا نتيجة هنا: هل يعيد المحرّك موقع كل دولة اليوم كما في الموقع، وكم دولة في كل نافذة؟"""
    live = json.loads((ROOT / "web/data/foresight.json").read_text(encoding="utf-8"))["countries"]
    mine = axes_at(2025, BASE_EXCL, OBS_CFG["aliases"], 2024)
    bad = [(c, v["axes"], mine.get(c)) for c, v in live.items() for a in AXES
           if v["axes"].get(a) is not None and abs(v["axes"][a] - mine.get(c, {}).get(a, 9)) > 0.0015]
    if bad:
        raise SystemExit(f"المحرّك لا يعيد محوري الموقع: {len(bad)} {bad[:3]}")
    return len(live)


def build():
    check_inputs()
    res = {"_meta": {"protocol": "analysis/backtest/protocol.json", "registered": P["registered"], "seed": P["seed"], "bootstrap": P["bootstrap"],
                     "exclusions": sorted(f"{c}:{n}" for c, n in EXCL)}, "runs": {}, "verdicts": {}, "lists": {}, "quadrants": {}}
    for hz in P["horizons"]:
        for oc in P["outcomes"]:
            for sub in ("all", "quiet"):
                if oc["id"] == "war" and sub == "quiet":
                    continue
                key = f"{hz['id']}.{oc['id']}.{sub}"
                wins = []
                for t in hz["cutoffs"]:
                    w, rows, y, preds = evaluate(t, hz["years"], oc["min_intensity"], sub == "quiet")
                    wins.append(w)
                    if t == hz["primary"] and oc["id"] == P["primary_outcome"]:
                        res["lists"][key] = {m: lists(rows, y, preds, m) for m in ("persist", "lens", "full") if not (sub == "quiet" and m == "persist")}
                res["runs"][key] = wins
                res["verdicts"][key] = {m: verdict(wins, m, hz["primary"], sub == "quiet") for m in ("lens", "full")}
        res["quadrants"][hz["id"]] = {str(t): quadrants(t, hz["years"]) for t in hz["cutoffs"]}
    return res


def close(a, b):
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(close(a[k], b[k]) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(close(x, y) for x, y in zip(a, b))
    if isinstance(a, float) or isinstance(b, float):
        return a is not None and b is not None and abs(a - b) <= 0.0015
    return a == b


if __name__ == "__main__":
    if "--inputs" in sys.argv:
        print("محورا الموقع أُعيد حسابهما مطابقين:", check_inputs(), "دولة")
        for t in range(1995, 2021, 5):
            rows, dropped = frame(t)
            print(t, "عينة", len(rows), "بلا نزاع سابق", sum(r["quiet"] for r in rows), "مستبعدة لنقص المحورين", dropped)
        print("جوار السودان:", sorted(NB["Sudan"]), "| استثناءات المواقع:", len(EXCL))
    else:
        res = build()
        if "--check" in sys.argv:
            if not close(json.loads(OUT.read_text(encoding="utf-8")), json.loads(json.dumps(res))):
                raise SystemExit("analysis/backtest/results.json لا يطابق مولّده: شغّل npm run analyze:backtest")
            print("الاختبار على الماضي: مطابق")
        else:
            OUT.write_text(json.dumps(res, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
            print("كُتب", OUT.relative_to(ROOT))
