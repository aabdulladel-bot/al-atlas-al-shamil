// الاستكشاف: البحث الموحّد، وشريط القارات، و«العالم في هذه الحقبة»، والتحدي، وجواز المستكشف.
// مستلهم من نموذج «رحّال AI» في البحث والقارات والتبويبات والجواز، ومبني على بيانات الأطلس وحدها:
// لا نص تاريخي مكتوب هنا، فكل نتيجة وسؤال وشرح يُولَّد من الملفات المحمّلة (الأسماء والمواقع والشواهد والسنن).
// يعتمد على ما في app.js: map وloadBorders وloadEra وlabelData وplacesCache وclaimPoints وsunanData وopenEntityCard وغيرها.

// ---------- أدوات النص العربي ----------
// مطابقة لا تتأثر بالتشكيل والتطويل وصور الألف والياء والتاء المربوطة
function norm(s) {
  return String(s ?? "").toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/\s+/g, " ").trim();
}
// جذع تقريبي للكلمة العربية بعد norm: تُنزع «ال» وما يسبقها من حروف الجر والعطف، ولاحقة واحدة من لواحق الجمع والنسبة،
// فتلتقي «الأمويون» و«الدولة الأموية» على «امو»، و«العباسيون» و«الخلافة العباسية» على «عباس». لا يُنقص الجذع عن ثلاثة أحرف.
const STEM_PRE = ["وال", "بال", "فال", "كال", "لل", "ال"];
const STEM_SUF = ["يون", "يين", "يات", "ون", "ين", "ات", "يه", "ه", "ي"];
function stem(w) {
  for (const p of STEM_PRE) if (w.startsWith(p) && w.length - p.length >= 3) { w = w.slice(p.length); break; }
  // اللواحق القصيرة (ي وه) لا تُنزع إلا إن بقي جذر من أربعة أحرف، فلا يتطابق «المال» مع «مالي» (الدولة)
  for (const x of STEM_SUF) if (w.endsWith(x) && w.length - x.length >= (x.length === 1 ? 4 : 3)) { w = w.slice(0, -x.length); break; }
  return w;
}
const stems = (t) => t.split(" ").filter(Boolean).map(stem);
const SOFT_WORDS = new Set(["بلاد", "اقليم", "منطقه", "ارض"]);
const ICONS = { relation: "⇄", knot: "⨂", collapse: "⤓", scenario: "◫", entity: "◼", people: "◩", place: "●", claim: "❝", sunna: "✦", era: "⧗", year: "⌖", journey: "➜", cmd: "›", region: "◎", absent: "◌" };
const TYPE_AR = { relation: "مختبر العلاقات", knot: "العُقد: مضائق وممرات", collapse: "رادار الفراغ: الانهيارات", scenario: "عدسة الاستشراف", meaning: "بالمعنى", cmd: "أوامر", region: "الأقاليم التاريخية", absent: "غائبة عن الخرائط", entity: "الدول والكيانات", people: "الشعوب والقبائل", place: "مواقع الحقب", claim: "الشواهد", sunna: "السنن", era: "الحقب", year: "الزمن", journey: "الرحلات" };

// ---------- جواز المستكشف: تقدّم القارئ في متصفحه وحده ----------
const PASS_KEY = "atlas-passport-v1";
const passport = (() => {
  let d = {};
  try { d = JSON.parse(localStorage.getItem(PASS_KEY) || "{}"); } catch {}
  const sets = {};
  for (const k of ["era", "entity", "place", "claim", "sunna", "journey"]) sets[k] = new Set(d[k] ?? []);
  return { sets, quiz: d.quiz ?? { right: 0, total: 0 } };
})();
function passportSave() {
  const out = { quiz: passport.quiz };
  for (const [k, v] of Object.entries(passport.sets)) out[k] = [...v];
  try { localStorage.setItem(PASS_KEY, JSON.stringify(out)); } catch {}
}
function passportNote(kind, id) {
  const set = passport.sets[kind];
  if (!set || id == null || set.has(String(id))) return;
  set.add(String(id));
  passportSave();
}

