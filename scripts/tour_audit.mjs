// تدقيق جودة الجولات: لكل رحلة زمنها المقدَّر، وما عُرض من شواهدها، وما يُنبَّه إليه.
// يستعمل خطة العرض نفسها التي يقرؤها المتصفح (web/tour_plan.js)، فلا يختلف الحساب بين التدقيق والعرض.
// الشروط (تفشل بها الأداة، فتدخل check:all):
//   1. كل شاهد في الرحلة (مؤيد أو مقيِّد) يُعرض نصه في العرض السينمائي. الحذف للاختصار ممنوع.
//   2. كل تحفظ على السُّنّة يُعرض.
//   3. لا فكرة تتجاوز 14 ثانية ولا خطوة 45 ثانية (علامة على حشو يحتاج تقسيماً)، ولا إيقاع يتجاوز 4 كلمات في الثانية.
// الاستعمال: node scripts/tour_audit.mjs [--report]
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const ctx = {};
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "web/tour_plan.js"), "utf8"), ctx);
const { stepTimeline, stepBeats, chunkMs, wc } = ctx.tourPlan;
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, "web/data", p), "utf8"));
const report = process.argv.includes("--report");

// ثوابت العرض كما في web/cinema.js: بطاقة الافتتاح، وأدنى زمن لخطوة، ونهاية رسم الكيان والدبابيس، والخاتمة
const INTRO = 2600, MIN_STEP = 3400, TAIL = 650, TERR_END = 3050, CLOSING = 7100;
const NARROW = 4; // مقاطع الجوال (الأضيق، فهو الأطول زمناً)

const errors = [];
const rows = [];
const omitted = [];
for (const { id } of read("journeys/index.json")) {
  const J = read(`journeys/${id}.json`), P = read(`journeys/packs/${id}.json`);
  let total = 0, shownWords = 0;
  const per = [];
  J.steps.forEach((st, i) => {
    const I = i === 0 ? INTRO : 0;
    const { chunks, textMs } = stepTimeline(st, NARROW);
    const beats = stepBeats(st);
    const pk = P.steps[i];
    let visual = I + 2600;
    if (pk.terr) visual = Math.max(visual, I + TERR_END);
    if (pk.places.length) visual = Math.max(visual, I + 1500 + pk.places.length * 220 + 600);
    if (st.kind === "end") visual = I + CLOSING;
    const dur = Math.max(visual, I + textMs + TAIL, I + MIN_STEP);
    total += dur;
    const w = chunks.reduce((s, c) => s + wc(c.t), 0);
    shownWords += w;
    per.push(`${i}:${st.kind[0]}${(dur / 1000).toFixed(1)}`);
    if (report) for (const o of beats.omitted ?? []) omitted.push(`${id} خطوة ${i + 1} · ${o.kind}: ${o.why} — «${o.text}»`);
    // الشرط 1 و2: كل شاهد وكل تحفظ له فكرة في الخطة
    st.items.forEach((it, k) => {
      if (it.statement && !beats.some((b) => b.text === it.statement)) errors.push(`${id} خطوة ${i + 1}: الشاهد ${it.id} لا يُعرض`);
      // التحفظ يُعرض، وقد تُحذف منه عبارة قيلت قبله في الخطوة نفسها، لا كله
      if (it.caution && !beats.some((b) => b.caution === it.caution)) errors.push(`${id} خطوة ${i + 1}: تحفظ لا يُعرض`);
      void k;
    });
    // فكرة واحدة تطول أكثر من 14 ثانية، أو خطوة أكثر من 45: علامة حشو أو حاجة إلى تقسيم
    if (textMs > 45000) errors.push(`${id} خطوة ${i + 1}: نصها ${(textMs / 1000).toFixed(1)} ثانية، يحتاج تقسيماً`);
    // نص الشاهد الموثّق لا يُختصر مهما طال، فالحد على النص التحريري وحده
    for (const [bi, b] of beats.entries()) {
      if (b.kind === "claim" || b.kind === "limit" && b.claim != null) continue;
      const ms = chunks.filter((c) => c.beat === bi).reduce((s, c) => s + chunkMs(c), 0);
      if (ms > 14000) errors.push(`${id} خطوة ${i + 1}: فكرة واحدة ${(ms / 1000).toFixed(1)} ثانية («${b.text.slice(0, 40)}…»)`);
    }
    const wps = textMs ? w / (textMs / 1000) : 0;
    if (wps > 4) errors.push(`${id} خطوة ${i + 1}: إيقاع ${wps.toFixed(1)} كلمة في الثانية، أسرع من القراءة`);
  });
  rows.push({ id, steps: J.steps.length, sec: Math.round(total / 1000), words: shownWords, per: per.join(" ") });
}

if (report || errors.length) {
  for (const r of rows) console.log(`${r.id.padEnd(13)} ${String(r.sec).padStart(4)} ث  ${String(r.steps).padStart(2)} خطوة  ${String(r.words).padStart(4)} كلمة  | ${r.per}`);
}
if (report && omitted.length) console.log(`\nما لم يُكرَّر (قيل في الخطوة نفسها):\n${omitted.join("\n")}`);
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
const secs = rows.map((r) => r.sec);
console.log(`تدقيق الجولات: كل الشواهد والتحفظات معروضة (${rows.length} رحلات، من ${Math.min(...secs)} إلى ${Math.max(...secs)} ثانية)`);
