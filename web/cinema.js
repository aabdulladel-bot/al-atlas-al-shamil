// العرض السينمائي للرحلات: فيلم قصير على صور الأقمار الصناعية. كاميرا سريعة، وحدود الكيان تُرسم حيّةً بخط مضيء،
// ومسار بسهم يرسم نفسه من الشاهد السابق، ودبابيس برادار، وبطاقة سنة بعدّاد، وترجمة سطر واحد قصير يتبدّل كل ثانية تقريباً.
// كل حركة مربوطة بساعة واحدة تتوقف مع الإيقاف المؤقت (cine.clock)، فلا يفلت مؤقِّت ولا تسبق حركةٌ نصّها.
// البيانات: ملف الرحلة (web/data/journeys/{id}.json) لكل نص، وحزمتها الصغيرة (web/data/journeys/packs/{id}.json،
// يولّدها scripts/build_tour_packs.mjs) للأماكن والكيان المبسّط؛ فلا يُحمَّل ملف حدود كامل أثناء العرض. لا نص هنا إلا أسماء الأزرار.
// وضع القراءة (صندوق الرحلة في journey.js) يبقى متاحاً بزر «قراءة» بالاقتباسات والتحفظات كاملة.
// كل ما في الملف داخل نطاق مغلق، ولا يُصدَّر إلا ما تحتاجه journey.js والاختبارات.
(() => {
const CINE_PREF_KEY = "atlas-journey-mode";
const CAM = 1700; // طيران الكاميرا بين الشواهد
const cine = {
  on: false, playing: true, token: 0,
  clock: 0, last: 0, raf: 0, dur: 1, cues: [], ups: [], cam: null, stepDone: false,
  pack: null, markers: [], routes: [], anchors: [], allAnchors: [], prevAnchor: null, prevYear: null, prevPop: null,
  savedBase: null, savedPadding: null,
};

function cinemaPreferred() {
  try { return localStorage.getItem(CINE_PREF_KEY) !== "read"; } catch { return true; }
}
function setCinemaPref(mode) {
  try { localStorage.setItem(CINE_PREF_KEY, mode); } catch {}
}

// ---------- عناصر الواجهة ----------
const cineEl = document.createElement("div");
cineEl.id = "cine";
cineEl.setAttribute("role", "region");
cineEl.setAttribute("aria-label", "العرض السينمائي للرحلة");
cineEl.hidden = true;
cineEl.innerHTML = `
  <div class="cine-top">
    <div class="cine-bars" id="cine-bars"></div>
    <div class="cine-head">
      <div class="cine-chip"><span class="cine-jt" id="cine-jt"></span><span class="cine-st" id="cine-st"></span></div>
      <button type="button" class="cine-btn cine-x-btn" data-act="exit" aria-label="إنهاء الرحلة" title="إنهاء (Esc)">✕</button>
    </div>
  </div>
  <div class="cine-era" id="cine-era" hidden><b class="ce-y" id="cine-ey"></b><span class="ce-n" id="cine-en"></span><span class="ce-p" id="cine-ep"></span></div>
  <div class="cine-board" id="cine-board" hidden></div>
  <div class="cine-doc" id="cine-doc" hidden><p class="cd-q" id="cine-dq" dir="auto"></p><p class="cd-s" id="cine-ds"></p><p class="cd-h" id="cine-dh"></p></div>
  <div class="cine-cap" id="cine-cap" aria-hidden="true"><div class="cap-box" id="cine-cap-box"></div><div class="cap-src" id="cine-cap-src"></div></div>
  <div class="cine-card" id="cine-card" hidden></div>
  <div class="cine-ctrl">
    <button type="button" class="cine-btn" data-act="prev" title="السابق (→)">السابق</button>
    <button type="button" class="cine-btn cine-play" data-act="toggle" aria-label="إيقاف مؤقت" title="إيقاف وتشغيل (مسافة)">❚❚</button>
    <button type="button" class="cine-btn" data-act="next" title="التالي (←)">التالي</button>
    <button type="button" class="cine-btn cine-export" data-act="export" title="حفظ هذه الخطوة كصورة 9:16 مع إسنادها">صورة</button>
    <button type="button" class="cine-btn cine-read" data-act="read" title="النص الكامل بالاقتباسات والتحفظات">قراءة</button>
  </div>
  <p class="sr-only" id="cine-sr" aria-live="polite"></p>`;
document.body.appendChild(cineEl);
const $c = (id) => document.getElementById(id);
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const easeOut = (f) => 1 - (1 - f) ** 3;
const easeInOut = (f) => (f < 0.5 ? 4 * f * f * f : 1 - (-2 * f + 2) ** 3 / 2);
const popScale = (f) => (f >= 1 ? 1 : 0.3 + 0.7 * (1 + 2.2 * (f - 1) ** 3 + 1.2 * (f - 1) ** 2)); // تجاوز خفيف ثم استقرار

// ---------- الساعة: كل ما يتحرك يُقرأ منها ----------
// cue: حدث يقع مرة عند لحظته. up: حركة مستمرة من لحظة إلى أخرى تأخذ نسبة التقدّم f (0..1) والزمن t.
function cue(at, fn) { cine.cues.push({ at, fn, done: false }); }
function up(from, to, fn, { loop = false } = {}) { cine.ups.push({ from, to, fn, loop, done: false }); }
function advance() {
  const t = cine.clock;
  for (const c of cine.cues) if (!c.done && t >= c.at) { c.done = true; c.fn(); }
  for (const u of cine.ups) {
    if (u.done || t < u.from) continue;
    if (u.loop) { if (!reduceMotion) u.fn(0, t - u.from); continue; }
    const f = reduceMotion || u.to <= u.from ? 1 : clamp01((t - u.from) / (u.to - u.from));
    u.fn(f, t);
    if (f >= 1) u.done = true;
  }
  const bar = $c("cine-bars").children[journeyState?.index]?.firstChild;
  if (bar) bar.style.width = `${Math.min(100, (t / cine.dur) * 100)}%`;
  if (!cine.stepDone && t >= cine.dur) { cine.stepDone = true; stepEnded(); }
}
// حلقة واحدة لا غير: الإطار التالي يُطلب أولاً، فإن بدأت خطوة جديدة من داخلها لم تُنشئ حلقة ثانية
function loop(now) {
  if (!cine.on) { cine.raf = 0; return; }
  cine.raf = requestAnimationFrame(loop);
  // إطار متأخر (تبويب مخفي أو جهاز بطيء) لا يقفز بالساعة أكثر من ربع ثانية
  if (cine.playing) cine.clock += Math.min(250, Math.max(0, now - cine.last));
  cine.last = now;
  advance();
}
function stepEnded() {
  const { journey, index } = journeyState;
  if (index < journey.steps.length - 1) go(1);
  else setPlaying(false, true); // نهاية الرحلة: يصير الزر «إعادة»
}

// ---------- الكاميرا: هدف محسوب مسبقاً، فيُستأنف بعد الإيقاف بما بقي من مدته ----------
// الحشوة صفر أثناء العرض، والإطار يُحسب بحشوة تتسع للعنوان وبطاقة السنة فوق والترجمة تحت
function capPadding() {
  const h = window.innerHeight, w = window.innerWidth;
  // الأعلى لبطاقة السنة. الجوال: الأسفل للترجمة وبطاقة الشاهد فوقها (24vh + 100 + نحو 150 ارتفاعها)، فلا يقع دبوس تحتها.
  // الحاسوب: البطاقة على اليسار (24 + عرضها)، فيبقى للخريطة ارتفاعها كله فوق الترجمة وحلقة الرادار حول الدبوس
  if (isNarrow()) return { top: 150, bottom: Math.round(h * 0.24 + 260), left: 44, right: 44 };
  return { top: 150, bottom: Math.round(h * 0.22 + 150), left: Math.round(Math.min(380, w * 0.3) + 56), right: Math.round(w * 0.08) };
}
function bboxOf(pts) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
// حساب الكرة في MapLibre قد يفشل على الجوال (نطاق شبه نقطي أو حشوة كبيرة)، فيُطار إلى مركز النطاق بدل الاحتواء
function targetFor(pts, maxZoom = 5) {
  if (!pts.length) return { center: [30, 22], zoom: isNarrow() ? 1.3 : 1.8 };
  const [w, s, e, n] = bboxOf(pts);
  const center = [(w + e) / 2, (s + n) / 2];
  // موضع واحد: يُوسَّع قليلاً ويمر بالملاءمة نفسها، فيقع في المنطقة الآمنة لا في وسط الشاشة تحت البطاقة
  const tiny = e - w < 0.6 && n - s < 0.6;
  if (tiny) maxZoom = Math.min(maxZoom, isNarrow() ? 4.2 : 4.6);
  const [W, S, E, N] = tiny ? [center[0] - 0.3, center[1] - 0.3, center[0] + 0.3, center[1] + 0.3] : [w, s, e, n];
  try {
    // الاتجاه صفر كما تضعه camTo؛ وإلا حُسبت الملاءمة لاتجاه الخطوة السابقة (الخطوات بلا مكان تدور قليلاً) فانزاحت الدبابيس
    const c = map.cameraForBounds([[W, S], [E, N]], { padding: capPadding(), maxZoom, bearing: 0 });
    if (c?.center && Number.isFinite(c.zoom)) return { center: c.center, zoom: Math.min(maxZoom, c.zoom) };
  } catch {}
  return { center, zoom: Math.min(maxZoom, isNarrow() ? 3 : 3.5) };
}
function camTo(target, ms, kind = "fly") {
  cine.cam = { target, kind, endAt: cine.clock + ms };
  issueCam(ms);
}
function issueCam(ms) {
  const { target, kind } = cine.cam;
  const o = { ...target, pitch: 0, bearing: target.bearing ?? 0, duration: camMs(ms), essential: true };
  if (kind === "fly") map.flyTo({ ...o, curve: 1.35 });
  else map.easeTo({ ...o, easing: (x) => x });
}
// بعد الوصول: اقتراب بطيء متصل حتى نهاية الخطوة، كحركة كاميرا الأفلام الوثائقية
// مدتها تُقرأ عند وقوعها، بعد أن عُرفت مدة الخطوة كلها
// اقتراب بطيء حتى نهاية الخطوة، حول مركز المنطقة الآمنة (بين بطاقة السنة والترجمة وبطاقة الشاهد) لا مركز الشاشة،
// فلا يدفع الاقترابُ الدبابيسَ تحت البطاقة أو الترجمة
function drift(from, dz, dBearing = 0) {
  cue(from, () => {
    const pad = capPadding(), cv = map.getCanvas();
    const W = cv.clientWidth, H = cv.clientHeight, k = 2 ** dz;
    const bx = (pad.left + W - pad.right) / 2, by = (pad.top + H - pad.bottom) / 2;
    // النقطة التي تصير مركز الشاشة بعد التكبير حين يبقى مركز المنطقة الآمنة ثابتاً
    let c = map.getCenter();
    try { c = map.unproject([bx + (W / 2 - bx) / k, by + (H / 2 - by) / k]); } catch {}
    camTo({ center: [c.lng, c.lat], zoom: map.getZoom() + dz, bearing: map.getBearing() + dBearing }, Math.max(300, cine.dur - from), "ease");
  });
}
const DRIFT_IN = 0.32;
// هامش أمان للملاءمة: cameraForBounds تقريبية على الكرة الأرضية (انحناؤها)، فقيس فيها تجاوز الدبوس الطرفي حدّ المنطقة الآمنة بنحو 30 بكسل
const FIT_MARGIN = 0.2;

// ---------- طبقات العرض ----------
const EMPTY = { type: "FeatureCollection", features: [] };
const fc = (features) => ({ type: "FeatureCollection", features });
const line = (coordinates, props = {}) => ({ type: "Feature", properties: props, geometry: { type: "LineString", coordinates } });
const SOURCES = ["cine-world", "cine-terr", "cine-terr-line", "cine-route", "cine-head"];
const CINE_LAYERS = ["cine-world", "cine-terr-fill", "cine-terr-glow", "cine-terr-line", "cine-route-done", "cine-route-glow", "cine-route-live", "cine-head"];
function arrowImage() {
  const s = 48, cv = document.createElement("canvas");
  cv.width = cv.height = s;
  const g = cv.getContext("2d");
  g.beginPath(); g.moveTo(s / 2, 4); g.lineTo(s - 8, s - 8); g.lineTo(s / 2, s - 17); g.lineTo(8, s - 8); g.closePath();
  g.fillStyle = "#ff3b30"; g.fill();
  g.lineWidth = 4; g.strokeStyle = "#ffffff"; g.stroke();
  return g.getImageData(0, 0, s, s);
}
function ensureCineLayers() {
  if (map.getSource("cine-route")) return;
  for (const s of SOURCES) map.addSource(s, { type: "geojson", data: EMPTY });
  if (!map.hasImage("cine-arrow")) map.addImage("cine-arrow", arrowImage(), { pixelRatio: 2 });
  const T = { duration: 0 };
  map.addLayer({ id: "cine-world", type: "line", source: "cine-world", layout: { "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 0.9, "line-opacity": 0, "line-opacity-transition": T } });
  map.addLayer({ id: "cine-terr-fill", type: "fill", source: "cine-terr", paint: { "fill-color": "#ffffff", "fill-opacity": 0, "fill-opacity-transition": T } });
  map.addLayer({ id: "cine-terr-glow", type: "line", source: "cine-terr-line", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#ffffff", "line-width": 9, "line-blur": 7, "line-opacity": 0.55 } });
  map.addLayer({ id: "cine-terr-line", type: "line", source: "cine-terr-line", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#ffffff", "line-width": 2.2 } });
  map.addLayer({ id: "cine-route-done", type: "line", source: "cine-route", filter: ["==", ["get", "s"], "done"], layout: { "line-cap": "round" }, paint: { "line-color": "#ffffff", "line-width": 1.6, "line-opacity": 0.6, "line-dasharray": [2, 2.2] } });
  map.addLayer({ id: "cine-route-glow", type: "line", source: "cine-route", filter: ["==", ["get", "s"], "live"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 8, "line-blur": 5, "line-opacity": 0.5 } });
  map.addLayer({ id: "cine-route-live", type: "line", source: "cine-route", filter: ["==", ["get", "s"], "live"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ff3b30", "line-width": 3.6 } });
  map.addLayer({ id: "cine-head", type: "symbol", source: "cine-head", layout: { "icon-image": "cine-arrow", "icon-size": 1, "icon-rotate": ["get", "b"], "icon-rotation-alignment": "map", "icon-allow-overlap": true, "icon-ignore-placement": true } });
}
function removeCineLayers() {
  for (const id of CINE_LAYERS) if (map.getLayer(id)) map.removeLayer(id);
  for (const s of SOURCES) if (map.getSource(s)) map.removeSource(s);
}
function raiseCineLayers() { for (const id of CINE_LAYERS) if (map.getLayer(id)) map.moveLayer(id); }
const setData = (src, data) => map.getSource(src)?.setData(data);

// ---------- المسارات: قوس الدائرة العظمى يرسم نفسه وفي رأسه سهم ----------
function greatCircle(a, b, n = 72) {
  const r = Math.PI / 180;
  const [l1, p1, l2, p2] = [a[0] * r, a[1] * r, b[0] * r, b[1] * r];
  const d = 2 * Math.asin(Math.sqrt(Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2));
  if (d < 1e-4) return [a, b];
  const out = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
    const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
    const z = A * Math.sin(p1) + B * Math.sin(p2);
    let lon = Math.atan2(y, x) / r;
    const prev = out[out.length - 1];
    if (prev) while (lon - prev[0] > 180) lon -= 360;
    if (prev) while (lon - prev[0] < -180) lon += 360;
    out.push([lon, Math.atan2(z, Math.sqrt(x * x + y * y)) / r]);
  }
  return out;
}
function bearing(a, b) {
  const r = Math.PI / 180;
  const y = Math.sin((b[0] - a[0]) * r) * Math.cos(b[1] * r);
  const x = Math.cos(a[1] * r) * Math.sin(b[1] * r) - Math.sin(a[1] * r) * Math.cos(b[1] * r) * Math.cos((b[0] - a[0]) * r);
  return Math.atan2(y, x) / r;
}
// يرسم المسارات المنتهية خطاً منقّطاً خافتاً، والحيّة بالأحمر حتى نسبة f من طولها، وسهماً في رأس كل حيّة
function drawRoutes(live = [], f = 1) {
  const feats = cine.routes.map((p) => line(p, { s: "done" }));
  const heads = [];
  for (const path of live) {
    const n = Math.max(2, Math.round(f * (path.length - 1)) + 1);
    const part = path.slice(0, n);
    feats.push(line(part, { s: "live" }));
    if (f < 1 || live.length) heads.push({ type: "Feature", properties: { b: bearing(part[part.length - 2], part[part.length - 1]) }, geometry: { type: "Point", coordinates: part[part.length - 1] } });
  }
  setData("cine-route", fc(feats));
  setData("cine-head", fc(heads));
}

// ---------- الكيان: حدّه يُرسم حيّاً ثم يُظلَّل ----------
function prepRings(rings) {
  return rings.map((r) => {
    const cum = [0];
    for (let i = 1; i < r.length; i++) cum.push(cum[i - 1] + Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]));
    return { r, cum, len: cum[cum.length - 1] };
  });
}
// كل حلقة تُرسم معاً بالنسبة نفسها من طولها، فتكتمل الأجزاء كلها في اللحظة نفسها
function partialRings(prep, f) {
  return prep.map(({ r, cum, len }) => {
    if (f >= 1) return r;
    const want = f * len;
    let i = 1;
    while (i < r.length - 1 && cum[i] < want) i++;
    const a = r[i - 1], b = r[i], k = cum[i] === cum[i - 1] ? 0 : clamp01((want - cum[i - 1]) / (cum[i] - cum[i - 1]));
    return [...r.slice(0, i), [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]];
  }).filter((p) => p.length > 1);
}
function setTerrColor(limit) {
  const c = limit ? "#ff3b30" : "#ffffff";
  for (const [id, prop] of [["cine-terr-fill", "fill-color"], ["cine-terr-glow", "line-color"], ["cine-terr-line", "line-color"]]) if (map.getLayer(id)) map.setPaintProperty(id, prop, c);
}
function clearTerr() {
  setData("cine-terr", EMPTY);
  setData("cine-terr-line", EMPTY);
  if (map.getLayer("cine-terr-fill")) map.setPaintProperty("cine-terr-fill", "fill-opacity", 0);
}

// ---------- علامات HTML: الدبوس والرادار، واسم الكيان، و✕ القيد ----------
// MapLibre تضع العلامة بخاصية transform على عنصرها، فالمحتوى وحركته في عنصر داخلي لا يمسّها
function addMarker(el, lngLat, anchor = "center", offset = [0, 0]) {
  const wrap = document.createElement("div");
  wrap.className = "cine-mk";
  wrap.appendChild(el);
  const m = new maplibregl.Marker({ element: wrap, anchor, offset }).setLngLat(lngLat).addTo(map);
  cine.markers.push(m);
  return m;
}
function clearMarkers() { for (const m of cine.markers) m.remove(); cine.markers = []; }
// sub: «موضع تمثيلي» حين تكون النقطة تمثيلاً لا تحديداً. الرادار على الدبوس «الساخن»: مكان الشاهد الذي يُقال الآن
function pinEl(name, radar, small = false, sub = "") {
  const el = document.createElement("div");
  el.className = `cine-pin${small ? " small" : ""}${radar ? " radar hot" : ""}`;
  el.innerHTML = (small ? "" : '<i class="sweep"></i><i class="dash"></i>') + '<i class="ring"></i><i class="ring"></i><b class="dot"></b>' +
    (name ? `<span class="cine-lbl">${escapeHtml(name)}${sub ? `<small>${escapeHtml(sub)}</small>` : ""}</span>` : "");
  return el;
}
// الظهور والنبض بالساعة لا بحركات CSS: يتوقفان مع الإيقاف، ويُسجَّلان إطاراً إطاراً كما يُعرضان
function animatePin(el, at) {
  const dot = el.querySelector(".dot"), lbl = el.querySelector(".cine-lbl"), rings = el.querySelectorAll(".ring");
  const sweep = el.querySelector(".sweep"), dash = el.querySelector(".dash");
  el.style.opacity = "0";
  up(at, at + 380, (f) => {
    el.style.opacity = String(Math.min(1, f * 3));
    dot.style.transform = `scale(${popScale(f)})`;
    if (lbl) { lbl.style.opacity = String(clamp01(f * 1.4)); lbl.style.setProperty("--dx", `${(1 - easeOut(f)) * 8}px`); }
  });
  up(at, 0, (_f, dt) => {
    rings.forEach((r, i) => {
      const ph = ((dt + i * 900) % 1800) / 1800;
      r.style.transform = `scale(${1 + ph * 3.4})`;
      r.style.opacity = String(0.9 * (1 - ph));
    });
    if (sweep) sweep.style.transform = `rotate(${(dt * 0.3) % 360}deg)`;
    if (dash) dash.style.transform = `rotate(${(-dt * 0.04) % 360}deg)`;
  }, { loop: true });
}
function crossEl() {
  const el = document.createElement("div");
  el.className = "cine-cross";
  el.setAttribute("aria-hidden", "true");
  return el;
}
function terrNameEl(name, limit) {
  const el = document.createElement("div");
  el.className = `cine-terr${limit ? " lim" : ""}`;
  el.textContent = name;
  return el;
}

// ---------- إخفاء طبقات الأطلس أثناء العرض وإعادتها كما كانت ----------
// الصورة الفضائية وحدها، وعليها حدود القصة وحدها
const hiddenGroups = () => Object.entries(LAYER_GROUPS).filter(([g]) => g !== "hillshade").flatMap(([, ids]) => ids);
const savedVis = new Map();
function hideAtlasLayers() {
  for (const id of hiddenGroups()) {
    if (!map.getLayer(id)) continue;
    const v = map.getLayoutProperty(id, "visibility") ?? "visible";
    if (!savedVis.has(id) || v !== "none") savedVis.set(id, v);
    map.setLayoutProperty(id, "visibility", "none");
  }
  raiseCineLayers();
}
function restoreAtlasLayers() {
  for (const [id, v] of savedVis) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", v);
  savedVis.clear();
}

// ---------- الترجمة: سطر واحد قصير يتبدّل بسرعة ----------
// ماذا يُقال وكم يبقى: من web/tour_plan.js (المرجع نفسه لتدقيق scripts/tour_audit.mjs)
const capEl = $c("cine-cap"), capBox = $c("cine-cap-box"), capSrc = $c("cine-cap-src");
function showChunk(c, at) {
  capEl.className = `cine-cap k-${c.kind}`;
  capBox.textContent = c.kind === "quote" ? `«${c.t}»` : c.t;
  capSrc.textContent = c.src ? c.src : "";
  capSrc.hidden = !c.src;
  up(at, at + 220, (f) => {
    const e = easeOut(f);
    capEl.style.opacity = String(0.4 + 0.6 * e);
    capEl.style.transform = `translate(-50%, ${(1 - e) * 10}px) scale(${0.96 + 0.04 * e})`;
  });
}
// onBeat: أول مقطع من كل فكرة، لتظهر بطاقة الشاهد ويُضاء دبوسه وصف لوحته معه
function scheduleText(st, start, onBeat) {
  const { chunks, textMs } = tourPlan.stepTimeline(st, isNarrow() ? 4 : 5);
  for (const c of chunks) {
    const at = start + c.at;
    cue(at, () => { showChunk(c, at); if (c.first) onBeat(c.b, at); });
  }
  return start + textMs;
}

// ---------- بطاقة الشاهد: الاقتباس بلغته، والمصدر كاملاً، والتحفظ؛ تُقرأ بالتوازي مع الترجمة ----------
const docEl = $c("cine-doc");
function docShow(card, at, center) {
  $c("cine-dq").textContent = card.quote ? `«${card.quote}»` : "";
  $c("cine-dq").hidden = !card.quote;
  $c("cine-ds").textContent = card.src ?? "";
  $c("cine-dh").textContent = card.hedge ? `تحفظ: ${card.hedge}` : "";
  docEl.classList.toggle("lim", !!card.limit);
  docEl.classList.toggle("center", !!center);
  docEl.hidden = false;
  up(at, at + 320, (f) => { const e = easeOut(f); docEl.style.opacity = String(e); docEl.style.setProperty("--dy", `${(1 - e) * 12}px`); });
}
function docHide() { docEl.hidden = true; }

// ---------- بطاقة السنة: عدّاد من سنة الخطوة السابقة، وسكان العالم في حقبتها ----------
const yearNum = (b) => (String(b) === "modern" ? MODERN_YEAR : Number(b));
const eraName = (st) => (st.title.includes("·") ? st.title.split("·").pop().trim() : "");
function popFor(border) {
  if (!popSeries) return null;
  const i = ERAS.findIndex((e) => e.id === eraOf(border).id);
  return popSeries[i] ?? null;
}
function showEra(st, at) {
  const el = $c("cine-era");
  const y = yearNum(st.border);
  const y0 = cine.prevYear ?? y;
  const pop = popFor(st.border);
  const p0 = cine.prevPop ?? pop?.n ?? 0;
  cine.prevYear = y;
  cine.prevPop = pop?.n ?? null;
  cue(at, () => {
    el.hidden = false;
    el.classList.toggle("lim", st.kind === "limits");
    $c("cine-en").textContent = eraName(st);
    $c("cine-ep").hidden = !pop;
  });
  up(at, at + 950, (f) => {
    const e = easeOut(f);
    const v = Math.round(y0 + (y - y0) * e) || 1;
    $c("cine-ey").textContent = yearLabel(v);
    el.style.opacity = String(Math.min(1, 0.35 + f * 2));
    if (pop) $c("cine-ep").textContent = `سكان العالم ${fmtBig(p0 + (pop.n - p0) * e)} · ${pop.src}`;
  });
}

// ---------- بطاقة الافتتاح والخاتمة ----------
const cardEl2 = $c("cine-card");
function cardShow(html, at) {
  cardEl2.innerHTML = html;
  cardEl2.hidden = false;
  cardEl2.classList.add("in");
  cardEl2.style.opacity = "0";
  up(at, at + 450, (f) => { cardEl2.style.opacity = String(easeOut(f)); });
}
function cardHide() {
  cardEl2.classList.remove("in");
  cardEl2.hidden = true;
}
function sunnaOf(journey) { return sunanData?.sunan?.find((x) => x.id === journey.sunna) ?? null; }
function introCardHtml(journey) {
  const sn = sunnaOf(journey);
  return (journey.hook ? `<p class="cc-hook">${escapeHtml(journey.hook)}</p>` : "") +
    `<p class="cc-kicker">رحلة</p><h2>${escapeHtml(journey.title.replace(/^رحلة:\s*/, ""))}</h2>` +
    (sn ? `<p class="cc-hyp">${escapeHtml(sn.hypothesis)}</p>` : "");
}
// العدّادان من ملف السنن نفسه: عدد الشواهد المؤيدة والمقيِّدة الموثّقة
function closingCard(journey, at) {
  const sn = sunnaOf(journey);
  if (!sn) return cardShow(`<p class="cc-kicker">خلاصة</p>`, at);
  const sup = sn.supporting.length, lim = sn.limiting.filter((x) => x.id).length;
  cardShow(`<p class="cc-kicker">خلاصة</p><p class="cc-hyp">${escapeHtml(sn.hypothesis)}</p>` +
    `<div class="cc-nums"><div class="cc-n sup"><b id="cc-sup">0</b><span>شاهد مؤيد</span></div><div class="cc-n lim"><b id="cc-lim">0</b><span>شاهد مقيِّد</span></div></div>` +
    `<p class="cc-note">السُّنّة فرضية تختبرها الشواهد، ولا قانون مؤكد.</p>`, at);
  up(at + 300, at + 1300, (f) => {
    const e = easeOut(f);
    $c("cc-sup").textContent = fmtInt(Math.round(sup * e));
    $c("cc-lim").textContent = fmtInt(Math.round(lim * e));
  });
}

// ---------- لوحة الاختبار الكمي: حكم كل نطاق، يظهر واحداً بعد آخر ----------
function verdictClass(v) { return /لا يؤيد/.test(v) ? "neg" : /^يؤيد/.test(v) ? "pos" : "mix"; }
function boardFocus(row) { [...$c("cine-board").querySelectorAll(".cb-r")].forEach((r, i) => r.classList.toggle("hot", i === row)); }
function showBoard(st, at) {
  const el = $c("cine-board");
  const rows = st.items.filter((it) => it.scope);
  if (!rows.length) return;
  cue(at, () => {
    el.innerHTML = `<p class="cb-k">الاختبار الكمي · ارتباط لا سببية</p>` + rows.map((it) => `<div class="cb-r ${verdictClass(it.verdict)}"><span>${escapeHtml(it.scope)}</span><b>${escapeHtml(it.verdict)}</b><small>${escapeHtml(it.text)}</small></div>`).join("");
    el.hidden = false;
    el.style.opacity = "0";
  });
  up(at, at + 350, (f) => { el.style.opacity = String(easeOut(f)); });
  rows.forEach((_, i) => up(at + 200 + i * 260, at + 560 + i * 260, (f) => {
    const r = el.children[i + 1];
    if (r) { r.style.opacity = String(f); r.style.transform = `translateY(${(1 - easeOut(f)) * 12}px)`; }
  }));
}

// ---------- الإيقاف المؤقت ----------
let idleTimer = null;
let overCtrl = false; // المؤشر فوق شريط التحكم: لا تُخفى الأزرار تحته
function wake() {
  cineEl.classList.remove("idle");
  clearTimeout(idleTimer);
  if (cine.on && cine.playing) idleTimer = setTimeout(() => {
    if (!cine.on || !cine.playing) return;
    // لا إخفاء والمؤشر أو التركيز على الأزرار، فيبقى النقر ممكناً
    if (overCtrl || cineEl.querySelector(".cine-ctrl, .cine-top")?.contains(document.activeElement) || cineEl.querySelector(".cine-top:focus-within, .cine-ctrl:focus-within")) return wake();
    cineEl.classList.add("idle");
  }, 2600);
}
for (const el of cineEl.querySelectorAll(".cine-ctrl, .cine-top")) {
  el.addEventListener("pointerenter", () => { overCtrl = true; wake(); });
  el.addEventListener("pointerleave", () => { overCtrl = false; wake(); });
}
// quiet: انتقال تلقائي بين الخطوات، فلا تُظهر الأزرار المخفية (تظهر بلمس الزائر وحده)
function setPlaying(p, ended = false, quiet = false) {
  if (!quiet) wake();
  const btn = cineEl.querySelector('[data-act="toggle"]');
  if (p && !cine.playing) {
    cine.playing = true;
    cine.last = performance.now();
    // الكاميرا تُكمل حركتها بما بقي من مدتها
    if (cine.cam && cine.clock < cine.cam.endAt) issueCam(cine.cam.endAt - cine.clock);
  } else if (!p && cine.playing) {
    cine.playing = false;
    map.stop();
  }
  btn.textContent = ended ? "↺" : cine.playing ? "❚❚" : "▶";
  btn.setAttribute("aria-label", ended ? "إعادة الرحلة" : cine.playing ? "إيقاف مؤقت" : "تشغيل");
  btn.dataset.ended = ended ? "1" : "";
  cineEl.classList.toggle("paused", !cine.playing);
}
function renderBars(total, index) {
  const bars = $c("cine-bars");
  if (bars.children.length !== total) bars.innerHTML = Array.from({ length: total }, () => '<span><i></i></span>').join("");
  [...bars.children].forEach((b, i) => { b.firstChild.style.width = i < index ? "100%" : "0%"; b.classList.toggle("on", i === index); });
}

// ---------- عالم السنة: حدود كل الكيانات خافتة، تُحمَّل مرة لكل سنة ----------
const worlds = new Map();
function loadWorld(key) {
  if (!worlds.has(key)) worlds.set(key, getJson(`data/journeys/packs/world_${key}.json`).catch(() => null));
  return worlds.get(key);
}
let worldShown = null, worldOpacity = 0;
function fadeWorld(at, to, ms = 600) {
  const from = worldOpacity;
  if (from === to) return;
  up(at, at + ms, (f) => { worldOpacity = from + (to - from) * f; if (map.getLayer("cine-world")) map.setPaintProperty("cine-world", "line-opacity", worldOpacity); });
}
const WORLD_OPACITY = 0.42;
function showWorld(key, at) {
  if (worldShown === key && worldOpacity > 0) return fadeWorld(at, WORLD_OPACITY);
  // سنة أخرى: يُبدَّل العالم ثم يظهر من الصفر
  cue(at, async () => {
    const w = await loadWorld(key);
    if (!w || !cine.on) return;
    worldShown = key;
    setData("cine-world", fc(w.rings.map((r) => line(r))));
  });
  up(at, at + 1000, (f) => { worldOpacity = WORLD_OPACITY * easeOut(f); if (map.getLayer("cine-world")) map.setPaintProperty("cine-world", "line-opacity", worldOpacity); });
}

// ---------- مشهد الخطوة ----------
const centroid = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
const overview = () => targetFor(cine.allAnchors, 3.6);
function runStep(intro = 0) {
  const { journey, index } = journeyState;
  const st = journey.steps[index];
  const total = journey.steps.length;
  const pk = cine.pack?.steps?.[index] ?? { places: [], terr: null };
  cine.token++;
  map.stop();
  cine.clock = 0;
  cine.last = performance.now();
  cine.cues = [];
  cine.ups = [];
  cine.cam = null;
  cine.stepDone = false;
  clearMarkers();
  clearTerr();
  cardHide();
  $c("cine-board").hidden = true;
  $c("cine-era").hidden = true;
  docHide();
  capBox.textContent = "";
  capSrc.hidden = true;

  $c("cine-jt").textContent = journey.title.replace(/^رحلة:\s*/, "");
  $c("cine-st").textContent = st.title;
  renderBars(total, index);
  cineEl.querySelector('[data-act="prev"]').disabled = index === 0;
  cineEl.querySelector('[data-act="next"]').disabled = index === total - 1;
  $c("cine-sr").textContent = `${st.title}. ${st.frame}`;

  const I = intro; // بطاقة الافتتاح تسبق الخطوة الأولى، والكاميرا تبدأ تحتها
  if (I) { cardShow(introCardHtml(journey), 0); cue(I, cardHide); }
  const pts = pk.places.map((p) => p.c);
  const isLimit = st.kind === "limits";
  const hasPlace = pts.length > 0 && (st.kind === "evidence" || isLimit);
  const pins = []; // [عنصر الدبوس، أرقام شواهده]
  let visualEnd = I + 2600;
  // عالم السنة يبقى خافتاً حتى خطوة لها مكان، فيتلاشى أمام حدود القصة
  if (!pk.world) fadeWorld(I, 0);

  if (hasPlace) {
    // الإطار: الأماكن والكيان معاً، ما لم يعبر الكيان خط الطول 180 (فيُكتفى بالأماكن)
    const ring = pk.terr ? pk.terr.rings.flat() : [];
    const span = ring.length ? bboxOf(ring) : null;
    // وعلى الجوال الأماكن وحدها: المنطقة الآمنة ضيقة، والكيان الكبير (كالأيوبيين من الشام إلى اليمن) يدفع الدبابيس تحت البطاقة
    const frame = !isNarrow() && span && span[2] - span[0] < 160 ? [...pts, ...ring] : pts;
    // الملاءمة تحسب حساب الاقتراب اللاحق، فتبقى الأماكن داخل المنطقة الآمنة حتى آخر الخطوة
    const target = targetFor(frame, 5.2);
    target.zoom -= DRIFT_IN + FIT_MARGIN;
    cue(I, () => camTo(target, CAM));
    drift(I + CAM + 50, DRIFT_IN);
    // المسار من الشاهد السابق، يرسم نفسه أثناء الطيران
    const anchor = centroid(pts);
    if (cine.prevAnchor && !isLimit) {
      const path = greatCircle(cine.prevAnchor, anchor);
      if (path.length > 2) {
        up(I + 150, I + 1450, (f) => drawRoutes([path], easeInOut(f)));
        cue(I + 1500, () => { cine.routes.push(path); drawRoutes(); });
      }
    }
    if (!isLimit) {
      if (!cine.anchors.some((a) => a[0] === anchor[0] && a[1] === anchor[1])) cine.anchors.push(anchor);
      cine.prevAnchor = anchor;
    }
    showEra(st, I);
    // حدّ الكيان: خط مضيء يُرسم، ثم تظليل خفيف، ثم اسمه كبيراً
    if (pk.terr?.rings?.length) {
      const prep = prepRings(pk.terr.rings);
      const t0 = I + 1250;
      cue(t0, () => { setTerrColor(isLimit); setData("cine-terr", fc(pk.terr.rings.map((r) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [r] } })))); });
      up(t0, t0 + 1200, (f) => setData("cine-terr-line", fc(partialRings(prep, easeInOut(f)).map((p) => line(p)))));
      up(t0 + 1100, t0 + 1700, (f) => map.setPaintProperty("cine-terr-fill", "fill-opacity", (isLimit ? 0.2 : 0.13) * f));
      if (pk.terr.name) {
        cue(t0 + 1000, () => {
          const el = terrNameEl(pk.terr.name, isLimit);
          // إن وقع الاسم على دبوس أو تسميته نُزّل تحته، فلا يتراكب الاسمان
          let dy = 0;
          try {
            const q = map.project(pk.terr.lp);
            for (const p of pk.places) { const r = map.project(p.c); if (Math.abs(r.x - q.x) < 140 && Math.abs(r.y - q.y - dy) < 34) dy = r.y - q.y + 40; }
          } catch {}
          addMarker(el, pk.terr.lp, "center", [0, dy]);
          el.style.opacity = "0";
          up(t0 + 1000, t0 + 1600, (f) => { el.style.opacity = String(f); el.style.letterSpacing = `${(1 - easeOut(f)) * 6}px`; });
        });
      }
      visualEnd = Math.max(visualEnd, t0 + 1800);
    }
    // الدبابيس تسقط واحداً بعد آخر، والرادار على مكان الشاهد الذي يُقال؛ وعلى أماكن القيد ✕
    pk.places.forEach((p, i) => {
      const at = I + 1500 + i * 220;
      cue(at, () => {
        const pin = pinEl(p.n, i === 0, false, p.rep ? "موضع تمثيلي" : "");
        pins.push([pin, p.k ?? []]);
        addMarker(pin, p.c);
        // التسمية في الجهة الأوسع من الشاشة، فلا تُقصّ عند الحافة
        try { if (map.project(p.c).x > window.innerWidth / 2) pin.classList.add("flip"); } catch {}
        animatePin(pin, at);
        if (isLimit) {
          pin.classList.add("beside-cross");
          const x = crossEl();
          addMarker(x, p.c);
          up(at + 150, at + 550, (f) => { x.style.transform = `scale(${popScale(f)})`; x.style.opacity = String(Math.min(1, f * 3)); });
        }
      });
      visualEnd = Math.max(visualEnd, at + 600);
    });
  } else if (st.kind === "end") {
    // الخاتمة: شبكة المسارات كلها تُضاء معاً فوق أماكن الرحلة، ثم بطاقة بعدّادَي الشواهد
    cue(I, () => camTo(overview(), CAM));
    const paths = cine.routes.slice();
    cine.routes = [];
    up(I + 300, I + 1600, (f) => drawRoutes(paths, easeInOut(f)));
    cue(I + 1650, () => { cine.routes = paths; drawRoutes(); });
    cine.anchors.forEach((a, i) => {
      const at = I + 400 + i * 120;
      cue(at, () => { const pin = pinEl("", false, true); addMarker(pin, a); animatePin(pin, at); });
    });
    closingCard(journey, I + 1900);
    visualEnd = I + 1900 + 5200;
  } else {
    // خطوة بلا مكان: لا يُخترع للشاهد مكان. الكرة تدور ببطء، وعليها عالم سنة الحدود خافتاً («متى» لا «أين»)،
    // والشاهد نفسه في بطاقة وسط الشاشة
    const target = overview();
    cue(0, () => camTo(target, Math.max(CAM, I)));
    drift(Math.max(CAM, I) + 50, -0.2, 8);
    if (pk.world) showWorld(pk.world, I + 200);
    if (st.kind === "evidence" || isLimit) showEra(st, I);
    if (st.kind === "quant") { showBoard(st, I + 600); visualEnd = I + 600 + 1200 + 260 * st.items.length; }
  }

  // الترجمة تبدأ مع الخطوة نفسها. وأول مقطع من كل فكرة يُظهر بطاقة شاهدها، ويُضيء دبوسه، أو صف لوحته
  const placeless = !hasPlace;
  const subEnd = scheduleText(st, I, (beat, at) => {
    if (beat.card) docShow(beat.card, at, placeless);
    else if (beat.kind !== "note") docHide();
    if (beat.claim != null && pins.length) {
      const hot = pins.filter(([, k]) => k.includes(beat.claim));
      if (hot.length) for (const [el, k] of pins) el.classList.toggle("hot", k.includes(beat.claim));
    }
    if (beat.row != null) boardFocus(beat.row);
  });
  cine.dur = Math.max(visualEnd, subEnd + 650, I + 3400);
  // الحدث الأول يقع فوراً (الترجمة الأولى وبطاقة الافتتاح)، لا في الإطار التالي
  advance();
  setPlaying(cine.playing, false, true);
  if (!cine.raf) cine.raf = requestAnimationFrame(loop);
}
// تصدير الخطوة صورةً عمودية 9:16: لقطة الخريطة كما هي لحظة الرسم، وتحتها نص الخطوة وشاهدها وإسناده.
// كل نص مكتوب هنا يأتي من الرحلة أو الادعاء نفسه، ولا يُضاف شيء من خارجهما.
// تصدير الخطوة صورة 9:16. المساحة السفلية والعلوية تغطيها واجهات المنصات الاجتماعية، فالنص في المنطقة الآمنة، والإسناد فوقها.
// القياسات تُحسب أولاً، فإن امتلأت الكتلة النصية تُصغَّر الخطوط بنسب متدرجة بدل أن تتجاوز الإسناد.
const EXPORT = { W: 1080, H: 1920, textTop: 1000, textBottom: 1540, footBottom: 1660, maxW: 920 };
const EXPORT_FONTS = ["600 38px 'IBM Plex Sans Arabic'", "700 64px 'Noto Kufi Arabic'", "500 44px 'IBM Plex Sans Arabic'"];
async function exportStepImage() {
  if (!journeyState) return;
  const { journey, index } = journeyState;
  const st = journey.steps[index];
  const { W, H } = EXPORT;
  // الخطوط تُحمَّل قبل الرسم، وإلا رسم الكانفس بخط احتياطي
  await Promise.all(EXPORT_FONTS.map((f) => document.fonts?.load(f).catch(() => {})));
  const snap = await new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), 2000);
    map.once("render", () => {
      clearTimeout(t);
      try { resolve(map.getCanvas()); } catch { resolve(null); }
    });
    map.triggerRepaint();
  });
  const out = document.createElement("canvas");
  out.width = W; out.height = H;
  const ctx = out.getContext("2d");
  ctx.fillStyle = "#070a12";
  ctx.fillRect(0, 0, W, H);
  if (snap) {
    // الخريطة تملأ الجزء العلوي بنسبتها، مع اقتصاص من الوسط
    const mh = Math.round(H * 0.55); // الخريطة تملأ النصف العلوي، والاقتصاص من الجانبين يبقي المحور المركزي
    const sw = snap.width, sh = snap.height;
    const scale = Math.max(W / sw, mh / sh);
    const dw = sw * scale, dh = sh * scale;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, mh); ctx.clip();
    ctx.drawImage(snap, (W - dw) / 2, (mh - dh) / 2, dw, dh);
    ctx.restore();
    // حافة الخريطة السفلى تذوب في الخلفية، فلا تنقطع بخط أفقي حاد
    const fade = ctx.createLinearGradient(0, mh - 260, 0, mh);
    fade.addColorStop(0, "rgba(7,10,18,0)");
    fade.addColorStop(1, "rgba(7,10,18,1)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, mh - 260, W, 260);
  }
  // تدرّج نحو النص
  const grad = ctx.createLinearGradient(0, 780, 0, H);
  grad.addColorStop(0, "rgba(7,10,18,0)");
  grad.addColorStop(0.35, "rgba(7,10,18,0.92)");
  grad.addColorStop(1, "rgba(7,10,18,1)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 780, W, H - 780);
  ctx.direction = "rtl";
  ctx.textAlign = "right";

  const claim = st.items.find((it) => it.statement);
  const plain = journey.title.replace(/^رحلة:\s*/, "");
  const blocks = [
    { font: (k) => `600 ${k}px 'IBM Plex Sans Arabic', 'Noto Sans Arabic', sans-serif`, px: 38, lh: 50, color: "#2ed3b7", text: `${plain} · ${(index + 1).toLocaleString("ar")} من ${journey.steps.length.toLocaleString("ar")}`, gap: 0 },
    { font: (k) => `700 ${k}px 'Noto Kufi Arabic', 'IBM Plex Sans Arabic', sans-serif`, px: 64, lh: 80, color: "#ffffff", text: st.title, gap: 22 },
    { font: (k) => `500 ${k}px 'IBM Plex Sans Arabic', 'Noto Sans Arabic', sans-serif`, px: 44, lh: 62, color: "rgba(255,255,255,0.92)", text: st.frame, gap: 30 },
  ];
  if (claim) {
    blocks.push({ font: (k) => `400 ${k}px 'Amiri', Georgia, serif`, px: 40, lh: 58, color: "rgba(255,255,255,0.88)", text: `«${claim.quote}»`, gap: 36 });
    blocks.push({ font: (k) => `500 ${k}px 'IBM Plex Sans Arabic', 'Noto Sans Arabic', sans-serif`, px: 34, lh: 48, color: "rgba(233,180,76,0.95)", text: `— ${claim.attributed_to}`, gap: 14 });
    if (claim.hedge) blocks.push({ font: (k) => `500 ${k}px 'IBM Plex Sans Arabic', 'Noto Sans Arabic', sans-serif`, px: 30, lh: 44, color: "rgba(255,255,255,0.7)", text: `تحفظ: ${claim.hedge}`, gap: 12 });
  }
  // يرسم الكتل من موضع البداية بمقياس معيّن، أو يقيس فقط إن لم يُرسم
  const place = (k, draw, y0 = EXPORT.textTop) => {
    let y = y0;
    for (const b of blocks) {
      const px = Math.round(b.px * k);
      const lh = Math.round(b.lh * k);
      ctx.font = b.font(px);
      const lines = linesOf(ctx, b.text, EXPORT.maxW);
      y += b.gap * k;
      if (draw) { ctx.fillStyle = b.color; lines.forEach((ln, i) => ctx.fillText(ln, W - 80, y + i * lh)); }
      y += lines.length * lh;
    }
    return y;
  };
  // الكتلة مرتبطة بالأسفل، فتقف فوق الإسناد مباشرة، ولا تُترك فراغاً تحت الخريطة
  let k = 1;
  for (const cand of [1, 0.92, 0.84, 0.76, 0.68]) { k = cand; if (place(cand, false) <= EXPORT.textBottom) break; }
  const height = place(k, false) - EXPORT.textTop;
  place(k, true, Math.max(EXPORT.textTop, EXPORT.textBottom - height));

  // الإسناد في المنطقة الآمنة فوق حافة المنصة: المصدر وقيد التقنية
  ctx.font = "500 28px 'IBM Plex Sans Arabic', 'Noto Sans Arabic', sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  const foot = "الأطلس الشامل · الشواهد موثّقة بنصوصها، والسُّنن فرضيات تختبرها الشواهد";
  const footLines = linesOf(ctx, foot, EXPORT.maxW);
  footLines.forEach((ln, i) => ctx.fillText(ln, W - 80, EXPORT.footBottom - (footLines.length - 1 - i) * 40));

  const url = out.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = `atlas-${journey.id}-${index + 1}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // أثر ظاهر بعد الضغط: التنزيل على الجوال لا يُرى
  const btn = document.querySelector('.cine-btn[data-act="export"]');
  if (btn) { btn.textContent = "نُزّلت الصورة ✓"; clearTimeout(btn._t); btn._t = setTimeout(() => { btn.textContent = "صورة"; }, 2600); }
}
// يقسم النص إلى أسطر على عرض محدد دون رسم، ليُقاس الارتفاع قبل الرسم
function linesOf(ctx, text, maxW) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}
function go(delta) {
  if (!journeyState) return;
  const next = journeyState.index + delta;
  if (next < 0 || next >= journeyState.journey.steps.length) return;
  // الرجوع يعيد ما رُسم قبل الخطوة المقصودة، فلا يبقى مسار لم يُشاهَد بعد
  if (delta < 0) rebuildUpTo(next);
  journeyState.index = next;
  // التنقّل يُشغّل الخطوة كما في القصص المصوّرة: من ضغط «التالي» يريد أن يرى المشهد لا كاميرا بلا دبابيس
  if (window.CINE_AUTOPLAY !== false) cine.playing = true;
  runStep();
}
window.cinemaGo = (d) => (cine.on ? go(d) : null); // للاختبارات وللتصوير الآلي

// المسارات والمراسي والسنة السابقة كما تكون عند الوصول إلى الخطوة index من أول الرحلة
function rebuildUpTo(index) {
  cine.routes = [];
  cine.anchors = [];
  cine.prevAnchor = null;
  cine.prevYear = null;
  cine.prevPop = null;
  const steps = journeyState.journey.steps;
  for (let i = 0; i < index; i++) {
    const st = steps[i], pts = (cine.pack?.steps?.[i]?.places ?? []).map((p) => p.c);
    if (st.kind === "evidence" || st.kind === "limits") { cine.prevYear = yearNum(st.border); cine.prevPop = popFor(st.border)?.n ?? null; }
    if (st.kind !== "evidence" || !pts.length) continue;
    const a = centroid(pts);
    if (cine.prevAnchor) cine.routes.push(greatCircle(cine.prevAnchor, a));
    if (!cine.anchors.some((x) => x[0] === a[0] && x[1] === a[1])) cine.anchors.push(a);
    cine.prevAnchor = a;
  }
  drawRoutes();
}

// ---------- الدخول والخروج ----------
async function loadPack(id) {
  try { return await getJson(`data/journeys/packs/${id}.json`); } catch { return null; }
}
async function cinemaStart() {
  if (!journeyState) return;
  setCinemaPref("cinema");
  const id = journeyState.journey.id;
  cine.on = true;
  journeyBox.hidden = true;
  document.body.classList.add("cinema");
  cineEl.hidden = false;
  if (claimPoints) showClaimPoints(false);
  // صور الأقمار الصناعية أساساً للعرض إن كانت متاحة، ويعود الأساس الذي اختاره الزائر بعده
  if (basemap.mode !== "satellite" && !sat.stopped && map.getLayer("satellite")) { cine.savedBase = basemap.mode; applyBasemap("satellite"); }
  cine.savedPadding = map.getPadding();
  map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
  ensureCineLayers();
  hideAtlasLayers();
  // CINE_AUTOPLAY = false في الاختبار وحده: يبدأ العرض موقوفاً ولا يتقدّم وحده، فيُعدّ كل «التالي» خطوةً واحدة
  cine.playing = window.CINE_AUTOPLAY !== false;
  map.dragPan.disable(); // الإيماءة تتقدّم في الفيلم، والسحب يتعارض معها فيُوقف الكاميرا
  const [pack] = await Promise.all([loadPack(id), popSeries ? null : loadPopSeries()]);
  if (!cine.on || journeyState?.journey.id !== id) return;
  cine.pack = pack;
  // عوالم السنوات تُجلب مسبقاً، فلا تنتظرها الخطوة
  for (const s of pack?.steps ?? []) if (s.world) loadWorld(s.world);
  cine.allAnchors = (pack?.steps ?? []).filter((s, i) => journeyState.journey.steps[i]?.kind === "evidence" && s.places.length).map((s) => centroid(s.places.map((p) => p.c)));
  rebuildUpTo(journeyState.index);
  // بطاقة الافتتاح قبل الخطوة الأولى، والكاميرا تتحرك تحتها
  runStep(journeyState.index === 0 ? (window.CINE_INTRO_MS ?? 2600) : 0); // المهلة قابلة للتعديل في الاختبار فقط
}

function cinemaStop() {
  if (!cine.on) return;
  cine.on = false;
  cine.token++;
  cancelAnimationFrame(cine.raf);
  cine.raf = 0;
  cine.cues = [];
  cine.ups = [];
  cine.cam = null;
  map.stop();
  clearMarkers();
  removeCineLayers();
  worldShown = null;
  worldOpacity = 0;
  restoreAtlasLayers();
  cardHide();
  cineEl.classList.remove("idle");
  clearTimeout(idleTimer);
  map.dragPan.enable();
  if (cine.savedPadding) map.setPadding(cine.savedPadding);
  if (cine.savedBase) { applyBasemap(cine.savedBase); cine.savedBase = null; }
  // الأطلس يعود إلى سنة الخطوة التي انتهى عندها العرض (لم تُحمَّل حدودها أثناءه)
  if (journeyState) loadBorders(journeyState.journey.steps[journeyState.index].border);
  cineEl.hidden = true;
  document.body.classList.remove("cinema");
}

// إلى وضع القراءة: صندوق الرحلة بالاقتباسات والتحفظات على الخطوة نفسها
function toReading() {
  setCinemaPref("read");
  cinemaStop();
  journeyBox.hidden = false;
  showJourneyStep();
}

function restart() {
  journeyState.index = 0;
  rebuildUpTo(0);
  cine.playing = true;
  runStep();
}

cineEl.addEventListener("click", (e) => {
  const act = e.target.closest("button")?.dataset.act;
  if (!act || !journeyState) return;
  if (act === "exit") return endJourney();
  if (act === "read") return toReading();
  if (act === "export") return exportStepImage();
  if (act === "next") return go(1);
  if (act === "prev") return go(-1);
  if (act === "toggle") {
    if (e.target.closest("button").dataset.ended) return restart();
    setPlaying(!cine.playing);
  }
});

document.addEventListener("keydown", (e) => {
  if (!cine.on || e.target.closest("input, select, textarea")) return;
  wake(); // لوحة المفاتيح تُظهر الأزرار المخفية، فلا يقع التركيز على زر غير مرئي
  if (e.key === "Escape") { e.preventDefault(); return endJourney(); }
  // المسافة على زر مركَّز تضغطه المتصفح نفسه، فلا تُعاد هنا
  if (e.key === " " && !e.target.closest("button")) { e.preventDefault(); return setPlaying(!cine.playing); }
  if (e.key === "ArrowLeft") { e.preventDefault(); return go(1); }
  if (e.key === "ArrowRight") { e.preventDefault(); return go(-1); }
});

// الإيماءات: سحب أفقي يتقدّم (يميناً للسابق ويساراً للتالي، كاتجاه القراءة)، ونقرة على الشاشة تُوقف وتُشغّل
let swipe = null;
// تحريك الفأرة يُظهر الأزرار كما في مشغلات الفيديو، فيصير النقر عليها ممكناً من أول مرة
document.addEventListener("pointermove", (e) => { if (cine.on && e.pointerType === "mouse") wake(); }, { capture: true, passive: true }); // التقاط قبل الخريطة التي قد توقف انتشار الحدث
cineEl.addEventListener("focusin", () => { if (cine.on) wake(); });
document.addEventListener("pointerdown", (e) => {
  if (!cine.on) return;
  wake();
  swipe = { x: e.clientX, y: e.clientY, t: performance.now(), target: e.target };
});
document.addEventListener("pointerup", (e) => {
  if (!cine.on || !swipe) return;
  const s0 = swipe;
  swipe = null;
  if (s0.target.closest?.("button, input, select, a")) return; // أزرار التحكم تعمل وحدها
  const dx = e.clientX - s0.x, dy = e.clientY - s0.y, dt = performance.now() - s0.t;
  if (Math.abs(dx) > 50 && Math.abs(dx) > 1.6 * Math.abs(dy)) go(dx < 0 ? 1 : -1);
  else if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && dt < 350) setPlaying(!cine.playing);
});

window.cinemaStart = cinemaStart;
window.cinemaStop = cinemaStop;
window.cinemaPreferred = cinemaPreferred;
})();
