// اختبار غرفة القراءة (web/index.html): كل ملفات الدول، وعلاقات الأحداث وأوراقها، والتكتلات، والصفحات الثابتة، على الحاسوب والجوال.
// اختبار الدخان الآخر (scripts/ui_smoke.mjs) يفتح map.html وحدها، فكانت غرفة القراءة تُنشر بلا اختبار حتى 2026-12-22.
// يفشل بخطأ في وحدة التحكم، أو ملف مفقود، أو صفحة فارغة أو عالقة، أو قيمة برمجية ظاهرة (undefined، NaN)، أو تمرير أفقي،
// أو مخالفة لقواعد المضمون أدناه. الاستعمال: node scripts/rr_smoke.mjs   (نحو دقيقة)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../web");
let chromium;
try { ({ chromium } = await import("playwright")); } catch { ({ chromium } = createRequire(join(execSync("npm root -g").toString().trim(), "x.js"))("playwright")); }
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const srv = createServer(async (q, r) => {
  try { const p = decodeURIComponent(q.url.split("?")[0]); const b = await readFile(join(ROOT, p === "/" ? "index.html" : p)); r.writeHead(200, { "content-type": MIME[extname(p)] ?? "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); }
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const URL0 = `http://127.0.0.1:${srv.address().port}/index.html`;
const J = async (p) => JSON.parse(await readFile(join(ROOT, "data/rr", p), "utf8"));
const RR = await J("countries.json"), cs = Object.values(RR.countries), ev = Object.keys((await J("events.json")).pairs), bl = Object.keys((await J("blocs.json")).blocs);
const claimsOf = {}, eventsOf = {};
await Promise.all(cs.map(async (c) => { const d = await J(`d/${c.id}.json`); claimsOf[c.id] = d.claims.length; eventsOf[c.id] = (d.events ?? []).length; }));
const post = cs.filter((c) => c.post).map((c) => c.id);
const fixed = ["#/", "#/countries", "#/orbit/SAU", "#/wall", "#/blocs", "#/energy", "#/method", "#/changes", "#/compare/SAU/EGY,TUR,IDN"];
// زوجان لهما إرث جزئي في موضع العمران: لا يجوز أن تقول الصفحة «لا إرث سياسي مشترك» (السعودية وتركيا والعثمانيون)
const ent = RR._meta.entities, byIso = Object.fromEntries(cs.map((c) => [c.id, c]));
const heirs = (id) => { const [a, b] = id.split("-").map((x) => byIso[x]); return !!a?.dna && !!b?.dna && a.dna.some((_, i) => [a.dna[i], a.dna_pop?.[i]].some((k) => k && ent[k]?.pol && [b.dna[i], b.dna_pop?.[i]].includes(k))); };
if (!ev.includes("SAU-TUR")) fixed.push("#/paper/SAU-TUR", "#/paper-en/SAU-TUR");
const plan = {
  desktop: { vp: { width: 1280, height: 900 }, list: [...fixed, ...cs.map((c) => `#/c/${c.id}`), ...ev.flatMap((e) => [`#/rel/${e}`, `#/paper/${e}`, `#/paper-en/${e}`]), ...bl.map((q) => `#/bloc/${q}`)] },
  mobile: { vp: { width: 390, height: 844 }, list: [...fixed, ...cs.filter((c, i) => i % 6 === 0 || c.post).map((c) => `#/c/${c.id}`), ...ev.flatMap((e) => [`#/rel/${e}`, `#/paper/${e}`])] },
};
const bad = [];
const b = await chromium.launch();
async function crawl(tag, { vp, list }) {
  const p = await b.newPage({ viewport: vp }); let cur = "";
  p.on("pageerror", (e) => bad.push(`${tag} ${cur}: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error") bad.push(`${tag} ${cur}: ${m.text()}`); });
  p.on("response", (r) => { if (r.status() >= 400) bad.push(`${tag} ${cur}: ${r.status()} ${r.url()}`); });
  await p.goto(URL0, { waitUntil: "load" });
  await p.waitForFunction(() => document.querySelector("#mx circle.d"), null, { timeout: 20000 });
  for (const h of list) {
    cur = h;
    await p.evaluate((x) => { location.hash = x; }, h);
    const [, kind, id] = h.split("/");
    // الصفحة المطلوبة نفسها ظهرت، لا الصفحة السابقة
    const ok = await p.waitForFunction(([kind, id, h]) => {
      const rel = document.querySelector("#rel:not([hidden])"), v = kind === "rel" ? rel : document.querySelector(".view:not([hidden])");
      if (!v || (kind !== "rel" && location.hash !== h)) return false; // المختبر يبدّل العنوان إلى #rel-…
      const t = v.innerText;
      if (t.length < 150 || /^\s*جارٍ/.test(t)) return false;
      if (kind === "c") return !!v.querySelector(`a[href="#/orbit/${id}"]`);
      if (kind === "rel") return !!v.querySelector(".rl-sec") && location.hash.replace(/^#\/?rel[-/]/, "").split("-").sort().join("-") === id.split("-").sort().join("-");
      if (kind === "bloc") return v.id === "v-bloc" && !!v.querySelector("h1");
      return true;
    }, [kind, id, h], { timeout: 10000 }).then(() => true, () => false);
    if (!ok) { bad.push(`${tag} ${h}: لم تكتمل الصفحة`); continue; }
    if (["#/", "#/method"].includes(h) && !(await p.evaluate((t) => document.querySelector(".view:not([hidden])").textContent.includes(t), RR._meta.backtest.head))) bad.push(`${tag} ${h}: نتيجة الاختبار على الماضي غائبة`);
    const r = await p.evaluate(([kind, id]) => {
      const v = document.querySelector("#rel:not([hidden])") || document.querySelector(".view:not([hidden])"), t = v.innerText;
      return { junk: t.match(/.{0,25}(undefined|NaN|\[object|Infinity).{0,25}/g), fail: /تعذّر تحميل/.test(t), over: document.documentElement.scrollWidth - innerWidth,
        old: /لم يمتلئ فراغه|not refilled by/.test(t), none: /لا إرث سياسي مشترك في|No shared political heritage/.test(t), cut: /-100[٪%]/.test(t), neg: /فائض -|تستورد -/.test(t),
        ev: !!v.querySelector(".rl-ev"), evn: v.querySelectorAll("#dz-events .rl-ev > li").length, noev: /لم نسجّل أحداثاً لهذه الدولة/.test(t), logi: /شراكة لوجستية/.test(t), first: /القتال أولاً/.test(t), warn: t.includes("تنبيه زمني"),
        li: v.querySelectorAll('.lst a[href^="map.html#c"], .fs-list a[href^="map.html#c"]').length, gr: v.querySelectorAll(".cg .chip.grade").length,
        weak: v.querySelectorAll(".cg .grade-4, .cg .grade-5, .cg .grade-6").length, why: v.querySelectorAll(".cg-w").length };
    }, [kind, id]);
    if (r.junk) bad.push(`${tag} ${h}: ${r.junk[0]}`);
    if (r.old) bad.push(`${tag} ${h}: عبارة «لم يمتلئ فراغه» عادت، وهي تُقرأ كأن الدولة غير قائمة`);
    if (/^(rel|paper|paper-en)$/.test(kind) && r.none && heirs(id)) bad.push(`${tag} ${h}: «لا إرث مشترك» وفي البيانات كيان جمع موضع عمرانهما`);
    if (kind === "c" && !r.ev && !r.noev) bad.push(`${tag} ${h}: لا أحداث ولا تنبيه إلى غيابها`);
    if (r.first && r.logi) bad.push(`${tag} ${h}: زاوية شراكة لوجستية بين متقاتلين`);
    if (r.cut) bad.push(`${tag} ${h}: «-100٪» وهي غياب رقم لا انقطاع تجارة`);
    if (r.neg) bad.push(`${tag} ${h}: قائمة الطاقة فيها دولة من الجهة الأخرى`);
    if (r.fail) bad.push(`${tag} ${h}: تعذّر تحميل بياناتها`);
    if (r.over > 1) bad.push(`${tag} ${h}: تمرير أفقي ${r.over} بكسل`);
    if ((kind === "c" || kind === "rel") && (r.li !== r.gr || r.weak !== r.why)) bad.push(`${tag} ${h}: ${r.li} شاهداً و${r.gr} درجة، و${r.weak} ضعيفاً و${r.why} سبباً`);
    if (kind === "c" && r.li !== claimsOf[id]) bad.push(`${tag} ${h}: ${r.li} شاهداً في الصفحة و${claimsOf[id]} في بياناتها`);
    if (kind === "c" && r.evn !== eventsOf[id]) bad.push(`${tag} ${h}: ${r.evn} حدثاً في الصفحة و${eventsOf[id]} في بياناتها`);
    if (kind === "rel" && !r.ev) bad.push(`${tag} ${h}: أحداث الزوج لا تظهر`);
    if (kind === "c" && post.includes(id) && !(r.ev && r.warn)) bad.push(`${tag} ${h}: التنبيه الزمني أو الأحداث لا تظهر`);
  }
  // البحث: الاسم المكتوب كاملاً يفتح دولته لا دولة تحويه («الهند» لا «إقليم المحيط الهندي البريطاني»)
  const miss = await p.evaluate((names) => { const q = document.querySelector("#q"), out = []; for (const n of names) { q.value = n; q.dispatchEvent(new Event("input", { bubbles: true })); const b = document.querySelector("#qres button"); if (b?.firstChild?.textContent !== n) out.push(`${n} ← ${b?.firstChild?.textContent ?? "لا نتيجة"}`); } q.value = ""; q.dispatchEvent(new Event("input", { bubbles: true })); return out; }, cs.map((c) => c.ar));
  if (miss.length) bad.push(`${tag} البحث: ${miss.length} اسماً لا يفتح دولته: ${miss.slice(0, 5).join("، ")}`);
  await p.close();
  return list.length;
}
const n = await Promise.all(Object.entries(plan).map(([t, x]) => crawl(t, x)));
await b.close(); srv.close();
// قواعد المضمون: اسم واحد لرئيس الحكومة إلا الهيئات، ولا ختم على منصب لم يُقارَن، وكل اسم فيه عربية
for (const c of cs) {
  const d = await J(`d/${c.id}.json`), g = d.gov ?? {}, s = d.gov_seal;
  if ((g.head_of_government ?? []).length > 1) bad.push(`${c.id}: ${g.head_of_government.length} رؤساء حكومة`);
  for (const k of ["head_of_state", "head_of_government"]) for (const x of g[k] ?? []) if (!/[\u0600-\u06ff]/.test(x)) bad.push(`${c.id}: اسم بلا عربية «${x}»`);
  if (s && !Array.isArray(s.seen)) bad.push(`${c.id}: ختم بلا مناصب مقارَنة`);
}
if (bad.length) { console.error(`غرفة القراءة: ${bad.length} خللاً\n- ${bad.slice(0, 40).join("\n- ")}`); process.exit(1); }
console.log(`غرفة القراءة سليمة: ${n[0]} صفحة على الحاسوب و${n[1]} على الجوال، بلا أخطاء ولا تمرير أفقي`);
