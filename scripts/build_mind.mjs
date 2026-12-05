// يبني web/data/mind.json من mind/mind.json: عقل الأطلس، شبكة متغيرات كل حافة فيها فرضية من سُنّة موثّقة.
// تقدير الحافة (الاحتمال والثقة وعدد الشواهد والاختبار الكمي) يُقرأ من web/data/sunan.json الذي يولّده sunan/check_sunan.mjs،
// فلا يُكتب تقدير يدوياً. والسلسلة (مسار من حافتين إلى أربع) قوتها قوة أضعف حلقة فيها: السلسلة لا تقوى بطولها.
// الشروط (يفشل بها البناء، فتدخل check:all):
//   - كل حافة تصل متغيرين معرّفين، وتحيل إلى سُنّة موجودة، وإشارتها + أو -.
//   - كل سُنّة في الأطلس لها حافة واحدة على الأقل، فلا تبقى سُنّة خارج العقل.
//   - مفتاح القياس من المفاتيح التي تحسبها scripts/build_readings.py وحدها.
// الاستعمال: node scripts/build_mind.mjs [--check]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const check = process.argv.includes("--check");
const SRC = read("mind/mind.json");
const sunan = read("web/data/sunan.json").sunan;
const EST = read("scripts/config/estimative.json");
const MEASURES = new Set(["pop", "stability", "epidemics", "famines", "gdppc"]);
const errors = [];

const nodes = new Map();
for (const n of SRC.nodes) {
  if (nodes.has(n.id)) errors.push(`متغير مكرر: ${n.id}`);
  if (n.measure != null && !MEASURES.has(n.measure)) errors.push(`${n.id}: مفتاح قياس غير معروف ${n.measure}`);
  nodes.set(n.id, n);
}
const sunnaById = new Map(sunan.map((s) => [s.id, s]));
// رتبة الاحتمال من سلّم اللغة التقديرية: الأعلى أقوى، وغير المقدَّر -1
const LIK = EST.likelihood.map((l) => l.id);
const likRank = (a) => (a?.likelihood ? LIK.indexOf(a.likelihood) : -1);

const seenEdge = new Set();
const edges = SRC.edges.map((e) => {
  if (seenEdge.has(e.id)) errors.push(`حافة مكررة: ${e.id}`);
  seenEdge.add(e.id);
  for (const k of ["from", "to"]) if (!nodes.has(e[k])) errors.push(`${e.id}: متغير غير معرّف ${e[k]}`);
  if (!["+", "-"].includes(e.sign)) errors.push(`${e.id}: إشارة غير صالحة ${e.sign}`);
  const s = sunnaById.get(e.sunna);
  if (!s) { errors.push(`${e.id}: سُنّة غير موجودة ${e.sunna}`); return null; }
  const a = s.assessment ?? null;
  const A = nodes.get(e.from)?.ar, B = nodes.get(e.to)?.ar;
  return {
    id: e.id, from: e.from, to: e.to, sign: e.sign, sunna: e.sunna, sunna_name: s.name, hypothesis: s.hypothesis,
    label: `زيادة ${A} ${e.sign === "+" ? "تزيد" : "تُنقص"} ${B}`,
    assessment: {
      likelihood: a?.likelihood ?? null, likelihood_ar: a?.likelihood_ar ?? EST.unassessed, confidence_ar: a?.confidence_ar ?? null,
      rank: likRank(a), supporting: s.supporting.length, limiting: s.limiting.filter((l) => l.kind === "claim").length,
      quant: (s.quantitative ?? []).map((q) => q.verdict),
    },
  };
}).filter(Boolean);
for (const s of sunan) if (!edges.some((e) => e.sunna === s.id)) errors.push(`سُنّة بلا حافة في العقل: ${s.id}`);

// السلاسل: كل مسار بسيط من حافتين إلى أربع، وقوته أضعف حلقة فيه. ترتيبها بالقوة ثم بالطول
const out = new Map();
for (const e of edges) out.set(e.from, [...(out.get(e.from) ?? []), e]);
const chains = [];
function walk(pathE, visited) {
  if (pathE.length >= 2) {
    const weakest = pathE.reduce((w, e) => (e.assessment.rank < w.assessment.rank ? e : w), pathE[0]);
    // الإشارة الصافية: حاصل ضرب الإشارات (نقصان في نقصان زيادة)
    const sign = pathE.filter((e) => e.sign === "-").length % 2 ? "-" : "+";
    chains.push({ edges: pathE.map((e) => e.id), nodes: [pathE[0].from, ...pathE.map((e) => e.to)], sign, weakest: weakest.id, rank: weakest.assessment.rank, strength_ar: weakest.assessment.likelihood_ar });
  }
  if (pathE.length === 4) return;
  const last = pathE[pathE.length - 1].to;
  for (const e of out.get(last) ?? []) if (!visited.has(e.to)) walk([...pathE, e], new Set([...visited, e.to]));
}
for (const e of edges) walk([e], new Set([e.from, e.to]));
chains.sort((a, b) => b.rank - a.rank || a.edges.length - b.edges.length || a.edges.join().localeCompare(b.edges.join()));

if (errors.length) { console.error(errors.join("\n")); console.error(`عقل الأطلس: ${errors.length} خطأ`); process.exit(1); }
const doc = {
  _meta: {
    note: SRC._meta.note, sign: SRC._meta.sign,
    chains: "مسار من حافتين إلى أربع؛ قوته أضعف حلقة فيه، فالسلسلة لا تقوى بطولها. الإشارة الصافية حاصل ضرب الإشارات.",
    built_by: "scripts/build_mind.mjs من mind/mind.json وweb/data/sunan.json",
  },
  nodes: SRC.nodes, edges, chains,
};
const file = path.join(ROOT, "web/data/mind.json");
const text = JSON.stringify(doc) + "\n";
const measured = SRC.nodes.filter((n) => n.measure).length;
if (check) {
  if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text) { console.error("web/data/mind.json لا يطابق المصدر: شغّل node scripts/build_mind.mjs"); process.exit(1); }
  console.log(`عقل الأطلس: مطابق (${SRC.nodes.length} متغيراً، ${measured} مقيس، ${edges.length} حافة من ${sunan.length} سُنّة، ${chains.length} سلسلة)`);
} else {
  fs.writeFileSync(file, text);
  console.log(`كُتب web/data/mind.json: ${SRC.nodes.length} متغيراً، ${measured} مقيس، ${edges.length} حافة، ${chains.length} سلسلة`);
}