// ---------- الانتقال إلى نتيجة: الزمن ثم الكاميرا ثم البطاقة ----------
const nearestKey = (keys) => {
  if (keys.some((k) => String(k) === String(time.key))) return time.key;
  const y = yearOf(time.key);
  return keys.reduce((b, k) => (Math.abs(yearOf(k) - y) < Math.abs(yearOf(b) - y) ? k : b), keys[0]);
};
async function goEntity(it) {
  const key = timeKey(nearestKey(it.keys));
  const data = await loadBorders(key);
  const zoom = Math.max(3, Math.min(6, (it.min ?? 3) + 1));
  map.flyTo({ center: [it.x, it.y], zoom, pitch: 25, bearing: 0, duration: camMs(CAM_FAST), essential: true });
  arriveAfterMove([it.x, it.y]);
  let f = data?.features.find((x) => x.properties.NAME === it.en);
  let kind = "state";
  if (!f) { f = peoplesData?.features.find((x) => x.properties.NAME === it.en); kind = "people"; }
  if (!f) return;
  cardAlso = [];
  showHit({ c: CLICKABLE.find((c) => c.layer === (kind === "people" ? "peoples-fill" : "borders-fill")), f });
}
async function goPlace(it) {
  const era = ERAS.find((e) => e.id === it.era);
  if (era) await loadBorders(era.border);
  map.flyTo({ center: it.coords, zoom: 6, pitch: 20, bearing: 0, duration: camMs(CAM_FAST), essential: true });
  arriveAfterMove(it.coords);
  const f = placesData?.features.find((x) => x.properties.name_ar === it.ar && x.geometry.coordinates[0] === it.coords[0]);
  if (f) { cardAlso = []; showHit({ c: CLICKABLE.find((c) => c.layer === "places"), f }); }
}
// المكان قد يحمل شواهد كثيرة: يُمرَّر إلى الشاهد المطلوب نفسه ويُميَّز، لا إلى أول شاهد في البطاقة
function focusClaim(cid) {
  requestAnimationFrame(() => {
    const el = document.querySelector(`.ev-card[data-claim="${CSS.escape(cid)}"]`);
    if (!el) return;
    el.classList.add("ev-hit");
    el.scrollIntoView({ block: "center" });
  });
}
async function goClaimPlace(it) {
  const era = ERAS.find((e) => e.id === it.era);
  if (era) await loadBorders(era.border);
  clearSunna();
  showClaimPoints(false);
  map.flyTo({ center: it.coords, zoom: 5.5, pitch: 20, bearing: 0, duration: camMs(CAM_FAST), essential: true });
  arriveAfterMove(it.coords);
  const f = claimPoints?.features.find((x) => x.properties.slug === it.slug);
  if (f) { cardAlso = []; showHit({ c: CLICKABLE.find((c) => c.layer === "claim-points"), f }); }
  if (f && it.cid) focusClaim(it.cid);
}
// شاهد بلا مكان: يُعرض نصاً في بطاقته، وتنتقل الخريطة إلى حقبته
async function goClaimText(it) {
  const era = ERAS.find((e) => e.id === it.era);
  if (era) await loadBorders(era.border);
  openClaimTextCard(it.claim, it.era);
}
// إقليم تاريخي (الأندلس، بلاد الشام...): تطير الخريطة إليه، وتُفتح بطاقة الكيان الذي يحكمه في الخريطة المعروضة.
// الكيان يُختار بالهندسة (المضلع الذي يحوي إحداثيات الإقليم في بيانات الخريطة)، لا بالبكسل تحت الشاشة:
// البكسل يُقرأ قبل أن تصل الكاميرا، فكان يفتح بطاقة كيان آخر (الفاطميين بدل الموحدين للأندلس).
function ringHas(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function featureHas(f, [x, y]) {
  const g = f.geometry;
  const polys = g?.type === "Polygon" ? [g.coordinates] : g?.type === "MultiPolygon" ? g.coordinates : [];
  return polys.some((poly) => ringHas(poly[0], x, y) && !poly.slice(1).some((h) => ringHas(h, x, y)));
}
function goRegion(it) {
  closeCard();
  map.flyTo({ center: it.coords, zoom: it.zoom ?? 4.6, pitch: 20, bearing: 0, duration: camMs(CAM_FAST), essential: true });
  arriveAfterMove(it.coords);
  const hit = bordersShown?.features?.find((f) => f.properties.NAME && featureHas(f, it.coords));
  if (hit) map.once("moveend", () => openEntityCard(hit, "state"));
}
function goSunna(it) {
  const s = sunanData?.sunan.find((x) => x.id === it.id);
  if (!s) return;
  closeCard();
  if (typeof openDrawer === "function") openDrawer("sunan"); else setPanelCollapsed(false);
  const sec = sunanListEl.closest("details");
  sec.open = true;
  selectSunna(s);
  sec.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
}
async function goItem(it) {
  if (it.type === "cmd") return it.run();
  if (it.type === "entity" || it.type === "people") return goEntity(it);
  if (it.type === "place") return goPlace(it);
  if (it.type === "claim") return it.coords ? goClaimPlace(it) : goClaimText(it);
  if (it.type === "region") return goRegion(it);
  if (it.type === "absent") return openAbsentCard(it.rec);
  if (it.type === "sunna") return goSunna(it);
  if (it.type === "era") return loadEra(ERAS.find((e) => e.id === it.id));
  if (it.type === "year") return loadBorders(it.key);
  if (it.type === "journey") return startJourney(it.id);
  if (it.type === "relation") return openRelations(it.a, it.b);
  if (it.type === "knot") { if (!camLock?.on) map.flyTo({ center: it.coords, zoom: 5, duration: camMs(CAM_FAST), essential: true }); return openKnot(it.id); }
  if (it.type === "collapse") return openCollapseCard(it.id);
  if (it.type === "scenario") return openScenarioCard(it.id);
}

// ---------- فهرس البحث: يُبنى عند أول تركيز على الخانة ----------
let searchIndex = null;
function buildIndex() {
  searchIndex ??= (async () => {
    const items = [];
    // الكيانات بأسمائها العربية والإنجليزية في كل سنوات ظهورها
    const ents = new Map();
    // التحميل معاً، والجمع بترتيب الزمن لا بترتيب الوصول: وإلا تغيّر ترتيب السنوات والاسم المختار من زيارة إلى أخرى
    const stops = [...TIME_STOPS].sort((a, b) => yearOf(a) - yearOf(b));
    const labelSets = await Promise.all(stops.map((k) => labelData(k)));
    for (const [i, k] of stops.entries()) {
      for (const l of labelSets[i]?.labels ?? []) {
        if (!l.en?.trim()) continue;
        const e = ents.get(l.en) ?? { type: "entity", en: l.en, shown: l.en_shown ?? l.en, ar: null, keys: [], x: l.x, y: l.y, min: l.min, a: 0 };
        e.ar ??= l.ar ?? null;
        e.keys.push(k);
        if ((l.a ?? 0) >= e.a) { e.a = l.a ?? 0; e.x = l.x; e.y = l.y; e.min = l.min; }
        ents.set(l.en, e);
      }
    }
    const peoples = new Set();
    await Promise.all(BORDER_YEARS.map(async (k) => {
      try { for (const f of (await getJson(`data/borders/peoples_${k}.geojson`)).features) peoples.add(f.properties.NAME); } catch {}
    }));
    // الأسماء البديلة من ويكي بيانات (CC0): «الأمويون» و«الخلافة العباسية» وغيرها، تُبحث ولا تُعرض
    await entityInfoReady;
    for (const e of ents.values()) {
      if (peoples.has(e.en)) e.type = "people";
      e.title = e.ar ?? e.shown;
      e.sub = `${e.ar && e.shown !== e.ar ? `${e.shown} · ` : ""}${e.keys.map(yearText).join("، ")}`;
      const al = entityInfo?.entities?.[e.en]?.al ?? [];
      e.text = [e.title, e.shown, ...al];
      e.weight = Math.log10(1 + (e.a || 1e5));
      items.push(e);
    }
    // مواقع الحقب
    for (const era of ERAS) {
      if (!era.file) continue;
      if (!placesCache.has(era.file)) placesCache.set(era.file, getJson(era.file));
      let d;
      try { d = await placesCache.get(era.file); } catch { continue; }
      for (const f of d.features) {
        const p = f.properties;
        items.push({ type: "place", ar: p.name_ar, title: p.name_ar, sub: `الحقبة ${era.id}: ${era.label}`, text: [p.name_ar, p.name_en], era: era.id, coords: f.geometry.coordinates, weight: 4 });
      }
    }
    // الشواهد كلها: ما له مكان يُفتح على بطاقة مكانه، وما لا مكان له يُفتح نصاً في بطاقته.
    // كان الفهرس يقرأ الشواهد ذات المكان وحدها (31 من 168)، فلا يجد «ابن خلدون» ولا «الحرير».
    const placed = new Set();
    if (await ensureClaimPoints()) {
      for (const f of claimPoints.features) {
        const p = f.properties;
        for (const c of JSON.parse(p.claims)) {
          placed.add(c.id);
          items.push({ type: "claim", cid: c.id, title: c.statement, sub: `${p.name_ar} · الحقبة ${c.era} · ${c.attributed_to}`, text: [c.statement, p.name_ar, p.name_en, c.attributed_to], era: c.era, coords: f.geometry.coordinates, slug: p.slug, weight: 3 });
        }
      }
    }
    await Promise.all(ERAS.map(async (era) => {
      try {
        for (const c of (await getJson(`data/claims_era${era.id}.json`)).claims) {
          if (placed.has(c.id)) continue;
          items.push({ type: "claim", cid: c.id, title: c.statement, sub: `الحقبة ${era.id} · ${c.attributed_to}`, text: [c.statement, c.attributed_to], era: era.id, claim: c, weight: 2.5 });
        }
      } catch {}
    }));
    // السنن بنص ابن خلدون أيضاً، فيجدها من يكتب «ابن خلدون» أو كلمة من المقدمة
    for (const s of sunanData?.sunan ?? []) items.push({ type: "sunna", id: s.id, title: s.name, sub: s.hypothesis, text: [s.name, s.hypothesis, "ابن خلدون المقدمة", ...(s.khaldun ?? []).map((k) => k.quote)], weight: 6 });
    // من ويكي بيانات (CC0): الأقاليم التاريخية (ليست كيانات في الخرائط، فتطير إليها الخريطة)،
    // والكيانات الغائبة عن خرائط الأطلس (يجدها البحث فيشرح سبب غيابها بدل «لا نتيجة»)
    try {
      const x = await getJson("data/names/search_extras.json");
      for (const r of x.regions) {
        items.push({ type: "region", title: r.ar, sub: `إقليم تاريخي${r.d_ar ? ` · ${r.d_ar}` : ""}`, text: [r.ar, r.en, ...(r.al ?? [])], coords: r.coords, zoom: r.zoom, weight: 7 });
      }
      for (const a of x.absent) {
        const span = a.from != null || a.to != null ? `${a.from != null ? yearLabel(a.from) : "؟"} – ${a.to != null ? yearLabel(a.to) : "؟"}` : "";
        items.push({ type: "absent", title: a.ar, sub: `غائبة عن خرائط الأطلس${span ? ` · ${span}` : ""}`, text: [a.ar, a.en, ...(a.al ?? [])], rec: a, weight: 6.5 });
      }
    } catch {}
    for (const e of ERAS) items.push({ type: "era", id: e.id, title: `الحقبة ${e.id}: ${e.label}`, sub: e.desc, text: [e.label, `الحقبة ${e.id}`], weight: 6 });
    try {
      for (const j of await getJson("data/journeys/index.json")) items.push({ type: "journey", id: j.id, title: j.title, sub: "رحلة سردية بشواهد موثّقة", text: [j.title], weight: 6 });
    } catch {}
    // أدوات المسار الاستراتيجي: العُقد، وانهيارات رادار الفراغ، وسيناريوهات عدسة الاستشراف
    try {
      const K = await getJson("data/knots.json");
      for (const k of K.knots) items.push({ type: "knot", id: k.id, title: k.ar, sub: `${K._meta.kinds_ar[k.kind]} · سجل العُقد · تبدّل حائزه ${k.changes} مرات`, text: [k.ar, K._meta.kinds_ar[k.kind], "عقدة", "العقد", "سجل العقد"], coords: [k.lon, k.lat], weight: 6.5 });
    } catch {}
    try {
      const V = await getJson("data/vacuum.json");
      for (const e of V.events) items.push({ type: "collapse", id: e.id, title: `انهيار ${e.ar || e.name}`, sub: `${yearText(e.from)} ← ${yearText(e.to)} · رادار الفراغ`, text: [e.ar || e.name, e.name, "انهيار", "سقوط", "تفكك", "فراغ", "رادار الفراغ"], weight: 4 });
    } catch {}
    try {
      const fi = typeof foresightIndex === "function" ? await foresightIndex() : null;
      if (fi) {
        items.push({ type: "scenario", id: "all", title: "مصفوفة السيناريوهات الأربعة", sub: `عدسة الاستشراف · ${fi.counts.placed} دولة على المصفوفة`, text: ["عدسة الاستشراف", "الاستشراف", "السيناريوهات", "سيناريو", "مستقبل"], weight: 7 });
        for (const sc of fi.scenarios) items.push({ type: "scenario", id: sc.id, title: `سيناريو «${sc.name}»`, sub: `عدسة الاستشراف · ${fi.counts[sc.id] ?? 0} دولة`, text: [sc.name, "سيناريو", "الاستشراف"], weight: 6.5 });
      }
    } catch {}
    for (const it of items) {
      it.n = it.text.filter(Boolean).map(norm);
      it.s = it.n.map(stems);
    }
    return items;
  })();
  return searchIndex;
}
// سنة مكتوبة («1600» أو «500 ق.م») تنقل إلى أقرب محطة زمنية
function yearHit(q) {
  const m = /^(\d{1,4})\s*(ق\s*\.?\s*م|ق|bc|b\.c\.?)?\s*$/i.exec(q.trim());
  if (!m) return null;
  const y = Number(m[1]) * (m[2] ? -1 : 1);
  const key = TIME_STOPS.reduce((b, k) => (Math.abs(yearOf(k) - y) < Math.abs(yearOf(b) - y) ? k : b), TIME_STOPS[0]);
  return { type: "year", key, title: `انتقل إلى ${yearText(key)}`, sub: `أقرب خريطة حدود إلى سنة ${yearLabel(y)}، الحقبة ${eraOf(key).id}: ${eraOf(key).label}` };
}
// المطابقة بالجذع: كلمة العنوان المطابقة لجذع الكلمة تماماً أولاً، ثم ما يبدأ به، ثم ما يحويه العنوان،
// ثم النصوص الأخرى (الأسماء البديلة والشرح). وكل كلمة من البحث لا بد أن تطابق شيئاً.
function score(it, toks) {
  let s = 0;
  const [p, ...rest] = it.n;
  const [ps, ...rs] = it.s ?? it.n.map(stems);
  const qs = toks.map(stem);
  if (toks.length && toks.join(" ") === p) s += 2;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const st = qs[i];
    // الرقم يطابق رقماً كاملاً لا بدايته: «500» لا تطابق «5000»
    if (/^\d+$/.test(t)) {
      if (p.split(" ").includes(t)) s += 3.5;
      else if (rest.some((r) => r.split(" ").includes(t))) s += 1.4;
      else return 0;
      continue;
    }
    if (ps.some((w) => w === st)) s += 3.5;
    // البادئة على الجذر لا تُقبل إن كان الجذر ثلاثة أحرف فأقل، فلا يطابق «المال» مع «مالي» أو «مالين»
    else if (p.startsWith(t) || ps.some((w) => w.startsWith(st) && st.length >= 4)) s += 3;
    else if (p.includes(t)) s += 0.4; // داخل كلمة لا في أولها: «شام» داخل «تشامبا» تطابق ضعيف
    else if (rs.some((ws) => ws.some((w) => w === st))) s += 1.4;
    else if (rs.some((ws) => ws.some((w) => w.startsWith(st))) || rest.some((r) => r.includes(t))) s += 0.6;
    else return 0;
  }
  // ما في المنطقة المختارة يتقدّم
  const at = it.coords ?? (it.x != null ? [it.x, it.y] : null);
  const boost = activeRegion && at && inBox(activeRegion.bbox, at[0], at[1]) ? 1.5 : 0;
  return s + it.weight / 10 + boost;
}
// للاستعلام المتعدد: مجموع ما يطابق من الكلمات فقط، ولا يُقبل إن لم يطابق شيء، وبوزن أدنى
function looseScore(it, toks) {
  let s = 0;
  for (const t of toks) {
    const one = score(it, [t]);
    if (one > 0) s += one;
  }
  return s > 0 ? s * 0.6 : 0;
}
// ---------- الأوامر: تُكتب في خانة البحث نفسها، وتظهر وحدها بعد «>» ----------
// تُبنى عند كل بحث لأن عنوان بعضها يتبع الحالة الراهنة (إظهار أو إخفاء). وكل أمر يمرّ بالأداة التي يستعملها القارئ بيده.
function buildCommands() {
  const cmds = [];
  const add = (title, sub, al, run) => cmds.push({ type: "cmd", title, sub, al, run, weight: 0 });
  for (const cb of document.querySelectorAll("#layer-panel .layer-cards input[data-group]")) {
    if (cb.disabled) continue;
    const name = cb.closest("label").querySelector(".lc-name").textContent.trim();
    add(`${cb.checked ? "إخفاء" : "إظهار"} طبقة «${name}»`, "الطبقات", [name, "طبقة", cb.checked ? "اخفاء اخفي" : "اظهار اظهر شغل"], () => cb.click());
    add(`عن طبقة «${name}»`, "مصدرها وترخيصها وتغطيتها", [name, "طبقة", "مصدر ترخيص معلومات"], () => openLayerInfo(cb.dataset.group));
  }
  const click = (sel) => () => document.querySelector(sel)?.click();
  add("الكرة الأرضية", "الإسقاط", ["كرة", "globe", "ثلاثي"], click('input[name="projection"][value="globe"]'));
  add("الخريطة المسطحة", "الإسقاط", ["مسطحة", "مسطح", "flat", "mercator"], click('input[name="projection"][value="mercator"]'));
  add("صور فضائية", "الأساس", ["قمر", "فضاء", "satellite"], click('input[name="basemap"][value="satellite"]'));
  add("خريطة مرسومة", "الأساس", ["ورقية", "اطلس", "drawn"], click('input[name="basemap"][value="drawn"]'));
  for (const [q, ar] of [["eco", "اقتصادي"], ["balanced", "متوازن"], ["sharp", "حاد"]]) add(`جودة العرض: ${ar}`, "الأداء", ["جودة", "عرض", "دقة", q], () => applyQuality(q));
  add(playTimer ? "إيقاف الزمن" : "تشغيل الزمن", "الزمن", ["زمن", "تشغيل", "ايقاف", "play"], () => tbPlay.click());
  add("الخريطة التالية", "الزمن", ["التالية", "بعد", "next"], () => { stopPlay(); stepTime(1); });
  add("الخريطة السابقة", "الزمن", ["السابقة", "قبل", "prev"], () => { stopPlay(); stepTime(-1); });
  for (const x of PLAY_SPEEDS) add(`سرعة التشغيل ×${x}`, "الزمن", ["سرعة", "تشغيل", `x${x}`], () => setPlaySpeed(x));
  for (const L of (lensData?.lenses ?? [])) add(`عدسة ${L.ar}`, "تبدأ من تخصّصك", [L.ar, L.id, "عدسة", "عدسات", "تخصص"], () => applyLens(L.id));
  for (const C of (precedentsData?.chokepoints ?? [])) add(`سوابق: ${C.name_ar}`, "الدراسات", ["سوابق", "سابقة", "مضيق", C.id, C.name_ar], () => openPrecedentCard(C.id));
  add("الوضع المبسّط", "العرض", ["مبسط", "بسيط", "simple"], click('.mode button[data-mode="simple"]'));
  add("وضع الباحث", "العرض", ["باحث", "بحث", "research"], click('.mode button[data-mode="research"]'));
  add(idleSpin.on ? "إيقاف دوران الكرة عند الخمول" : "تشغيل دوران الكرة عند الخمول", "الحركة", ["دوران", "خمول", "حركة"], () => spinToggle?.click());
  add("انسخ رابط هذا المنظر", "المشاركة", ["رابط", "شارك", "مشاركة", "نسخ", "share"], click("#share-btn"));
  add("اختصارات لوحة المفاتيح", "المساعدة", ["مفاتيح", "اختصارات", "keys"], openShortcuts);
  add("جواز المستكشف", "المساعدة", ["جواز", "تقدم", "passport"], click("#passport-btn"));
  add("إغلاق البطاقة", "العرض", ["بطاقة", "اغلاق", "close"], () => closeCard());
  for (const it of cmds) it.n = [norm(it.title), ...(it.al ?? []).map(norm)];
  return cmds;
}
const PER_TYPE = 5;
// ---------- البحث بالمعنى: قاموس المفاهيم (data/concepts.json)، وتصنيفات العدسات للشواهد ----------
let conceptsData = null;
async function ensureConcepts() { conceptsData ??= await getJson("data/concepts.json").catch(() => null); return conceptsData; }
function lensTypeOf(cid, lensFile) {
  const L = typeof LENSES !== "undefined" ? LENSES.find((x) => x.file === lensFile) : null;
  return L?.data?.entries?.find((x) => x.claim === cid)?.type ?? null;
}
async function meaningHits(q, items, exact, whole = false) {
  const C = await ensureConcepts();
  if (!C) return [];
  const qn = norm(q);
  const toks = qn.split(" ").filter(Boolean);
  const hit = C.concepts.filter((c) => c.words.some((w) => { const k = norm(w); return k.length >= 3 && (whole ? k === qn || k === qn.replace(/^ال/, "") : qn.includes(k) || toks.includes(k)); }));
  if (!hit.length) return [];
  const exactSet = new Set(exact.map(([, it]) => it));
  const best = new Map();
  for (const c of hit) {
    const words = c.words.map((w) => norm(w).split(" ").filter(Boolean));
    // ربط العدسة اختياري: مفهوم بلا عدسة («الوباء») يطابق بألفاظه وحدها
    const [lensFile, wantType] = Object.entries(c.lens ?? {})[0] ?? [];
    for (const it of items) {
      if (exactSet.has(it) || (it.type !== "claim" && it.type !== "place")) continue;
      let s0 = 0;
      for (const w of words) { const s = score(it, w); if (s > s0) s0 = s; }
      const lensOK = lensFile != null && it.cid != null && lensTypeOf(it.cid, lensFile) === wantType;
      if (!s0 && !lensOK) continue;
      // ما يحوي لفظ البحث نفسه في نصه («الحرير» في شاهد بروكوبيوس) يتقدّم على ما يطابق المفهوم وحده
      const own = whole ? it.n[0].includes(qn) : toks.some((t) => t.length >= 3 && it.n[0].includes(t));
      const s = s0 * 0.6 + (lensOK ? 2.2 : 0) + (own ? 2.5 : 0);
      const prev = best.get(it);
      if (!prev || s > prev.s) best.set(it, { s, c });
    }
  }
  return [...best.entries()].sort((a, b) => b[1].s - a[1].s).slice(0, 14)
    .map(([it, { s, c }]) => [s, { ...it, meaning: c.ar, sub: `بالمعنى: ${c.ar}${it.sub ? ` · ${it.sub}` : ""}` }]);
}
async function search(q) {
  // «>» في أول الخانة: الأوامر وحدها، وبلا شيء بعدها تُعرض كلها
  if (q.trim().startsWith(">")) {
    const toks = norm(q.trim().slice(1)).split(" ").filter(Boolean);
    const cmds = buildCommands();
    const hit = toks.length ? cmds.map((c) => [score(c, toks), c]).filter(([x]) => x > 0).sort((a, b) => b[0] - a[0]).map(([, c]) => c) : cmds;
    return hit.length ? [["cmd", hit.slice(0, 14)]] : [];
  }
  // كلمات عامة في أسماء الأقاليم («بلاد الشام»، «إقليم خراسان») لا تُشترط مطابقتها إن بقي في البحث غيرها
  const all = norm(q).split(" ").filter((t) => t.length >= 1);
  const core = all.filter((t) => !SOFT_WORDS.has(t));
  const toks = core.length ? core : all;
  if (!toks.length || norm(q).length < 2) return [];
  const items = await buildIndex();
  // إن وُجد تطابق قوي (في الأول أو في الكلمة كلها) تُحذف المطابقات الداخلية الضعيفة، فلا تزاحمه
  let raw = items.map((it) => [score(it, toks), it]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]);
  // استعلام متعدد الكلمات لا تطابق كل كلماته (مثل «طريق الحرير») يُقبل إن طابق بعض كلماته، بوزن أدنى
  if (!raw.length && toks.length > 1) {
    raw = items.map((it) => [looseScore(it, toks), it]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]);
  }
  const floor = raw.length && raw[0][0] >= 3 ? 1 : 0;
  const scored = raw.filter(([s]) => s >= floor);
  const byType = new Map();
  for (const [, it] of scored) {
    const list = byType.get(it.type) ?? [];
    if (list.length < PER_TYPE) list.push(it);
    byType.set(it.type, list);
  }
  const order = ["relation", "year", "cmd", "region", "entity", "people", "absent", "knot", "scenario", "collapse", "place", "sunna", "claim", "era", "journey"];
  // دولتان في البحث («مصر وتركيا»، «السعودية إندونيسيا») تُعرضان علاقةً تفتح مختبر العلاقات
  try {
    const RI = typeof relationsIndex === "function" ? await relationsIndex() : null;
    if (RI) {
      const nq = ` ${norm(q).replace(/ و/g, " ")} `;
      const hits = Object.entries(RI.countries).map(([n, c]) => [n, c, nq.indexOf(` ${norm(c.ar)} `)]).filter(([, , i]) => i >= 0).sort((x, y) => x[2] - y[2]);
      if (hits.length >= 2 && hits[0][0] !== hits[1][0]) byType.set("relation", [{ type: "relation", a: hits[0][0], b: hits[1][0], title: `${hits[0][1].ar} و${hits[1][1].ar}`, sub: "التجارة والتصويت والمواثيق والذاكرة والمآلات في صفحة واحدة" }]);
    }
  } catch {}
  const yh = yearHit(q);
  if (yh) byType.set("year", [yh]);
  // الأوامر المطابقة تظهر في البحث العادي أيضاً، قليلةً: ثلاثة أوامر على الأكثر
  const cmdHits = buildCommands().map((c) => [score(c, toks), c]).filter(([x]) => x >= 2).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, c]) => c);
  if (cmdHits.length) byType.set("cmd", cmdHits);
  // ما يطابق المعنى يُضاف بعد ما يطابق الكلمة، بحدّ أعلى، فلا يحل محله.
  // إن كانت الكلمة نفسها اسم مفهوم («المال») يتقدّم المعنى كله، لأن التشابه اللفظي («مالي»، «المالديف») لا يعني المفهوم.
  const C = await ensureConcepts();
  // المعنى يتقدّم إن كان البحث كله ألفاظ مفاهيم («المال»، «الترف»)، لا إن كان فيه لفظ محدد («طريق الحرير»: الحرير ليس مفهوماً)
  const isConcept = (t) => C.concepts.some((c) => c.words.some((w) => norm(w) === t || stem(norm(w)) === stem(t)));
  // والمفهوم قد يكون لفظين («الموت الأسود»): عبارة القاموس كاملة مفهوم، فلا يسبقها «الجبل الأسود»
  const phrase = (c) => c.words.some((w) => { const k = norm(w); return k.includes(" ") && (k === norm(q) || k === norm(q).replace(/^ال/, "")); });
  const isPhrase = !!C && C.concepts.some(phrase);
  const meaning = await meaningHits(q, items, isPhrase ? [] : scored, isPhrase);
  const isConceptWord = C && (isPhrase || toks.every(isConcept));
  // ما عنوانه يطابق البحث مطابقة قوية (سُنّة «العصبية والملك» لـ«العصبية») يبقى قبل المعنى
  const strong = scored.filter(([sc, it]) => sc >= 3.5 && (it.type === "sunna" || it.type === "journey")).map(([, it]) => it);
  if (isConceptWord && meaning.length) {
    // الشواهد التي فيها لفظ البحث كلمةً كاملة («الطريق» لـ«طريق»، لا «المالديف» لـ«المال») أولاً، ثم ما يطابق المفهوم وحده
    const bare = (w) => w.replace(/^(وال|بال|فال|كال|لل|ال|و)(?=...)/, "");
    const wordHit = (it) => { const ws = it.n[0].split(" ").map(bare); return isPhrase ? it.n[0].includes(norm(q)) : toks.some((t) => bare(t).length >= 3 && ws.includes(bare(t))); };
    const direct = scored.map(([, it]) => it).filter((it) => (it.type === "claim" || it.type === "place") && wordHit(it));
    const seen = new Set();
    const top = [...direct, ...meaning.map(([, it]) => it)].filter((it) => { const k = `${it.type}|${it.cid ?? it.title}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
    const key = (it) => `${it.type}|${it.title}`;
    const topKeys = new Set(top.map(key));
    // ما عنوانه يطابق البحث مطابقة قوية (سُنّة أو رحلة) يبقى قبل المعنى، مجموعتُه كاملة لا مكررة
    // وإن لم يطابق عنوانٌ لفظَ البحث نفسه، فالسُّنّة المربوطة بالمفهوم في القاموس (sunna) تتقدّم: «الطاعون» ← «الوباء والموتان».
    // الربط صريح في البيانات، لا استنتاج من تشابه الألفاظ («الحرير» لفظ في مفهوم المعرفة، لكنه ليس موضوع سُنّة الصنائع)
    const linked = new Set(C.concepts.filter((c) => c.sunna && (phrase(c) || !isPhrase && toks.some((t) => c.words.some((w) => norm(w) === t || stem(norm(w)) === stem(t))))).map((c) => c.sunna));
    const viaConcept = strong.length ? [] : items.filter((it) => it.type === "sunna" && linked.has(it.id));
    const headType = strong[0]?.type ?? (viaConcept.length ? "sunna" : undefined);
    const rest = order.filter((t) => byType.has(t) && t !== headType).map((t) => [t, byType.get(t).filter((it) => !topKeys.has(key(it)))]).filter(([, l]) => l.length);
    const head = strong.length ? [[headType, byType.get(headType)]] : viaConcept.length ? [["sunna", viaConcept]] : [];
    return [...head, ["meaning", top.map((it) => ({ ...it, sub: (it.sub ?? "").replace(/^بالمعنى: [^·]*· ?/, "") }))], ...rest];
  }
  for (const [, it] of meaning) {
    const list = byType.get(it.type) ?? [];
    const k = `${it.cid ?? it.title}`;
    if (list.filter((x) => x.meaning).length < 6 && !list.some((x) => `${x.cid ?? x.title}` === k)) list.push(it);
    byType.set(it.type, list);
  }
  // المجموعات بحسب أعلى تطابق فيها، لا بترتيب ثابت للأنواع: «روما» المدينة قبل «رومانيا»، و«صور» المدينة قبل أمر «صور فضائية».
  // السنة أولاً دائماً (طلب صريح)، والتعادل يُحسم بالترتيب الثابت
  const best = new Map();
  for (const [sc, it] of scored) if (!best.has(it.type) || sc > best.get(it.type)) best.set(it.type, sc);
  for (const c of cmdHits) best.set("cmd", Math.max(best.get("cmd") ?? 0, score(c, toks)));
  // السُّنّة قبل شواهدها إن ظهرتا معاً: الفرضية ثم ما يشهد لها («ابن خلدون»، «الضرائب»)
  if (best.has("sunna") && best.has("claim")) best.set("sunna", Math.max(best.get("sunna"), best.get("claim") + 0.01));
  const rank = (t) => (t === "year" || t === "relation" ? Infinity : best.get(t) ?? 0);
  return order.filter((t) => byType.has(t)).sort((a, b) => rank(b) - rank(a) || order.indexOf(a) - order.indexOf(b)).map((t) => [t, byType.get(t)]);
}
function highlight(text, q) {
  const safe = escapeHtml(text);
  const raw = q.trim();
  if (raw.length < 2) return safe;
  const i = safe.indexOf(escapeHtml(raw));
  return i < 0 ? safe : `${safe.slice(0, i)}<mark>${safe.slice(i, i + escapeHtml(raw).length)}</mark>${safe.slice(i + escapeHtml(raw).length)}`;
}

// ---------- اسأل الأطلس: جواب من الشواهد نفسها ----------
// سؤال مكتوب («لماذا تسقط الدول؟») يُجاب بأقرب سُنّة وأقرب الشواهد، بنصوصها كما هي وبإسنادها،
// وكل سطر رقم إسناد يفتح الشاهد بطاقةً فيها اقتباسه وتحفّظه. لا نص مولَّد: الأطلس لا يكتب جواباً، بل يجمع ما وثّقه.
const ASK_START = /^(لماذا|لما|لم|كيف|ماذا|متى|هل|اين|أين|ما|من|كم|why|how|what|when|where|who|did|does|is|are)\s/i;
const ASK_STOP = new Set(["لماذا", "لما", "لم", "كيف", "ماذا", "متى", "هل", "اين", "ما", "من", "كم", "هو", "هي", "هم", "الذي", "التي", "الذين", "عن", "في", "على", "الي", "الى", "و", "او", "ان", "كان", "كانت", "يكون", "تكون", "بين", "مع", "ثم", "لا", "قد", "ذلك", "تلك", "هذا", "هذه", "دور", "اثر", "اثرت", "اثّرت", "سبب", "اسباب", "علاقه", "العلاقه", "تاثير", "التاثير", "عوامل", "يحدث", "حدث", "تحدث", "why", "how", "what", "when", "where", "who", "did", "does", "is", "are", "the", "of", "in", "a"].map(norm));
function isQuestion(q) {
  const t = q.trim();
  return t.length >= 6 && (/[؟?]$/.test(t) || ASK_START.test(t));
}
async function askAnswer(q) {
  const toks = norm(q.replace(/[؟?،,.]/g, " ")).split(" ").filter((t) => t.length >= 2 && !ASK_STOP.has(t));
  if (!toks.length) return { toks, sunna: null, claims: [] };
  const items = await buildIndex();
  const claimOf = new Map(items.filter((it) => it.type === "claim").map((it) => [String(it.cid), it]));
  // كم كلمة من السؤال يطابق العنصر: شاهد يطابق كلمة عامة واحدة («الدول») من سؤال فيه كلمتان لا يُعدّ جواباً
  const covers = (it) => toks.filter((t) => score(it, [t]) > 0).length;
  const need = toks.length === 1 ? 1 : Math.ceil(toks.length * 0.67);
  const sunnaHit = items.filter((it) => it.type === "sunna").map((it) => [looseScore(it, toks), it]).filter(([x]) => x > 0).sort((a, b) => b[0] - a[0])[0]?.[1] ?? null;
  const seen = new Set();
  const claims = [];
  const add = (it, role) => { if (it && !seen.has(String(it.cid)) && claims.length < 5) { seen.add(String(it.cid)); claims.push(role ? { ...it, role } : it); } };
  // السُّنّة تأتي بشواهدها الموثّقة في ملفها: المؤيدة ثم المقيِّدة، فالمقيِّد لا يُحذف لأنه يُضعفها.
  // فإن طابقت السُّنّة بعض كلمات السؤال فقط، فهي «أقرب» لا «جواب»: تتقدّمها الشواهد المطابقة، ولا يُضاف من شواهدها إلا ما يمسّ السؤال
  const sn = sunnaHit && sunanData?.sunan?.find((x) => x.id === sunnaHit.id);
  // وتُعدّ جواباً أيضاً إن كانت كلمة السؤال في اسمها نفسه («الدول» في «أعمار الدول»)، لا في نص ابن خلدون وحده
  const inName = sunnaHit && stems(norm(sunnaHit.title)).some((w) => toks.some((t) => stem(t) === w));
  const strong = !!sunnaHit && (covers(sunnaHit) >= need || inName);
  const ev = sn ? [...(sn.supporting ?? []).slice(0, 3).map((c) => [c, "مؤيد"]), ...(sn.limiting ?? []).slice(0, 2).map((c) => [c, "مقيِّد"])]
    .map(([c, role]) => [claimOf.get(String(c.id)), role]).filter(([it]) => it) : [];
  const ranked = [...claimOf.values()].map((it) => [covers(it), looseScore(it, toks), it]).filter(([c]) => c >= need).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  if (strong) for (const [it, role] of ev) add(it, role);
  for (const [, , it] of ranked) add(it);
  if (!strong) for (const [it, role] of ev) if (covers(it) > 0) add(it, role);
  for (const [, it] of await meaningHits(q, items, [])) if (it.type === "claim") add(claimOf.get(String(it.cid)) ?? it);
  // لا شاهد يطابق أغلب السؤال: يُجاب بأخصّ كلماته، أي أقلها وروداً في الشواهد («بغداد» لا «سقطت»)
  if (!claims.length) {
    const df = toks.map((t) => [t, [...claimOf.values()].filter((it) => score(it, [t]) > 0)]).filter(([, l]) => l.length).sort((a, b) => a[1].length - b[1].length)[0];
    if (df) for (const it of df[1].map((x) => [looseScore(x, toks), x]).sort((a, b) => b[0] - a[0]).map(([, x]) => x)) add(it);
    if (df) claims.narrow = df[0];
  }
  return { toks, sunna: sunnaHit, strong, narrow: claims.narrow ?? null, claims };
}
function askHtml(ans, idx) {
  if (!ans.sunna && !ans.claims.length) {
    return `<section class="ask"><div class="ask-hd">اسأل الأطلس</div><p class="ask-none">لم أجد شاهداً موثّقاً يجيب عن هذا السؤال بنصه. جرّب كلمة مفتاحية (دولة، مدينة، مفهوم كالجباية أو التجارة)، أو سنة.</p></section>`;
  }
  let n = 0;
  // تقدير الأطلس للسُّنّة وما يقيّدها يظهران مع الفرضية نفسها: الجواب لا يعرض الفرضية بشواهدها المؤيدة وحدها.
  // المقيِّد قد لا يكون ادعاءً (نص لابن خلدون نفسه، أو تحفظ، أو اختبار كمي)، فيُعرض هنا لا في قائمة الشواهد
  const sn = ans.sunna && sunanData?.sunan?.find((x) => x.id === ans.sunna.id);
  const a = sn?.assessment;
  const verdict = a ? (a.likelihood_ar ? `تقدير الأطلس: ${a.likelihood_ar}${a.confidence_ar ? ` · ${a.confidence_ar}` : ""}` : "") : "";
  const limClaims = (sn?.limiting ?? []).filter((l) => l.kind === "claim").length;
  const caution = (sn?.limiting ?? []).find((l) => l.kind === "caution")?.note;
  const neg = (sn?.quantitative ?? []).filter((q) => !/^يؤيد/.test(q.verdict ?? "")).map((q) => q.verdict);
  const limits = !limClaims && (caution || neg.length)
    ? `<span class="ask-lim">ما يقيّدها: ${escapeHtml([neg.length ? `الاختبار الكمي ${neg.join("، ")}` : "", caution ?? ""].filter(Boolean).join("؛ "))}</span>` : "";
  const lead = ans.sunna
    ? `<button type="button" class="qr ask-lead" id="qr-${idx(ans.sunna)}" role="option" aria-selected="false" data-i="${idx(ans.sunna)}"><span class="ask-k">${ans.strong ? "أقرب سُنّة" : "سُنّة قريبة من بعض السؤال"}</span><b>${escapeHtml(ans.sunna.title)}</b><span class="ask-hyp">${escapeHtml(ans.sunna.sub)}</span>${verdict ? `<span class="ask-verdict">${escapeHtml(verdict)}</span>` : ""}${limits}<span class="ask-cite">فرضية لا قانون · افتحها لترى نص ابن خلدون وشواهدها</span></button>`
    : "";
  const rows = ans.claims.map((it) => {
    n++;
    return `<li><button type="button" class="qr ask-row" id="qr-${idx(it)}" role="option" aria-selected="false" data-i="${idx(it)}"><span class="ask-n" aria-label="الشاهد ${n}">${n}</span><span class="ask-t">${it.role ? `<i class="ask-role${it.role === "مقيِّد" ? " lim" : ""}">${it.role}</i> ` : ""}${escapeHtml(it.title)}</span><span class="ask-src">${escapeHtml(it.sub.replace(/^بالمعنى: [^·]*· ?/, ""))}</span></button></li>`;
  }).join("");
  const narrow = ans.narrow ? `<p class="ask-none">لا شاهد يجيب عن السؤال كله بنصه؛ هذه شواهد عن «${escapeHtml(ans.narrow)}» وحدها.</p>` : "";
  return `<section class="ask" aria-label="جواب من الشواهد"><div class="ask-hd"><span aria-hidden="true">✦</span> جواب من شواهد الأطلس</div>${lead}${narrow}` +
    (rows ? `<ol class="ask-ev">${rows}</ol>` : "") +
    `<p class="ask-note">مجمّع من الشواهد بنصوصها، بلا نص مولَّد. افتح أي شاهد لترى اقتباسه من مصدره وإسناده وتحفّظه.</p></section>`;
}

const qEl = document.getElementById("q");
// على الجوال خانة البحث ضيقة فيُقطع التلميح الطويل في منتصفه، فيُختصر وفيه الأوامر
if (isNarrow()) qEl.placeholder = "ابحث عن دولة أو مكان أو سنة، أو > للأوامر";
const qRes = document.getElementById("q-results");
let qItems = [];
let qSel = -1;
let qToken = 0;
let qShownFor = null; // البحث الذي تعرض القائمة نتائجه
let qPendingEnter = null; // Enter ضُغط قبل وصول نتائج البحث الحالي: يُختار أولها حين تصل
function closeResults() {
  qRes.hidden = true;
  qEl.setAttribute("aria-expanded", "false");
  qEl.removeAttribute("aria-activedescendant");
  qSel = -1;
}
function markSel() {
  qRes.querySelectorAll(".qr").forEach((b, i) => b.setAttribute("aria-selected", String(i === qSel)));
  const cur = qRes.querySelector('.qr[aria-selected="true"]');
  cur?.scrollIntoView({ block: "nearest" });
  if (cur) qEl.setAttribute("aria-activedescendant", cur.id); else qEl.removeAttribute("aria-activedescendant");
}
async function runSearch() {
  const q = qEl.value;
  const token = ++qToken;
  if (norm(q).length < 2 && !q.trim().startsWith(">")) { closeResults(); return; }
  // الفهرس يُبنى عند أول بحث، وقد يطول على جهاز بطيء: تظهر رسالة الانتظار بدل قائمة فارغة صامتة
  const wait = setTimeout(() => {
    if (token !== qToken) return;
    qRes.innerHTML = `<p role="status">جارٍ تجهيز فهرس البحث…</p>`;
    qRes.hidden = false;
    qEl.setAttribute("aria-expanded", "true");
  }, 250);
  const asking = isQuestion(q);
  const [groups, ans] = await Promise.all([search(q), asking ? askAnswer(q) : null]);
  clearTimeout(wait);
  if (token !== qToken) return;
  // في السؤال: الجواب أولاً، ثم نتائج البحث العادية بلا تكرار لما في الجواب
  const inAns = new Set(ans ? [ans.sunna, ...ans.claims].filter(Boolean).map((it) => `${it.type}|${it.cid ?? it.id ?? it.title}`) : []);
  const rest = ans ? groups.map(([t, list]) => [t, list.filter((it) => !inAns.has(`${it.type}|${it.cid ?? it.id ?? it.title}`))]).filter(([, l]) => l.length) : groups;
  qItems = [...(ans ? [ans.sunna, ...ans.claims].filter(Boolean) : []), ...rest.flatMap(([, list]) => list)];
  qSel = -1;
  qEl.removeAttribute("aria-activedescendant");
  const askPart = ans ? askHtml(ans, (it) => qItems.indexOf(it)) : "";
  qRes.innerHTML = askPart + (rest.length
    ? rest.map(([t, list]) => `<div class="qr-group">${TYPE_AR[t]}</div>` + list.map((it) => {
        const i = qItems.indexOf(it);
        return `<button type="button" class="qr" id="qr-${i}" role="option" aria-selected="false" data-i="${i}"><span class="qr-ic" aria-hidden="true">${ICONS[it.type]}</span><span class="qr-t"><b>${highlight(it.title, q)}</b><span>${escapeHtml(it.sub ?? "")}</span></span></button>`;
      }).join("")).join("")
    : ans ? "" : `<p>لا نتيجة لـ«${escapeHtml(q)}». جرّب اسماً آخر أو سنة مثل 1600 أو 500 ق.م.</p>`);
  qRes.hidden = false;
  qEl.setAttribute("aria-expanded", "true");
  qShownFor = q;
  if (qPendingEnter === q) { qPendingEnter = null; if (qItems.length) pick(0); }
}
function pick(i) {
  const it = qItems[i];
  if (!it) return;
  closeResults();
  qEl.value = "";
  qEl.blur();
  goItem(it);
}
let qTimer = 0;
// map.html?q=الطاعون: بحث محوَّل من الصفحة الأولى، يُكتب في الحقل وتُعرض نتائجه
const askedQ = new URLSearchParams(location.search).get("q")?.trim().slice(0, 120);
if (askedQ) window.addEventListener("load", () => { qEl.value = askedQ; qEl.focus(); runSearch(); });
qEl.addEventListener("focus", () => { buildIndex(); });
qEl.addEventListener("input", () => { qPendingEnter = null; clearTimeout(qTimer); qTimer = setTimeout(runSearch, 120); });
qEl.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { e.stopPropagation(); qPendingEnter = null; if (!qRes.hidden) closeResults(); else qEl.blur(); return; }
  // Enter والنتائج لم تصل بعد (أول بحث يحمّل الفهرس والمفاهيم، أو الكتابة أسرع من البحث): يُحفظ ويُنفَّذ حين تصل،
  // لا يضيع، ولا يختار نتيجة بحث سابق
  if (e.key === "Enter" && qShownFor !== qEl.value && norm(qEl.value).length >= 2) { e.preventDefault(); qPendingEnter = qEl.value; clearTimeout(qTimer); runSearch(); return; }
  if (qRes.hidden || !qItems.length) return;
  if (e.key === "ArrowDown") { e.preventDefault(); qSel = (qSel + 1) % qItems.length; markSel(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); qSel = (qSel - 1 + qItems.length) % qItems.length; markSel(); }
  else if (e.key === "Enter") { e.preventDefault(); pick(qSel < 0 ? 0 : qSel); }
});
qRes.addEventListener("click", (e) => { const b = e.target.closest(".qr"); if (b) pick(Number(b.dataset.i)); });
document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#search-box")) closeResults(); });
// «/» يضع المؤشر في البحث
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && !e.target.closest("input, textarea, select")) { e.preventDefault(); qEl.focus(); }
  // Ctrl+K أو ⌘K من أي موضع: البحث والأوامر
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); qEl.focus(); qEl.select(); }
});

// ---------- شريط القارات ----------
// المناطق محسوبة من Natural Earth (scripts/build_regions.mjs)، والعالم منظر الكرة كاملة
const railEl = document.getElementById("rail");
let regions = [];
let activeRegion = null;
function inBox([w, s, e, n], lon, lat) {
  const x = e > 180 && lon < 0 ? lon + 360 : lon;
  return x >= w && x <= e && lat >= s && lat <= n;
}
const inRegion = (lon, lat) => !activeRegion || inBox(activeRegion.bbox, lon, lat);
function setRegion(id) {
  activeRegion = regions.find((r) => r.id === id) ?? null;
  for (const b of railEl.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.region === (activeRegion?.id ?? "world")));
  if (activeRegion) {
    const [w, s, e, n] = activeRegion.bbox;
    if (!camLock.on) map.fitBounds([[w, s], [e, n]], { padding: fitPadding(), pitch: 25, bearing: 0, duration: camMs(CAM_REGION), essential: true });
    openRegionCard(activeRegion);
  } else {
    if (!camLock.on) map.flyTo({ center: [30, 22], zoom: isNarrow() ? 0.9 : 1.6, pitch: 0, bearing: 0, duration: camMs(CAM_REGION), essential: true });
    if (region.token === cardToken) closeCard();
  }
  renderList();
  document.dispatchEvent(new CustomEvent("atlas:region"));
  writeHash();
}
getJson("data/base/regions.json").then((d) => {
  regions = d.regions;
  railEl.innerHTML = [{ id: "world", ar: "العالم" }, ...regions].map((r) =>
    `<button type="button" data-region="${r.id}" aria-pressed="${r.id === "world"}"><span class="mini" aria-hidden="true"></span>${escapeHtml(r.ar)}<span class="rg-n" aria-label="كيانات هذه السنة"></span></button>`).join("");
  railCounts();
}).catch(() => { railEl.hidden = true; });
// عدد الكيانات المسمّاة على خريطة السنة الحالية في كل منطقة، بجانب اسمها
function railCounts() {
  const labs = [...labelInfo.values()].filter((l) => l.en?.trim());
  for (const b of railEl.querySelectorAll("button[data-region]")) {
    const r = regions.find((x) => x.id === b.dataset.region);
    const n = r ? labs.filter((l) => inBox(r.bbox, l.x, l.y)).length : labs.length;
    const el = b.querySelector(".rg-n");
    if (el) { el.textContent = labs.length ? fmtInt(n) : ""; el.title = `الكيانات المسمّاة على خريطة ${yearText(time.key)}: ${fmtInt(n)}`; }
  }
}
railEl.addEventListener("click", (e) => { const b = e.target.closest("button[data-region]"); if (b) setRegion(b.dataset.region === "world" ? null : b.dataset.region); });

// ---------- التبويبات: نظرة، والعالم في هذه الحقبة، والتحدي ----------
const tabs = ["over", "list", "read", "quiz"];
function showTab(id) {
  for (const t of tabs) {
    document.getElementById(`tab-${t}`).setAttribute("aria-selected", String(t === id));
    document.getElementById(`pane-${t}`).hidden = t !== id;
  }
  if (id === "list") renderList();
  if (id === "read" && typeof renderReading === "function") renderReading();
  if (id === "quiz" && !quiz.q) nextQuestion();
}
for (const t of tabs) document.getElementById(`tab-${t}`).addEventListener("click", () => showTab(t));
document.querySelector('#now [role="tablist"]').addEventListener("keydown", (e) => {
  const i = tabs.findIndex((t) => document.getElementById(`tab-${t}`).getAttribute("aria-selected") === "true");
  const d = { ArrowLeft: 1, ArrowRight: -1 }[e.key];
  if (!d) return;
  const n = tabs[(i + d + tabs.length) % tabs.length];
  showTab(n);
  document.getElementById(`tab-${n}`).focus();
});

// ---------- العالم في هذه الحقبة: كل ما على الخريطة الآن، مصفّى بالنوع والقارة ----------
const LIST_TYPES = [["all", "الكل"], ["claim", "الشواهد"], ["place", "المواقع"], ["entity", "الكيانات"], ["people", "الشعوب"]];
let listType = "all";
const listTypesEl = document.getElementById("list-types");
const listBody = document.getElementById("list-body");
const listNote = document.getElementById("list-note");
listTypesEl.innerHTML = LIST_TYPES.map(([id, ar]) => `<button type="button" data-t="${id}" aria-pressed="${id === "all"}">${ar}</button>`).join("");
listTypesEl.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-t]");
  if (!b) return;
  listType = b.dataset.t;
  for (const x of listTypesEl.querySelectorAll("button")) x.setAttribute("aria-pressed", String(x === b));
  renderList();
});
const LIST_MAX = 30;
let listItems = [];
function renderList() {
  if (document.getElementById("pane-list").hidden || time.key == null) return;
  const era = eraOf(time.key);
  const want = (t) => listType === "all" || listType === t;
  const groups = [];
  if (want("claim") && claimPoints) {
    const id = `,${era.id},`;
    const list = claimPoints.features.filter((f) => f.properties.eras.includes(id) && inRegion(...f.geometry.coordinates)).map((f) => {
      const claims = JSON.parse(f.properties.claims).filter((c) => c.era === era.id);
      return { type: "claim", title: f.properties.name_ar, sub: `${claims.length} شواهد · ${claims[0]?.statement ?? ""}`, era: era.id, coords: f.geometry.coordinates, slug: f.properties.slug, color: "var(--evidence)" };
    });
    groups.push(["الشواهد في هذه الحقبة", list]);
  }
  if (want("place") && placesData && era.file) {
    groups.push(["مواقع الحقبة", placesData.features.filter((f) => inRegion(...f.geometry.coordinates)).map((f) => ({ type: "place", ar: f.properties.name_ar, title: f.properties.name_ar, sub: COORD_SHORT[f.properties.coord_status] ?? "", era: era.id, coords: f.geometry.coordinates, color: "#c47a4a" }))]);
  }
  if (want("entity") || want("people")) {
    const peoples = new Set((peoplesData?.features ?? []).map((f) => f.properties.NAME));
    const labs = [...labelInfo.values()].filter((l) => l.en?.trim() && inRegion(l.x, l.y)).sort((a, b) => (b.a ?? 0) - (a.a ?? 0) || (a.min ?? 9) - (b.min ?? 9));
    const mk = (l, type) => ({ type, en: l.en, keys: [time.key], x: l.x, y: l.y, min: l.min, title: l.ar ?? l.en_shown ?? l.en, sub: [l.a ? `${fmtBig(l.a)} كم²` : "", l.st === "arabized" ? "تعريب تقديري" : !l.ar ? "لا اسم عربي موثّق" : ""].filter(Boolean).join(" · "), color: type === "people" ? PEOPLE_COLOR : swatchColor(hueOf(l.qid ?? l.en)) });
    if (want("entity")) groups.push(["الكيانات (الأكبر مساحة أولاً)", labs.filter((l) => !peoples.has(l.en)).map((l) => mk(l, "entity"))]);
    if (want("people")) groups.push(["الشعوب والقبائل", labs.filter((l) => peoples.has(l.en)).map((l) => mk(l, "people"))]);
  }
  listItems = [];
  listBody.innerHTML = groups.filter(([, l]) => l.length).map(([h, l]) => {
    const shown = l.slice(0, LIST_MAX);
    return `<div class="li-h">${escapeHtml(h)} (${fmtInt(l.length)})</div>` + shown.map((it) => {
      listItems.push(it);
      return `<button type="button" class="li" data-i="${listItems.length - 1}"><i style="background:${it.color}"></i><span><b>${escapeHtml(it.title)}</b><small>${escapeHtml(it.sub ?? "")}</small></span></button>`;
    }).join("") + (l.length > LIST_MAX ? `<p class="sub">وغيرها ${fmtInt(l.length - LIST_MAX)}، والبحث يصل إليها.</p>` : "");
  }).join("") || `<p class="sub">لا شيء من هذا النوع${activeRegion ? ` في ${escapeHtml(activeRegion.ar)}` : ""} في هذه الحقبة.</p>`;
  listNote.innerHTML = activeRegion ? `مقصورة على ${escapeHtml(activeRegion.ar)} · <button type="button" class="chip" id="list-clear">العالم كله</button>` : `خريطة ${escapeHtml(yearText(time.key))}، والحقبة ${era.id}: ${escapeHtml(era.label)}`;
}
listBody.addEventListener("click", (e) => { const b = e.target.closest(".li"); if (b) goItem(listItems[Number(b.dataset.i)]); });
listNote.addEventListener("click", (e) => { if (e.target.id === "list-clear") setRegion(null); });

// ---------- التحدي: أسئلة مولّدة من بيانات الأطلس، لا مكتوبة ----------
const quizBody = document.getElementById("quiz-body");
const quiz = { n: 0, q: null };
// عشوائية ثابتة البذرة: السؤال نفسه لكل قارئ في الترتيب نفسه
function rnd(seed) { const x = Math.sin(seed * 9301 + 49297) * 233280; return x - Math.floor(x); }
function shuffle(arr, seed) { return arr.map((v, i) => [rnd(seed + i * 7), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v); }
function pickFrom(arr, seed) { return arr[Math.floor(rnd(seed) * arr.length) % arr.length]; }
const GENERATORS = [
  // أيّ الكيانين أقدم نشأةً؟ من تواريخ ويكي بيانات المتحقق منها لكيانات الخريطة الحالية
  (seed) => {
    const ents = [...labelInfo.values()].filter((l) => l.st === "verified" && l.from != null && l.ar);
    if (ents.length < 2) return null;
    for (let t = 0; t < 30; t++) {
      const a = pickFrom(ents, seed + t), b = pickFrom(ents, seed + t + 101);
      if (a.en === b.en || Math.abs(a.from - b.from) < 50) continue;
      const opts = shuffle([a, b], seed);
      const old = a.from < b.from ? a : b;
      return { q: `على خريطة ${yearText(time.key)}: أيّ الكيانين أقدم نشأةً؟`, o: opts.map((x) => x.ar), a: opts.indexOf(old),
        why: `«${a.ar}» نشأ ${yearLabel(a.from)}، و«${b.ar}» نشأ ${yearLabel(b.from)} (بحسب ويكي بيانات).` };
    }
    return null;
  },
  // أين يقع هذا الشاهد؟ ادعاء من الحقبة الحالية، والخيارات أماكن شواهد أخرى
  (seed) => {
    if (!claimPoints || claimPoints.features.length < 3) return null;
    const id = `,${eraOf(time.key).id},`;
    // الشاهد الذي يذكر مكانه في نصه يكشف الجواب، فلا يُسأل عنه
    const ask = (f) => JSON.parse(f.properties.claims).filter((c) => !norm(c.statement).includes(norm(f.properties.name_ar)));
    const usable = claimPoints.features.filter((f) => ask(f).length);
    const pool = usable.filter((f) => f.properties.eras.includes(id));
    const src = pool.length ? pool : usable;
    if (!src.length) return null;
    const f = pickFrom(src, seed);
    const c = pickFrom(ask(f), seed + 3);
    const others = shuffle(claimPoints.features.filter((x) => x.properties.name_ar !== f.properties.name_ar), seed + 5).slice(0, 2).map((x) => x.properties.name_ar);
    const opts = shuffle([f.properties.name_ar, ...others], seed + 9);
    return { q: `أين يقع هذا الشاهد؟ «${c.statement}»`, o: opts, a: opts.indexOf(f.properties.name_ar), why: `في ${f.properties.name_ar}. — ${c.attributed_to}` };
  },
  // أيّ سُنّة يؤيدها هذا الشاهد؟ من أدوار الادعاءات في السنن
  (seed) => {
    const names = (sunanData?.sunan ?? []).map((s) => s.name);
    const ids = [...claimRoles.entries()].filter(([, r]) => r.some((x) => x.role === "support"));
    if (names.length < 3 || !ids.length || !claimPoints) return null;
    for (let t = 0; t < 20; t++) {
      const [cid, roles] = pickFrom(ids, seed + t);
      const f = claimPoints.features.find((x) => x.properties.claim_ids.includes(`,${cid},`));
      if (!f) continue;
      const c = JSON.parse(f.properties.claims).find((x) => x.id === cid);
      const right = roles.find((x) => x.role === "support").name;
      const wrong = shuffle(names.filter((n) => !roles.some((r) => r.name === n)), seed + t).slice(0, 2);
      const opts = shuffle([right, ...wrong], seed + t + 3);
      return { q: `أيّ سُنّة يؤيدها هذا الشاهد؟ «${c.statement}»`, o: opts, a: opts.indexOf(right), why: `يؤيد «${right}» في سنن الأطلس. — ${c.attributed_to}` };
    }
    return null;
  },
  // في أيّ حقبة هذا الموقع؟ من ملفات مواقع الحقب
  (seed) => {
    const eras = ERAS.filter((e) => e.file && placesCache.has(e.file));
    if (eras.length < 3 || !placesData) return null;
    const era = eraOf(time.key);
    const f = pickFrom(placesData.features, seed);
    if (!f) return null;
    const wrong = shuffle(ERAS.filter((e) => e.id !== era.id), seed + 4).slice(0, 2);
    const opts = shuffle([era, ...wrong], seed + 8);
    return { q: `في أيّ حقبة يضع الأطلس موقع «${f.properties.name_ar}»؟`, o: opts.map((e) => `الحقبة ${e.id}: ${e.label}`), a: opts.indexOf(era), why: `من مواقع الحقبة ${era.id}: ${era.label}. ${COORD_LABEL[f.properties.coord_status] ?? ""}` };
  },
];
function nextQuestion() {
  quiz.n++;
  let q = null;
  for (let t = 0; t < GENERATORS.length && !q; t++) q = GENERATORS[(quiz.n + t) % GENERATORS.length](quiz.n * 31 + t);
  quiz.q = q;
  if (!q) { quizBody.innerHTML = `<p class="sub">لا بيانات كافية لسؤال في هذه الحقبة. جرّب حقبة أخرى من شريط الزمن.</p>`; return; }
  quizBody.innerHTML = `<p class="qz-q">${escapeHtml(q.q)}</p>` + q.o.map((o, i) => `<button type="button" class="qz-o" data-i="${i}">${escapeHtml(o)}</button>`).join("") +
    `<p class="qz-why" hidden></p><div class="qz-foot"><span>أجبت صحيحاً: ${fmtInt(passport.quiz.right)} من ${fmtInt(passport.quiz.total)}</span><button type="button" id="qz-next">سؤال آخر</button></div>` +
    `<p class="sub">الأسئلة مولّدة من بيانات الأطلس نفسها (ويكي بيانات، والشواهد الموثّقة، والسنن، ومواقع الحقب).</p>`;
}
quizBody.addEventListener("click", (e) => {
  if (e.target.id === "qz-next") return nextQuestion();
  const b = e.target.closest(".qz-o");
  if (!b || !quiz.q || b.disabled) return;
  const ok = Number(b.dataset.i) === quiz.q.a;
  quizBody.querySelectorAll(".qz-o").forEach((x, i) => { x.disabled = true; if (i === quiz.q.a) x.classList.add("ok"); });
  if (!ok) b.classList.add("no");
  const why = quizBody.querySelector(".qz-why");
  why.textContent = `${ok ? "صحيح." : "ليس هذا."} ${quiz.q.why}`;
  why.hidden = false;
  passport.quiz.total++;
  if (ok) passport.quiz.right++;
  passportSave();
  quizBody.querySelector(".qz-foot span").textContent = `أجبت صحيحاً: ${fmtInt(passport.quiz.right)} من ${fmtInt(passport.quiz.total)}`;
});

// الزمن تغيّر: تُحدَّث القائمة، ويُبدأ سؤال جديد إن كان التحدي مفتوحاً
document.addEventListener("atlas:time", () => {
  writeHash();
  announce(`الخريطة الآن: ${yearText(time.key)}، الحقبة ${eraOf(time.key).id}: ${eraOf(time.key).label}`);
  applyInitialView();
  passportNote("era", eraOf(time.key).id);
  renderList();
  railCounts();
  if (region.r && region.token === cardToken && !cardEl.hidden) renderRegionCard(region.r, true);
  if (!document.getElementById("pane-quiz").hidden) nextQuestion(); else quiz.q = null;
});

// ---------- جواز المستكشف ----------
const modalEl = document.getElementById("modal");
const sheetEl = document.getElementById("sheet");
let lastFocus = null;
function openPassport() {
  const s = passport.sets;
  const nSunan = sunanData?.sunan?.length ?? 0;
  const nJourneys = journeyListEl.querySelectorAll("button").length;
  const prog = (label, n, of) => `<div class="prog">${escapeHtml(label)}: ${fmtInt(n)} من ${fmtInt(of)}<div class="prog-bar"><i style="width:${of ? Math.round((100 * Math.min(n, of)) / of) : 0}%"></i></div></div>`;
  sheetEl.innerHTML = `<div class="sheet-hd"><h2 id="sheet-title">جواز المستكشف</h2><button type="button" class="card-close" data-close aria-label="إغلاق">×</button></div>` +
    `<div class="tiles"><div class="tile"><b>${fmtInt(s.entity.size)}</b><span>كيانات فتحت بطاقاتها</span></div><div class="tile"><b>${fmtInt(s.claim.size)}</b><span>شواهد قرأتها</span></div><div class="tile"><b>${fmtInt(passport.quiz.right)}</b><span>إجابات صحيحة من ${fmtInt(passport.quiz.total)}</span></div></div>` +
    prog("الحقب التي زرتها", s.era.size, ERAS.length) + prog("السنن التي فتحتها", s.sunna.size, nSunan) + prog("الرحلات التي بدأتها", s.journey.size, nJourneys) + `<p class="sub">مواقع فتحت بطاقاتها: ${fmtInt(s.place.size)}</p>` +
    `<p class="note">يُحفظ هذا السجل في متصفحك وحده، ولا يُرسل إلى أي خادم، ولا يطلب اسماً ولا بريداً.</p><button type="button" class="reset" data-reset>إعادة ضبط السجل</button>`;
  lastFocus = document.activeElement;
  modalEl.hidden = false;
  sheetEl.querySelector("[data-close]").focus();
}
function closeModal() {
  modalEl.hidden = true;
  lastFocus?.focus?.();
}
document.getElementById("passport-btn").addEventListener("click", openPassport);
modalEl.addEventListener("click", (e) => {
  if (e.target === modalEl || e.target.closest("[data-close]")) return closeModal();
  if (e.target.closest("[data-reset]")) {
    for (const v of Object.values(passport.sets)) v.clear();
    passport.quiz = { right: 0, total: 0 };
    passportSave();
    openPassport();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !modalEl.hidden) { e.stopImmediatePropagation(); closeModal(); return; }
  // حبس مفتاح Tab داخل النافذة، فلا يصل التركيز إلى ما خلفها وهي مفتوحة
  if (e.key === "Tab" && !modalEl.hidden) {
    const f = [...sheetEl.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter((el) => !el.disabled && el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !sheetEl.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !sheetEl.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  }
}, true);

// ---------- بطاقة المنطقة: القارة عبر الزمن ----------
// كل ما فيها محسوب من البيانات: الكيانات المسمّاة في المنطقة في كل محطة زمنية (نقاط تسميتها داخل مستطيلها)،
// وأكبرها الآن، وشواهدها بحسب الحقبة، وتحوّل كياناتها إلى الخريطة التالية (من لوحة التحولات).
const region = { r: null, token: -1, items: [] };
const regionStatsCache = new Map();
function regionStats(r) {
  if (!regionStatsCache.has(r.id)) {
    regionStatsCache.set(r.id, Promise.all(TIME_STOPS.map(async (k) => {
      const labs = ((await labelData(k))?.labels ?? []).filter((l) => l.en?.trim() && inBox(r.bbox, l.x, l.y));
      return { k, n: labs.length, ar: labs.filter((l) => l.ar).length };
    })));
  }
  return regionStatsCache.get(r.id);
}
async function regionChange(r) {
  const i = TIME_STOPS.findIndex((k) => String(k) === String(time.key));
  const next = TIME_STOPS[i + 1];
  if (next == null) return null;
  let d;
  try { d = await getJson(`data/transitions/${time.key}__${next}.json`); } catch { return null; }
  const pos = new Map(((await labelData(time.key))?.labels ?? []).map((l) => [l.en, [l.x, l.y]]));
  const here = d.from.filter((x) => pos.has(x.name) && inBox(r.bbox, ...pos.get(x.name)));
  const counts = {};
  for (const x of here) counts[x.fate.type] = (counts[x.fate.type] ?? 0) + 1;
  return { next, total: here.length, counts };
}
async function renderRegionCard(r, refresh = false) {
  const stats = await regionStats(r);
  const max = Math.max(1, ...stats.map((x) => x.n));
  const bars = stats.map((x) => `<button type="button" class="rg-bar${String(x.k) === String(time.key) ? " cur" : ""}" data-time="${x.k}" style="--h:${Math.max(3, Math.round((100 * x.n) / max))}%" title="${escapeHtml(`${yearText(x.k)}: ${fmtInt(x.n)} كياناً مسمّى، منها ${fmtInt(x.ar)} بالعربية`)}" aria-label="${escapeHtml(`${yearText(x.k)}: ${fmtInt(x.n)} كياناً`)}"></button>`).join("");
  const yrs = stats.map((x) => `<span>${escapeHtml(stopLabel(x.k))}</span>`).join("");
  const labs = [...labelInfo.values()].filter((l) => l.en?.trim() && inBox(r.bbox, l.x, l.y)).sort((a, b) => (b.a ?? 0) - (a.a ?? 0)).slice(0, 6);
  region.items = labs.map((l) => ({ type: "entity", en: l.en, keys: [time.key], x: l.x, y: l.y, min: l.min }));
  const top = labs.map((l, i) => `<button type="button" class="li" data-rg="${i}"><i style="background:${swatchColor(hueOf(l.qid ?? l.en))}"></i><span><b>${escapeHtml(l.ar ?? l.en_shown ?? l.en)}</b><small>${l.a ? `${fmtBig(l.a)} كم²` : ""}</small></span></button>`).join("");
  // الشواهد في المنطقة بحسب الحقبة
  const byEra = new Map();
  for (const f of claimPoints?.features ?? []) {
    if (!inBox(r.bbox, ...f.geometry.coordinates)) continue;
    for (const c of JSON.parse(f.properties.claims)) {
      const e = byEra.get(c.era) ?? { claims: 0, places: new Set() };
      e.claims++; e.places.add(f.properties.slug); byEra.set(c.era, e);
    }
  }
  const eras = ERAS.filter((e) => byEra.has(e.id)).map((e) => `<button type="button" class="li" data-time="${e.border}"><i style="background:var(--evidence)"></i><span><b>الحقبة ${e.id}: ${escapeHtml(e.label)}</b><small>${fmtInt(byEra.get(e.id).claims)} شواهد في ${fmtInt(byEra.get(e.id).places.size)} أماكن</small></span></button>`).join("");
  const ch = await regionChange(r);
  const change = ch && ch.total ? `<section class="card-sec"><h3>من ${escapeHtml(yearText(time.key))} إلى ${escapeHtml(yearText(ch.next))}</h3><p class="sub">مصير كيانات المنطقة على الخريطة التالية، بمطابقة الأرض لا الأسماء (لوحة التحولات).</p><div class="chips">${FATES.filter(([t]) => ch.counts[t]).map(([t, label]) => chip(`${label}: ${fmtInt(ch.counts[t])}`)).join("")}</div></section>` : "";
  const cur = stats.find((x) => String(x.k) === String(time.key));
  // الجزء الحي يُعاد رسمه مع كل تغيّر في الزمن، وزرّ العرض خارجه فيبقى في مكانه أثناء التشغيل
  const live = cardHead({ title: r.ar, chips: [chip(`خريطة ${yearText(time.key)}`), chip(`الكيانات المسمّاة: ${fmtInt(cur?.n ?? 0)}`), chip(`دول اليوم في المصدر: ${fmtInt(r.countries)}`)], note: "المنطقة مستطيل محسوب من Natural Earth، فيدخل فيه ما حول حدوده." }) +
    `<section class="card-sec"><h3>عدد الكيانات المسمّاة عبر الزمن</h3><div class="rg-chart" role="group" aria-label="الكيانات في كل محطة زمنية">${bars}</div><div class="rg-yrs" aria-hidden="true">${yrs}</div></section>`;
  const econ = await regionEconHtml(r.id);
  // القراءة التكاملية أولاً: خلاصة الإشارات واختبار عقل الأطلس لهذا الإقليم في هذه النافذة (web/reading.js)
  const reading = typeof regionReadingHtml === "function" ? await regionReadingHtml(r.id).catch(() => "") : "";
  const rest = reading + (top ? `<section class="card-sec"><h3>أكبر كياناتها على هذه الخريطة</h3>${top}</section>` : "") +
    change + econ +
    (eras ? `<section class="card-sec"><h3>شواهدها الموثّقة بحسب الحقبة</h3>${eras}</section>` : `<section class="card-sec"><h3>شواهدها الموثّقة</h3><p class="sub">لا شاهد له مكان في هذه المنطقة بعد.</p></section>`) +
    aboutHtml([["المنطقة", "Natural Earth (ملك عام): نقاط تسمية الدول بين المئين 5 و95 وهامش 4 درجات (scripts/build_regions.mjs)"], ["الكيانات", "نقاط تسمية الكيانات داخل المستطيل، من خرائط Historical Basemaps وNatural Earth"]]);
  if (refresh) {
    if (region.token !== cardToken || cardEl.hidden) return;
    cardBody.querySelector(".rg-live").innerHTML = live;
    cardBody.querySelector(".rg-rest").innerHTML = rest;
    syncPlayLabel();
    return;
  }
  if (isNarrow()) setPanelCollapsed(true);
  region.r = r;
  region.token = openCard(`<div class="rg-live">${live}</div><div class="card-actions"><button type="button" class="chip" data-rplay></button></div><div class="rg-rest">${rest}</div>`);
  syncPlayLabel();
  cardEntity = null;
  markPoint(null);
}
function openRegionCard(r) { renderRegionCard(r); }
document.addEventListener("atlas:play", () => syncPlayLabel());
function syncPlayLabel() {
  const b = cardBody.querySelector("[data-rplay]");
  if (b) b.textContent = playTimer ? "إيقاف العرض الزمني" : "شغّل المنطقة عبر الزمن";
}
cardBody.addEventListener("click", (e) => {
  if (region.token !== cardToken) return;
  const t = e.target.closest("[data-rg], [data-rplay]");
  if (!t) return;
  if (t.dataset.rg != null) return goItem(region.items[Number(t.dataset.rg)]);
  // العرض الزمني للمنطقة: الكاميرا ثابتة عليها، والزمن يعبر المحطات من أولها
  if (playTimer) { stopPlay(); syncPlayLabel(); return; }
  loadBorders(TIME_STOPS[0]).then(() => { tbPlay.click(); syncPlayLabel(); });
});

// ---------- المشاركة: المنظر في عنوان الصفحة ----------
// المنظر المشارَك (#t1200-rmena-strade) يُطبَّق بعد أول خريطة: المنطقة حين تُحمَّل المناطق، والسُّنّة حين تُحمَّل السنن
let initialApplied = false;
function applyInitialView() {
  if (initialApplied) return;
  initialApplied = true;
  const { r, s, l, p, c } = initialView;
  // كاميرا مشارَكة: تُضبط أولاً وتُقفل أمام ما يطبّقه الرابط بعدها من منطقة أو سُنّة، ثم تُفتح
  if (p) { camLock.on = true; map.jumpTo({ center: [p[0], p[1]], zoom: p[2] }); setTimeout(() => { camLock.on = false; }, 5000); }
  // طبقات غيّرها صاحب الرابط عن الافتراضي: النقر على مربّعها يمرّ بالمسار نفسه الذي يمرّ به القارئ
  for (const [g, on] of Object.entries(l ?? {})) {
    const cb = document.querySelector(`#layer-panel input[data-group="${g}"]`);
    if (cb && !cb.disabled && cb.checked !== on) cb.click();
  }
  const until = (ok, run, tries = 40) => (ok() ? run() : tries > 0 && setTimeout(() => until(ok, run, tries - 1), 250));
  if (r) until(() => regions.length, () => { if (regions.some((x) => x.id === r)) setRegion(r); });
  if (s) until(() => sunanData?.sunan, () => { const x = sunanData.sunan.find((y) => sunnaSlug(y.id) === s); if (x) selectSunna(x); });
  if (c) openClaimById(c);
}
// رابط الشاهد الثابت (#c460): يُفتح على مكانه إن كان له مكان، وإلا نصاً في بطاقته
async function openClaimById(id) {
  try {
    for (const x of await getJson("data/claims_index.json")) {
      const c = (await getJson(`data/claims_era${x.era}.json`)).claims.find((y) => y.id === id);
      if (!c) continue;
      if (await ensureClaimPoints()) {
        const f = claimPoints.features.find((f) => JSON.parse(f.properties.claims).some((y) => y.id === id));
        if (f) return goClaimPlace({ era: x.era, coords: f.geometry.coordinates, slug: f.properties.slug, cid: id });
      }
      return goClaimText({ era: x.era, claim: c });
    }
    toast(`لا شاهد بالمعرّف ${id} في الأطلس.`);
  } catch (err) { toast(`تعذّر فتح الشاهد: ${err.message}`); }
}
// إشعار قصير يُقرأ ويُرى
const toastEl = document.getElementById("toast");
let toastTimer = 0;
function toast(text) {
  toastEl.textContent = text;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastEl.hidden = true), 4200);
}
// ما يقرؤه قارئ الشاشة عند تغيّر الزمن (بلا عرض)
const liveEl = document.getElementById("sr-live");
function announce(text) { liveEl.textContent = text; }
// زرّ المشاركة: خارج إطار النشر يُنسخ الرابط، وداخله (صفحة claude.ai) يحمل عنوانُ الصفحة المنظرَ نفسه،
// فيُنسخ من شريط العنوان أو من «مشاركة» في المنصة، لأن عنوان الإطار ليس رابط الصفحة
document.getElementById("share-btn").addEventListener("click", async () => {
  writeHash();
  const framed = window.top !== window;
  if (!framed) {
    try { await navigator.clipboard.writeText(location.href); toast("نُسخ رابط هذا المنظر."); return; } catch {}
  }
  toast(`صار عنوان الصفحة يحمل هذا المنظر (${location.hash}). انسخه من شريط العنوان أو من زرّ المشاركة في الصفحة.`);
});

