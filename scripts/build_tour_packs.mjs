// حزم العرض للرحلات: لكل خطوة أماكن شواهدها، والكيان الذي يقع فيه أول مكان في سنة حدودها، مبسَّطاً.
// غايتها السرعة: العرض السينمائي (web/cinema.js) يحمّل حزمة واحدة صغيرة للرحلة كلها، بدل ملف حدود كامل (0.4 إلى 1.9 م.ب) لكل خطوة.
// لا نص هنا ولا رقم مكتوب باليد: الأماكن من web/data/claim_points.geojson، والحدود والأسماء من web/data/borders/.
// الاستعمال: node scripts/build_tour_packs.mjs [--check]
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const WEB = path.join(ROOT, "web/data");
const OUT = path.join(WEB, "journeys/packs");
const check = process.argv.includes("--check");
const read = (p) => JSON.parse(fs.readFileSync(path.join(WEB, p), "utf8"));

const claimPoints = read("claim_points.geojson").features;
const bordersCache = new Map();
function borders(key) {
  key = String(key);
  if (!bordersCache.has(key)) {
    const modern = key === "modern";
    const b = read(modern ? "borders/modern_countries.geojson" : `borders/borders_${key}.geojson`);
    const l = read(modern ? "borders/modern_labels.json" : `borders/labels_${key}.json`);
    bordersCache.set(key, { b, labels: new Map((l.labels ?? []).map((x) => [x.en, x])) });
  }
  return bordersCache.get(key);
}

// ---------- هندسة ----------
function inRing(pt, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const inPoly = (pt, rings) => inRing(pt, rings[0]) && !rings.slice(1).some((h) => inRing(pt, h));
const polysOf = (g) => (g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []);
function containing(fc, pt) {
  return fc.features.find((f) => f.geometry && f.properties?.NAME && polysOf(f.geometry).some((p) => inPoly(pt, p))) ?? null;
}
function ringArea(r) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return Math.abs(a / 2);
}
// Douglas-Peucker بلا مكتبة
function simplify(pts, tol) {
  if (pts.length <= 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [x1, y1] = pts[a], [x2, y2] = pts[b];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1e-12;
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / len;
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
// الحلقة مغلقة (أولها آخرها)، فتُقسم عند أبعد نقطة عن أولها ويُبسَّط كل نصف وحده
function simplifyRing(r, tol) {
  let k = 0, far = -1;
  for (let i = 1; i < r.length - 1; i++) { const d = Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]); if (d > far) { far = d; k = i; } }
  if (k === 0) return r;
  return [...simplify(r.slice(0, k + 1), tol), ...simplify(r.slice(k), tol).slice(1)];
}
const r3 = (v) => Math.round(v * 1000) / 1000;
const r4 = (v) => Math.round(v * 10000) / 10000;

// الكيان مبسَّطاً: الحلقات الخارجية وحدها (الحدّ المرسوم لا الثقوب)، وأكبر ستة أجزاء لا يقل جزء منها عن 3% من أكبرها
function territory(key, pt) {
  const { b, labels } = borders(key);
  const f = containing(b, pt);
  if (!f) return null;
  const outers = polysOf(f.geometry).map((p) => p[0]).map((r) => [r, ringArea(r)]).sort((x, y) => y[1] - x[1]);
  const big = outers[0][1];
  const xs = outers.flatMap(([r]) => r.map((p) => p[0])), ys = outers.flatMap(([r]) => r.map((p) => p[1]));
  const diag = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const tol = Math.max(0.03, diag * 0.004);
  const rings = outers.filter(([, a]) => a >= big * 0.03).slice(0, 6)
    .map(([r]) => simplifyRing(r, tol).map(([x, y]) => [r3(x), r3(y)])).filter((r) => r.length >= 4);
  const p = f.properties;
  const lab = labels.get(p.NAME);
  // الاسم العربي وحده (قاعدة صاحب المشروع)، فإن لم يوجد لا يُكتب اسم على الكيان
  const name = p.NAME_AR || lab?.ar || null;
  const main = outers[0][0];
  const lp = lab && lab.x != null ? [r3(lab.x), r3(lab.y)] : [r3(main.reduce((s, q) => s + q[0], 0) / main.length), r3(main.reduce((s, q) => s + q[1], 0) / main.length)];
  return { name, en: p.NAME, lp, rings };
}

function places(st) {
  const ids = st.items.filter((it) => it.id).map((it) => it.id);
  if (!ids.length) return [];
  return claimPoints.filter((f) => ids.some((id) => f.properties.claim_ids.includes(`,${id},`)))
    .map((f) => ({ n: f.properties.name_ar, c: f.geometry.coordinates.map(r4) }));
}

const index = read("journeys/index.json");
const out = new Map();
for (const j of index) {
  const journey = read(`journeys/${j.id}.json`);
  const steps = journey.steps.map((st) => {
    const ps = places(st);
    const terr = ps.length && (st.kind === "evidence" || st.kind === "limits") ? territory(st.border, ps[0].c) : null;
    return { places: ps, terr };
  });
  out.set(j.id, {
    _meta: {
      source: "web/data/journeys، web/data/claim_points.geojson، web/data/borders (حدود Historical Basemaps وNatural Earth وتسمياتها)",
      rule: "الكيان الذي يقع فيه أول مكان في الخطوة في سنة حدودها، حلقاته الخارجية مبسّطة؛ يولّدها scripts/build_tour_packs.mjs",
    },
    id: j.id,
    steps,
  });
}

let bad = 0;
if (!check) fs.mkdirSync(OUT, { recursive: true });
for (const [id, pack] of out) {
  const file = path.join(OUT, `${id}.json`);
  const text = JSON.stringify(pack) + "\n";
  if (check) {
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text) { console.error(`حزمة العرض غير مطابقة: ${path.relative(ROOT, file)}`); bad++; }
  } else fs.writeFileSync(file, text);
}
if (check) {
  const extra = fs.existsSync(OUT) ? fs.readdirSync(OUT).filter((f) => !out.has(f.replace(/\.json$/, ""))) : [];
  for (const f of extra) { console.error(`حزمة عرض زائدة: ${f}`); bad++; }
  if (bad) process.exit(1);
}
const sizes = [...out.keys()].map((id) => fs.existsSync(path.join(OUT, `${id}.json`)) ? fs.statSync(path.join(OUT, `${id}.json`)).size : 0);
const terrs = [...out.values()].reduce((s, p) => s + p.steps.filter((x) => x.terr).length, 0);
console.log(`حزم العرض: ${check ? "مطابقة" : "كُتبت"} (${out.size} رحلات، ${terrs} كياناً، الأكبر ${Math.round(Math.max(...sizes) / 1024)} ك.ب)`);