// ---------- اختصارات لوحة المفاتيح ----------
const SHORTCUTS = [
  ["/", "البحث"],
  ["← →", "التنقل في الزمن (وشريط الزمن محدد)، والمشاهد في العرض والرحلات"],
  ["Home / End", "أول الزمن وآخره (وشريط الزمن محدد)"],
  ["+ / −", "تكبير الخريطة وتصغيرها"],
  ["↑ ↓ ثم Enter", "اختيار نتيجة البحث"],
  ["مسافة", "إيقاف العرض الشامل مؤقتاً"],
  ["Esc", "إغلاق البطاقة أو النتائج أو النافذة"],
  ["Ctrl + K", "البحث والأوامر من أي موضع"],
  ["> في البحث", "الأوامر وحدها: طبقات، وزمن، وعرض"],
  ["?", "هذه القائمة"],
];
function openShortcuts() {
  sheetEl.innerHTML = `<div class="sheet-hd"><h2 id="sheet-title">اختصارات لوحة المفاتيح</h2><button type="button" class="card-close" data-close aria-label="إغلاق">×</button></div>` +
    `<table class="cmp keys">${SHORTCUTS.map(([k, v]) => `<tr><th><kbd>${escapeHtml(k)}</kbd></th><td>${escapeHtml(v)}</td></tr>`).join("")}</table>`;
  lastFocus = document.activeElement;
  modalEl.hidden = false;
  sheetEl.querySelector("[data-close]").focus();
}
document.getElementById("keys-btn").addEventListener("click", openShortcuts);
document.addEventListener("keydown", (e) => {
  if (e.key === "?" && !e.target.closest("input, textarea, select") && modalEl.hidden) { e.preventDefault(); openShortcuts(); }
});
