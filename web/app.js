// الأطلس الشامل: الواجهة.
// الطبقات: خريطة أساس (Natural Earth)، مواقع الحقب (Pleiades)، السكان، أماكن الادعاءات، والسنن.

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const isNarrow = () => window.innerWidth < 600;
// اللوحة على يمين الشاشة (أو شريط مطويّ أعلاها على الجوال)، وشريط الزمن أسفلها، فتوضع النقاط في المساحة الحرة بينهما.
// شريط الزمن عائم فوق الحافة بهامش (12 بكسل)، فيُحجز ارتفاعه وهامشه معاً
const timebarHeight = () => { const t = document.getElementById("timebar"); return t?.offsetHeight ? t.offsetHeight + 12 : 0; };
// حشوة الخريطة نفسها (viewPadding أدناه) تحجز مكان اللوحة وشريط الزمن، وMapLibre تضيفها إلى حشوة كل تقريب،
// فيكفي هنا هامش حول المعالم
const fitPadding = () => (isNarrow() ? { top: 30, bottom: 30, left: 30, right: 30 } : { top: 40, bottom: 40, left: 40, right: 40 });
// الافتتاحية: الكرة تبدأ بعيدة ثم تقترب، إلا لمن طلب من نظامه تقليل الحركة
const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
// مدتا الكاميرا: سريعة لما يفعله القارئ بنفسه (بحث، بطاقة، منطقة) فيحسّ بالاستجابة، وسينمائية للرحلات والعرض الشامل.
// وتبقى صفراً مع تقليل الحركة.
const CAM_FAST = 750, CAM_REGION = 1000, CAM_CINEMA = 1800;
// منظر مشارَك بكاميرا (p) يضبط الكاميرا بنفسه، فلا تتحرك الكاميرا لمنطقة أو سُنّة يطبّقها الرابط معه
const camLock = { on: false };
const camMs = (ms) => (reduceMotion ? 0 : ms);
// حالة دوران الخمول (المنطق في «حركة الكرة» أدناه)، معرَّفة هنا لأن معالجات الخريطة تقرؤها
const idleSpin = { on: !reduceMotion, timer: 0, raf: 0, started: 0, last: 0 };
try { if (localStorage.getItem("atlas-spin") === "off") idleSpin.on = false; } catch {}
// المنظر الأول: الكرة كاملة في المساحة الظاهرة فوق شريط الزمن وبجوار اللوحة، بميل خفيف، فلا تنزل تحت الشريط.
// التقريب يُحسب من المساحة نفسها: قطر الكرة نحو 512×2^z÷π بكسل، فيُختار z يجعله نحو 88% من الضلع الأقصر
function globeFitZoom() {
  let p = { top: 0, bottom: 0, left: 0, right: 0 };
  try { p = viewPadding(); } catch {} // قبل تعريف عناصر اللوحة (أول تحميل) تُحسب على الشاشة كلها
  const side = Math.min(window.innerWidth - p.left - p.right, window.innerHeight - p.top - p.bottom);
  return Math.max(0.6, Math.min(2.6, Math.log2((Math.PI * side * 0.88) / 512)));
}
const firstView = () => ({ center: [35, 26], zoom: globeFitZoom(), pitch: 8, bearing: 0 });

// ---------- طريقة العرض: مبسّط أو باحث ----------
const modeButtons = document.querySelectorAll(".mode button");
function setMode(mode) {
  document.body.dataset.mode = mode;
  for (const b of modeButtons) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
  try { localStorage.setItem("atlas-mode", mode); } catch {}
}
for (const b of modeButtons) b.addEventListener("click", () => setMode(b.dataset.mode));
try { const saved = localStorage.getItem("atlas-mode"); if (saved === "research" || saved === "simple") setMode(saved); } catch {}

// ---------- الخريطة وطبقات الأساس ----------
// تُطلب بلاطات الارتفاع عبر بروتوكول dem0 الذي يرفع ما تحت مستوى البحر إلى مستواه (انظر أدناه)
// النسخة المنشورة صفحةً على claude.ai لا تصل إلى أي مضيف خارجي، فتأتي ببلاطات محزومة يعرّفها tilepacks.js
// (scripts/build_artifact_bundle.mjs): ملف ثنائي لكل مستوى تقريب وفهرس بإزاحات بلاطاته. وبغيرها تُجلب البلاطات من الشبكة.
const PACKS = window.TILE_PACKS ?? null;
// الحزمة نص بترميز base64 لأن منصة النشر لا تقدّم الملفات الثنائية العامة. لكل مستوى فهرس (x/y ← [قطعة، إزاحة، طول])
// وقطع لا تتجاوز حدّ الملف. المستويات العميقة محزومة لإقليم العالم القديم فقط، وما خارجه يُشتق من أقرب سلف محزوم.
function base64Buffer(text) {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}
const packCache = new Map();
const packFetch = (file, read) => { if (!packCache.has(file)) packCache.set(file, fetch(file).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return read(r); })); return packCache.get(file); };
async function packTile(layer, z, x, y) {
  const lvl = PACKS?.[layer]?.files?.[z];
  if (!lvl) return null;
  const entry = (await packFetch(lvl.index, (r) => r.json()))[`${x}/${y}`];
  if (!entry) return null;
  const buf = await packFetch(lvl.chunks[entry[0]], (r) => r.text().then(base64Buffer));
  return buf.slice(entry[1], entry[1] + entry[2]);
}
// أقرب بلاطة محزومة: البلاطة نفسها أو أحد أسلافها، ومعها فرق المستوى لاقتطاع موضعها منه
async function packOrAncestor(layer, z, x, y) {
  for (let dz = 0; dz <= z; dz++) {
    const buf = await packTile(layer, z - dz, x >> dz, y >> dz);
    if (buf) return { buf, dz };
  }
  throw new Error(`لا بلاطة محزومة: ${layer}/${z}/${x}/${y}`);
}
const tileBitmap = (buf) => createImageBitmap(new Blob([buf]), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
// صورة: يُقتطع موضع البلاطة من سلفها ويُكبَّر بتنعيم
maplibregl.addProtocol("pack", async (params) => {
  const [layer, z, x, y] = params.url.slice("pack://".length).split("/").map((v, i) => (i ? Number(v) : v));
  const { buf, dz } = await packOrAncestor(layer, z, x, y);
  if (!dz) return { data: buf };
  const n = 1 << dz, size = 256 / n;
  const canvas = new OffscreenCanvas(256, 256);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(await tileBitmap(buf), (x % n) * size, (y % n) * size, size, size, 0, 0, 256, 256);
  return { data: await (await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 })).arrayBuffer() };
});
const DEM_TILES = PACKS?.dem ? "dem0://pack/dem/{z}/{x}/{y}" : "dem0://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
// بيانات الارتفاع تشمل أعماق البحار، فتبدو البحار خنادق غائرة بعد التضخيم، وترسم الظلالُ قاعَها خطوطاً فوق الماء.
// لذلك يُرفع كل ما تحت الصفر إلى الصفر قبل أن تستعمله الخريطة، فيستوي سطح البحر.
// الثمن: اليابسة تحت مستوى البحر (البحر الميت، ووادي الأردن، ومنخفض القطارة) تُعرض عند مستواه.
// ترميز terrarium: الارتفاع = أحمر×256 + أخضر + أزرق/256 − 32768. والبلاطة المشتقة من سلف تُكبَّر بالاستيفاء في الارتفاع نفسه
// لا في الألوان، لأن خلط قنوات الترميز يعطي ارتفاعات خاطئة.
maplibregl.addProtocol("dem0", async (params, abortController) => {
  let buf, dz = 0, x = 0, y = 0;
  if (params.url.startsWith("dem0://pack/")) {
    let z;
    [, z, x, y] = params.url.slice("dem0://pack/".length).split("/").map((v, i) => (i ? Number(v) : v));
    ({ buf, dz } = await packOrAncestor("dem", z, x, y));
  } else {
    const res = await fetch(params.url.replace("dem0://", "https://"), { signal: abortController.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    buf = await res.arrayBuffer();
  }
  const bmp = await tileBitmap(buf);
  const canvas = new OffscreenCanvas(256, 256);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, 256, 256);
  const src = ctx.getImageData(0, 0, 256, 256);
  const s = src.data;
  // البلاطة بدقتها: يكفي رفع ما تحت الصفر إلى الصفر في مكانه (السالب كل ما أحمره دون 128، والصفر 128، 0، 0)
  if (!dz) {
    for (let i = 0; i < s.length; i += 4) if (s[i] < 128) { s[i] = 128; s[i + 1] = 0; s[i + 2] = 0; }
    ctx.putImageData(src, 0, 0);
    return { data: await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer() };
  }
  // المشتقة من سلف: استيفاء ثنائي في الارتفاع نفسه
  const height = (i) => Math.max(0, s[i] * 256 + s[i + 1] + s[i + 2] / 256 - 32768);
  const out = ctx.createImageData(256, 256);
  const d = out.data;
  const n = 1 << dz, step = 1 / n, ox = (x % n) * (256 / n), oy = (y % n) * (256 / n);
  for (let py = 0; py < 256; py++) {
    const sy = Math.min(255, Math.max(0, oy + (py + 0.5) * step - 0.5));
    const y0 = Math.floor(sy), y1 = Math.min(255, y0 + 1), fy = sy - y0;
    for (let px = 0; px < 256; px++) {
      const sx = Math.min(255, Math.max(0, ox + (px + 0.5) * step - 0.5));
      const x0 = Math.floor(sx), x1 = Math.min(255, x0 + 1), fx = sx - x0;
      const h = (height((y0 * 256 + x0) * 4) * (1 - fx) + height((y0 * 256 + x1) * 4) * fx) * (1 - fy) + (height((y1 * 256 + x0) * 4) * (1 - fx) + height((y1 * 256 + x1) * 4) * fx) * fy;
      const v = h + 32768, o = (py * 256 + px) * 4;
      d[o] = Math.floor(v / 256); d[o + 1] = Math.floor(v) % 256; d[o + 2] = Math.floor((v - Math.floor(v)) * 256); d[o + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return { data: await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer() };
});
const DEM_ATTRIBUTION = "التضاريس: Terrain Tiles (USGS 3DEP/SRTM/GMTED2010، NOAA ETOPO1، Copernicus EU-DEM، وغيرها)";
// صور الأقمار الصناعية: NASA Blue Marble مع تظليل التضاريس وأعماق المحيطات (Shaded Relief and Bathymetry)
// من خدمة NASA GIBS، ملك عام. أساسها مركّب Blue Marble: Next Generation (MODIS، 500 م للبكسل)، وتُظهر قاع البحر
// وسلاسل الجبال كما في الأطالس المرئية. تُجلب وقت العرض حتى المستوى 8، وبعده تُكبَّر البلاطات.
const SAT_TILES = PACKS?.sat ? "pack://sat/{z}/{x}/{y}" : "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg";
const SAT_ATTRIBUTION = "صور الأقمار الصناعية: NASA Blue Marble مع تظليل التضاريس وأعماق المحيطات (Reto Stöckli، NASA Earth Observatory) عبر NASA GIBS";
// أضواء الليل: مركّب NASA Black Marble لسنة 2016 (VIIRS)، ملك عام. صورة حديثة للعمران، فلا تُعرض إلا عند محطتي 2010 واليوم
const LIGHTS_TILES = PACKS?.lights ? "pack://lights/{z}/{x}/{y}" : "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png";
const LIGHTS_ATTRIBUTION = "أضواء الليل: NASA Black Marble 2016 (VIIRS، Suomi NPP) عبر NASA GIBS";
const LIGHTS_TIMES = new Set(["2010", "modern"]);
// لكل أساس ألوانه: الظلال والسماء والحدود. صور الأقمار داكنة، فتُرسم الحدود فوقها بلون فاتح.
const HILLSHADE = {
  satellite: { "hillshade-exaggeration": 0.3, "hillshade-shadow-color": "#000000", "hillshade-highlight-color": "#ffffff", "hillshade-accent-color": "#000000" },
  drawn: { "hillshade-exaggeration": 0.45, "hillshade-shadow-color": cssVar("--relief-shadow"), "hillshade-highlight-color": cssVar("--relief-light"), "hillshade-accent-color": cssVar("--relief-shadow") },
};
// هالة الغلاف الجوي حول الكرة تخفت مع التقريب، والضباب عند الأفق فقط
// لون ما تحت الصور: يظهر في كل بلاطة لم تُحمَّل بعد أثناء الدوران والتكبير. في وضع الأقمار هو لون أعماق المحيط
// في صور Blue Marble نفسها، فتختفي الفجوات بدل أن تظهر بقعاً بيضاء (كان لون الخريطة المرسومة الفاتح يظهر فيها).
const SEA_COLOR = { satellite: "#0f2a4f", drawn: cssVar("--sea") };
// الأفق والضباب في وضع الأقمار أزرق داكن خفيف: الأفق الفاتح السابق كان يصنع هلالاً أبيض ثقيلاً حول حافة الكرة
const SKY = {
  satellite: { "sky-color": "#0b1d3a", "horizon-color": "#1f4677", "fog-color": "#163763", "fog-ground-blend": 0.5, "horizon-fog-blend": 0.5, "sky-horizon-blend": 0.7, "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 0.8, 4, 0.6, 6, 0] },
  drawn: { "sky-color": cssVar("--sea"), "horizon-color": cssVar("--bg"), "fog-color": cssVar("--bg"), "fog-ground-blend": 0.9, "horizon-fog-blend": 0.4, "sky-horizon-blend": 0.6, "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 3, 0.8, 5, 0] },
};
// لون ثابت لكل كيان عبر السنوات: درجة لون تُشتق من معرّفه في ويكي بيانات إن تحقق، وإلا من اسمه في المصدر،
// فيبقى الكيان نفسه بلونه نفسه من خريطة إلى أخرى. اللون تمييز بصري فقط، ولا يحمل معنى تاريخياً.
function hueOf(key) {
  let h = 2166136261;
  for (const ch of String(key)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 360;
}
const ENTITY_SL = { satellite: "78%, 66%", drawn: "48%, 46%" };
// المضلعات بلا اسم لا تحمل _h، فكان اللون يُبنى «hsl(, …)» ويفشل تحليله ويسقط إلى الأسود الافتراضي؛ الأسود صار صريحاً هنا، فالمظهر لا يتغير
const entityColor = (mode) => ["case", ["has", "_h"], ["to-color", ["concat", "hsl(", ["to-string", ["get", "_h"]], `, ${ENTITY_SL[mode]})`]], ["to-color", "#000000"]];
const swatchColor = (h) => `hsl(${h}, ${ENTITY_SL[basemap.mode]})`;
const HIGHLIGHT_COLOR = { satellite: "#ffffff", drawn: "#2a2620" };
const basemap = { mode: "satellite" };
// جودة العرض: اقتصادي (1×) يخفّف الحمل على الأجهزة الضعيفة، ومتوازن (حتى 2×، الافتراضي)، وحاد (1.5× من كثافة الشاشة حتى 3×)
const QUALITY = { eco: () => 1, balanced: (d) => Math.min(d, 2), sharp: (d) => Math.min(d * 1.5, 3) };
let qualityPref = "balanced";
try { const q = localStorage.getItem("atlas-quality"); if (q in QUALITY) qualityPref = q; } catch {}
const pixelRatioFor = (q) => QUALITY[q](window.devicePixelRatio || 1);
const map = new maplibregl.Map({
  container: "map",
  // نسبة البكسل بحسب اختيار القارئ، وافتراضها حتى 2 فلا يتضاعف عبء الرسم على شاشات الجوال بلا فرق مرئي
  pixelRatio: pixelRatioFor(qualityPref),
  style: {
    version: 8,
    // كرة أرضية افتراضياً، ويمكن التبديل إلى الخريطة المسطحة من لوحة الطبقات
    projection: { type: "globe" },
    sources: {
      land: { type: "geojson", data: "data/base/land.geojson" },
      lakes: { type: "geojson", data: "data/base/lakes.geojson" },
      rivers: { type: "geojson", data: "data/base/rivers.geojson" },
      // التضاريس: بلاطات الارتفاعات المفتوحة (Terrain Tiles على AWS)، تُجلب وقت العرض ولا تُخزَّن.
      // مصدران منفصلان للتجسيم وللظلال، كما توصي MapLibre، حتى لا تتنازعا دقة البلاطات.
      dem: { type: "raster-dem", tiles: [DEM_TILES], encoding: "terrarium", tileSize: 256, maxzoom: PACKS?.dem?.maxzoom ?? 12, attribution: DEM_ATTRIBUTION },
      "dem-hs": { type: "raster-dem", tiles: [DEM_TILES], encoding: "terrarium", tileSize: 256, maxzoom: PACKS?.dem?.maxzoom ?? 12, attribution: DEM_ATTRIBUTION },
      ocean: { type: "geojson", data: "data/base/ocean.geojson" },
      satellite: { type: "raster", tiles: [SAT_TILES], tileSize: 256, maxzoom: PACKS?.sat?.maxzoom ?? 8, attribution: SAT_ATTRIBUTION },
      lights: { type: "raster", tiles: [LIGHTS_TILES], tileSize: 256, maxzoom: PACKS?.lights?.maxzoom ?? 8, attribution: LIGHTS_ATTRIBUTION },
    },
    layers: [
      { id: "sea", type: "background", paint: { "background-color": SEA_COLOR.satellite } },
      { id: "satellite", type: "raster", source: "satellite", paint: { "raster-fade-duration": 200 } },
      { id: "lights", type: "raster", source: "lights", layout: { visibility: "none" }, paint: { "raster-opacity": 0.92, "raster-fade-duration": 300 } },
      { id: "land", type: "fill", source: "land", layout: { visibility: "none" }, paint: { "fill-color": cssVar("--land") } },
      // الخريطة المرسومة ملوّنة بالارتفاع من بيانات التضاريس نفسها، بألوان الأطالس الورقية (البحر تغطيه طبقة ocean)
      { id: "relief", type: "color-relief", source: "dem-hs", layout: { visibility: "none" }, paint: { "color-relief-opacity": 0.9, "color-relief-color": ["interpolate", ["linear"], ["elevation"], 0, cssVar("--relief-0"), 300, cssVar("--relief-1"), 800, cssVar("--relief-2"), 1500, cssVar("--relief-3"), 2500, cssVar("--relief-4"), 4000, cssVar("--relief-5")] } },
      { id: "hillshade", type: "hillshade", source: "dem-hs", paint: HILLSHADE.satellite },
      { id: "ocean", type: "fill", source: "ocean", layout: { visibility: "none" }, paint: { "fill-color": cssVar("--sea") } },
      { id: "lakes", type: "fill", source: "lakes", layout: { visibility: "none" }, paint: { "fill-color": cssVar("--sea") } },
      { id: "rivers", type: "line", source: "rivers", paint: { "line-color": cssVar("--river"), "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.6, 6, 1.6] } },
    ],
    sky: SKY.satellite,
  },
  ...(reduceMotion ? firstView() : { center: [-10, 18], zoom: 0.9, pitch: 0, bearing: 25 }),
  // حدود التنقل: لا تكبير بعد ما تحمله البيانات (صور الأقمار الصناعية حتى 8، والحدود معمّمة)، فما بعده ضباب بلا معلومة؛
  // ولا تصغير تصير به الكرة نقطة؛ ولا ميل يصل الأفق فيضيع القارئ (60 تكفي لمنظر التضاريس المجسّم)
  minZoom: 0.4,
  maxZoom: 9,
  maxPitch: 60,
  // الإسناد مطويّ خلف زر ⓘ فلا يركب على أزرار الخريطة، ونصّه الكامل في «المصادر والتراخيص»
  // النسخة المنشورة تقدّم ملفات GeoJSON بلاحقة .json (منصة النشر لا تقدّم .geojson)، فتُعدَّل طلبات MapLibre إليها
  transformRequest: (url) => (PACKS?.geojsonSuffix && /\.geojson$/.test(url) ? { url: url + PACKS.geojsonSuffix } : { url }),
  attributionControl: { compact: true, customAttribution: "Natural Earth · Pleiades · OWID/HYDE · Gapminder" },
  // أسماء أزرار الخريطة بالعربية (كانت إنجليزية في التلميح وعند قارئ الشاشة)
  locale: {
    "NavigationControl.ZoomIn": "تكبير",
    "NavigationControl.ZoomOut": "تصغير",
    "NavigationControl.ResetBearing": "اسحب لتدوير الخريطة، وانقر لإعادة الشمال والاستواء",
    "AttributionControl.ToggleAttribution": "المصادر",
    "Map.Title": "خريطة الأطلس",
    "Popup.Close": "إغلاق",
  },
});
map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-left");
// + و− يكبّران ويصغّران من أي موضع، لا حين يكون التركيز على الخريطة وحدها (MapLibre يعالجها هناك بنفسه)
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest?.("input, textarea, select, [contenteditable], [role=dialog]") || document.body.classList.contains("cinema")) return;
  if (map.getCanvasContainer().contains(e.target)) return;
  const dir = e.key === "+" || e.key === "=" ? 1 : e.key === "-" || e.key === "_" ? -1 : 0;
  if (!dir) return;
  e.preventDefault();
  if (dir > 0) map.zoomIn(); else map.zoomOut();
});
// البوصلة على الجوال تظهر حين تُدار الخريطة أو تُمال فقط (إيماءة الإصبعين تفعل ذلك دون قصد)، ونقرها يعيد الشمال والاستواء
const syncTurned = () => document.body.classList.toggle("map-turned", Math.abs(map.getBearing()) > 2 || map.getPitch() > 15);
map.on("rotate", syncTurned);
map.on("pitch", syncTurned);

// ---------- لوحة الطبقات: ما يختاره القارئ يعلو على ما تفتحه الأقسام ----------
// كل قسم يطلب إظهار طبقته أو إخفاءها عبر setVis، والطبقة لا تظهر إلا إذا طلبها القسم ولم يطفئها القارئ.
const LAYER_GROUPS = {
  hillshade: ["hillshade", "relief"],
  water: ["lakes", "rivers"],
  borders: ["borders-prev-fill", "borders-prev-line", "borders-fill", "borders-halo", "borders-line-approx", "borders-line", "borders-disputed", "borders-highlight", "nominal-line"],
  peoples: ["peoples-fill", "peoples-line"],
  places: ["places"],
  claims: ["claim-halo", "claim-points"],
  crises: ["crises-circle"],
  knots: ["knots-circle"],
  demography: ["demography"],
  lights: ["lights"],
  labels: [], // أسماء الدول: عناصر HTML لا طبقات خريطة، تُدار في updateLabels
};
// الأوبئة والمجاعات الموثّقة (web/data/crises.json، من scripts/build_crises.mjs): تُحمَّل عند أول طلب، وتُصفّى بنافذة زمنية حول سنة الخريطة
let crisesData = null, crisesReady = null;
const CRISIS_WINDOW = 75; // سنوات حول سنة الخريطة، لأن الأحداث كثيرة ومتفرقة
function updateCrisesFilter() {
  if (!crisesData || !map.getLayer("crises-circle")) return;
  const y = Number(time.key);
  const inWindow = (p) => !Number.isFinite(y) || (p.year >= y - CRISIS_WINDOW && p.year <= y + CRISIS_WINDOW);
  map.setFilter("crises-circle", Number.isFinite(y) ? ["all", [">=", ["get", "year"], y - CRISIS_WINDOW], ["<=", ["get", "year"], y + CRISIS_WINDOW]] : null);
  setLayerCount("crises", fmtInt(crisesData.features.filter((f) => inWindow(f.properties)).length));
}
function ensureCrises() {
  crisesReady ??= (async () => {
    try { crisesData = await getJson("data/crises.json"); } catch { crisesReady = null; return false; }
    map.addSource("crises", { type: "geojson", data: crisesData });
    map.addLayer({ id: "crises-circle", type: "circle", source: "crises", layout: { visibility: "none" },
      paint: {
        "circle-radius": ["case", ["==", ["get", "precision"], "event"], 5, 3.5],
        "circle-color": ["match", ["get", "kind"], "famine", "#c4572a", "#7fb8d6"],
        "circle-stroke-color": "#0b1020", "circle-stroke-width": 1, "circle-opacity": 0.9 } });
    pointerOn("crises-circle");
    const popup = new maplibregl.Popup({ closeButton: true, maxWidth: "280px" });
    map.on("click", "crises-circle", (e) => {
      const p = e.features[0].properties;
      const name = p.name_ar ? escapeHtml(p.name_ar) : `<span dir="ltr" lang="en">${escapeHtml(p.name_en ?? p.id)}</span><div class="sub">لا اسم عربي موثّق لهذا الحدث في ويكي بيانات</div>`;
      const yr = p.year < 0 ? `${-p.year} ق.م` : `${p.year}م`;
      const where = p.precision === "event" ? "موقع الحدث كما في ويكي بيانات" : `موقع تقريبي: ${escapeHtml(p.place_ar ?? p.place_en ?? "المكان المرتبط")}`;
      const desc = p.desc_ar ?? p.desc_en;
      popup.setLngLat(e.lngLat).setHTML(`<div class="crisis-pop"><b>${p.kind === "famine" ? "مجاعة" : "وباء"} ${yr}</b><div>${name}</div>` +
        (desc ? `<div class="sub" ${p.desc_ar ? "" : 'dir="ltr" lang="en"'}>${escapeHtml(desc)}</div>` : "") +
        `<div class="sub">${where}</div><div class="sub">الوصف والموقع من ويكي بيانات (CC0).</div></div>`).addTo(map);
    });
    updateCrisesFilter();
    return true;
  })();
  return crisesReady;
}
const groupOf = (id) => Object.keys(LAYER_GROUPS).find((g) => LAYER_GROUPS[g].includes(id));
const wanted = new Map(["hillshade", "lakes", "rivers"].map((id) => [id, true])); // طبقات الأساس ظاهرة ابتداءً
const userOff = new Set(["demography", "lights", "crises", "knots"]); // السكان وأضواء الليل مطفأة ابتداءً، ويشعلها القارئ من بطاقات الطبقات
function setVis(id, on) {
  wanted.set(id, on);
  if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on && !userOff.has(groupOf(id)) ? "visible" : "none");
  scheduleLegend();
}
// هل تظهر مجموعة طبقات على الخريطة الآن: طلبها قسم ولم يطفئها القارئ، وطبقتها موجودة
const groupShown = (g) => !userOff.has(g) && LAYER_GROUPS[g].some((id) => wanted.get(id) && map.getLayer(id));
// التضخيم التلقائي: قوي على مستوى القارات حيث الجبال لا تُرى بمقياسها، وخفيف عند الاقتراب من الأرض
const autoExaggeration = (z) => Math.round(Math.max(1.5, Math.min(15, 15 * Math.pow(0.6, z - 3))) * 2) / 2;
const terrainState = { on: true, auto: true, exaggeration: autoExaggeration(3) };
function applyTerrain() {
  if (!map.getSource("dem")) return; // أُوقفت التضاريس لتعذّر الوصول إلى بلاطاتها
  map.setTerrain(terrainState.on ? { source: "dem", exaggeration: terrainState.exaggeration } : null);
}
map.on("zoomend", () => {
  if (!terrainState.auto) return;
  const e = autoExaggeration(map.getZoom());
  if (e === terrainState.exaggeration) return;
  terrainState.exaggeration = e;
  showExaggeration();
  if (terrainState.on) applyTerrain();
});
const reliefNoteEl = document.getElementById("relief-note");
// خطأ في بلاطات التضاريس لا يكسر الأطلس. إن فشلت البلاطات الأولى كلها (لا شبكة أو حجب)، تُوقف التضاريس والظلال
// فتكفّ الطلبات وتبقى الخريطة مسطحة مع ذكر السبب. وإن فشل بعضها فقط يُنبَّه إلى ذلك. والأخطاء الأخرى تُطبع كما كانت.
const dem = { ok: 0, failed: 0, stopped: false };
map.on("data", (e) => { if (e.dataType === "source" && (e.sourceId === "dem" || e.sourceId === "dem-hs") && e.tile) dem.ok++; });
function stopRelief() {
  dem.stopped = true;
  map.setTerrain(null);
  for (const id of ["hillshade", "relief"]) if (map.getLayer(id)) map.removeLayer(id);
  for (const id of ["dem", "dem-hs"]) if (map.getSource(id)) map.removeSource(id);
  for (const id of ["terrain-toggle", "terrain-exaggeration", "terrain-auto"]) document.getElementById(id).disabled = true;
  document.querySelector('#layer-panel input[data-group="hillshade"]').disabled = true;
  reliefNoteEl.textContent = "تعذّر الوصول إلى بلاطات التضاريس، فعُرضت الخريطة بلا تضاريس. بقية الطبقات تعمل.";
}
map.on("error", (e) => {
  if (e.sourceId === "lights") return; // بلاطة أضواء متعذّرة لا تُعطّل شيئاً
  if (e.sourceId === "satellite") {
    sat.failed++;
    if (!sat.stopped && sat.ok === 0 && sat.failed >= 8) stopSatellite();
    else if (!sat.stopped && sat.ok > 0) basemapNoteEl.textContent = "تعذّر تحميل بعض بلاطات صور الأقمار الصناعية.";
    return;
  }
  if (e.sourceId === "dem" || e.sourceId === "dem-hs") {
    dem.failed++;
    if (!dem.stopped && dem.ok === 0 && dem.failed >= 8) stopRelief();
    else if (!dem.stopped && dem.ok > 0) reliefNoteEl.textContent = "تعذّر تحميل بعض بلاطات التضاريس، فقد تظهر أجزاء مسطحة.";
    return;
  }
  console.error(e.error ?? e);
});
map.on("load", applyTerrain);

// ---------- الأساس: صور الأقمار الصناعية أو خريطة مرسومة ----------
const basemapNoteEl = document.getElementById("basemap-note");
function applyBasemap(mode) {
  basemap.mode = mode;
  const sat = mode === "satellite";
  document.getElementById("map").classList.toggle("space", sat);
  if (map.getLayer("satellite")) map.setLayoutProperty("satellite", "visibility", sat ? "visible" : "none");
  for (const id of ["land", "ocean"]) map.setLayoutProperty(id, "visibility", sat ? "none" : "visible");
  setVis("lakes", !sat); // البحيرات ظاهرة في الصور نفسها
  setVis("relief", !sat);
  if (map.getLayer("hillshade")) for (const [k, v] of Object.entries(HILLSHADE[mode])) map.setPaintProperty("hillshade", k, v);
  map.setSky(SKY[mode]);
  map.setPaintProperty("sea", "background-color", SEA_COLOR[mode]);
  if (map.getLayer("borders-fill")) {
    map.setPaintProperty("borders-fill", "fill-color", entityColor(mode));
    for (const id of ["borders-halo", "borders-line-approx", "borders-line"]) map.setPaintProperty(id, "line-color", entityColor(mode));
    if (map.getLayer("borders-prev-fill")) { map.setPaintProperty("borders-prev-fill", "fill-color", entityColor(mode)); map.setPaintProperty("borders-prev-line", "line-color", entityColor(mode)); }
    map.setPaintProperty("borders-highlight", "line-color", HIGHLIGHT_COLOR[mode]);
  }
}
wanted.set("lakes", false);
wanted.set("relief", false);
document.getElementById("map").classList.add("space");
// إن فشلت أولى بلاطات الصور كلها (لا شبكة أو حجب) يُحذف مصدرها فتكفّ الطلبات، ويُعرض الأساس المرسوم مع ذكر السبب
const sat = { ok: 0, failed: 0, stopped: false };
map.on("data", (e) => { if (e.dataType === "source" && e.sourceId === "satellite" && e.tile) sat.ok++; });
function stopSatellite() {
  sat.stopped = true;
  if (map.getLayer("satellite")) map.removeLayer("satellite");
  if (map.getSource("satellite")) map.removeSource("satellite");
  const satRadio = document.querySelector('input[name="basemap"][value="satellite"]');
  satRadio.disabled = true;
  document.querySelector('input[name="basemap"][value="drawn"]').checked = true;
  applyBasemap("drawn");
  basemapNoteEl.textContent = "تعذّر الوصول إلى صور الأقمار الصناعية (NASA GIBS)، فعُرضت الخريطة المرسومة.";
}
// الإسناد مطويّ خلف زر ⓘ. وعلى الشاشات الضيقة تُطوى اللوحة إلى شريط عنوان، لتبقى الخريطة مرئية
map.on("load", () => document.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"));
const panelEl = document.getElementById("panel");
const panelToggle = document.getElementById("panel-toggle");
function setPanelCollapsed(c) {
  panelEl.classList.toggle("collapsed", c);
  panelToggle.setAttribute("aria-expanded", String(!c));
  panelToggle.textContent = c ? "القائمة" : "إغلاق";
}
panelToggle.addEventListener("click", () => {
  const open = panelEl.classList.contains("collapsed");
  if (open && !cardEl.hidden) closeCard();
  setPanelCollapsed(!open);
});
// الزيارة الأولى: الشاشة الأولى تبقى هادئة، فاللوحة مطوية والمفتاح مطوي، ويفتحهما زرّ «القائمة» أو الأبواب
const firstVisit = (() => { try { return localStorage.getItem("atlas-intro-seen") !== "1"; } catch { return true; } })();
if (isNarrow() || firstVisit) setPanelCollapsed(true);
// الكرة في وسط المساحة الحرة: حشوة الخريطة تحجز مكان اللوحة (يمين المكتب، أو شريط عنوانها على الجوال) وشريط الزمن،
// فيتوسّط مركزُ الخريطة ما بقي مرئياً، وتبني عليها كل حركات الكاميرا والتقريب
function viewPadding() {
  const p = viewPaddingBase();
  // الدخول الهادئ: الكرة تحت كتلة السؤال والبابين، لا خلفها
  const calm = document.body.classList.contains("calm") && document.getElementById("calm");
  if (calm && !calm.hidden) p.top = Math.max(p.top, calm.offsetTop + calm.offsetHeight + 12);
  return p;
}
function viewPaddingBase() {
  const bottom = timebarHeight();
  // أثناء العرض: صندوقه على اليمين (أو أسفل الجوال)
  if (document.body.classList.contains("showcasing")) {
    const h = window.innerHeight;
    return { top: Math.round(h * (isNarrow() ? 0.2 : 0.17)), bottom: Math.round(h * (isNarrow() ? 0.26 : 0.2)), left: 0, right: 0 };
  }
  // على الجوال: والبطاقة مفتوحة تُحجز مساحة ورقتها السفلية، فيبقى المختار فوقها
  // على الجوال شريط المحطات أفقي فوق شريط الزمن، فيُحجز ارتفاعه أيضاً
  if (isNarrow() && document.body.classList.contains("scrolly")) return { top: 64, bottom: bottom + (document.getElementById("journey-box")?.offsetHeight ?? 0) + 8, left: 0, right: 0 };
  if (isNarrow()) return { top: 64, bottom: bottom + (document.body.classList.contains("card-open") ? cardEl.offsetHeight + 8 : (document.getElementById("dock")?.offsetHeight ?? 0) + 8), left: 0, right: 0 };
  // وضع المقال في الرحلات: عمود النص بجوار شريط المحطات يحجز عرضه
  const dock = document.getElementById("dock")?.offsetWidth ?? 0;
  const jb = document.getElementById("journey-box");
  if (document.body.classList.contains("scrolly") && jb && !jb.hidden) return { top: 0, bottom, left: 0, right: (dock ? dock + 24 : 0) + jb.offsetWidth + 12 };
  // شريط المحطات دائماً، والدرج إن كان مفتوحاً
  return { top: 0, bottom, left: 0, right: (dock ? dock + 24 : 0) + (panelEl.classList.contains("collapsed") ? 0 : panelEl.offsetWidth + 12) };
}
function applyPadding() { map.setPadding(viewPadding()); }
// تغيّر الحشوة بانسياب، وبعد انتهاء أي حركة جارية للكاميرا حتى لا يقطعها
function easePadding(center) {
  const go = () => map.easeTo({ padding: viewPadding(), ...(center ? { center } : {}), duration: reduceMotion ? 0 : 420 });
  if (map.isMoving()) map.once("moveend", go); else go();
}
window.addEventListener("resize", applyPadding);
applyPadding();

// ---------- الفضاء: نجوم تُولَّد في المتصفح بلا ملفات خارجية، وتنزاح قليلاً مع حركة الكرة ----------
(function starfield() {
  const w = 1024, c = document.createElement("canvas");
  c.width = c.height = w;
  const ctx = c.getContext("2d");
  let seed = 20260;
  const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = 0; i < 1100; i++) {
    const big = rnd() > 0.94;
    const r = big ? 0.9 + rnd() * 1.1 : 0.25 + rnd() * 0.7;
    const a = (big ? 0.7 : 0.3) + rnd() * 0.3;
    const tint = rnd();
    ctx.fillStyle = tint < 0.12 ? `rgba(255,214,170,${a})` : tint < 0.26 ? `rgba(185,208,255,${a})` : `rgba(255,255,255,${a})`;
    ctx.beginPath();
    ctx.arc(rnd() * w, rnd() * w, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const el = document.getElementById("map");
  el.style.setProperty("--stars", `url(${c.toDataURL("image/png")})`);
  map.on("move", () => {
    const p = map.getCenter();
    el.style.setProperty("--sx", `${(-p.lng * 3 - map.getBearing() * 2).toFixed(1)}px`);
    el.style.setProperty("--sy", `${(p.lat * 3).toFixed(1)}px`);
  });
})();
// يعيد مربعات الطبقات وظهورها إلى ما في userOff (بعد أن يغيّره العرض أو قائمة السكان)
function syncLayerInputs() {
  for (const cb of document.querySelectorAll("#layer-panel input[data-group]")) cb.checked = !userOff.has(cb.dataset.group);
  for (const g of Object.keys(LAYER_GROUPS)) for (const id of LAYER_GROUPS[g]) if (wanted.has(id)) setVis(id, wanted.get(id));
  updateLabels();
}
// المشاهد: نقرة واحدة تضبط طبقات السؤال الذي يطرحه القارئ. الطبقات الدقيقة تبقى متاحة في «تخصيص الطبقات».
const LAYER_GROUP_IDS = ["borders", "labels", "peoples", "places", "claims", "demography", "lights"];
const SCENES = [
  { id: "all", ar: "الكل", note: "الوضع الافتتاحي: الحدود والشعوب والمواقع والشواهد", on: ["borders", "labels", "peoples", "places", "claims"] },
  { id: "states", ar: "الدول", note: "الكيانات وحدودها وأسماؤها فقط", on: ["borders", "labels"] },
  { id: "peoples", ar: "الناس", note: "الشعوب والقبائل فوق الحدود", on: ["peoples", "labels"] },
  { id: "evidence", ar: "الشواهد", note: "ما وُثّق من أماكنه وأقواله", on: ["claims", "places", "labels"] },
  { id: "count", ar: "السكان", note: "أعمدة السكان وأضواء الليل", on: ["demography", "lights", "borders", "labels"] },
  { id: "land", ar: "الأرض", note: "الصور الفضائية والأسماء دون سياسة", on: ["labels"], basemap: "satellite" },
];
let activeScene = "all";
function markScene() {
  for (const b of document.querySelectorAll("#scene-row button[data-scene]")) {
    const on = b.dataset.scene === activeScene;
    b.setAttribute("aria-pressed", String(on));
    b.classList.toggle("on", on);
  }
  const S = SCENES.find((x) => x.id === activeScene);
  const note = document.getElementById("scene-note");
  if (note) note.textContent = S ? S.note : "طبقات مخصّصة، اختيارك الدقيق";
}
let scenePushing = false;
function applyScene(id) {
  const S = SCENES.find((x) => x.id === id);
  if (!S) return;
  scenePushing = true;
  try {
    for (const g of LAYER_GROUP_IDS) {
      const cb = document.querySelector(`#layer-panel input[data-group="${g}"]`);
      const want = S.on.includes(g);
      if (cb && !cb.disabled && cb.checked !== want) cb.click();
    }
  } finally { scenePushing = false; }
  if (S.basemap) {
    const r = document.querySelector(`#layer-panel input[name="basemap"][value="${S.basemap}"]`);
    if (r && !r.checked) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }
  }
  activeScene = id;
  markScene();
}
markScene(); // الحالة الابتدائية: «الكل» محدد، وهي مطابقة للطبقات المفتوحة عند البداية
document.getElementById("scene-row").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-scene]");
  if (b) applyScene(b.dataset.scene);
});
document.getElementById("layer-panel").addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset.group) {
    // أي تغيير يدوي يترك المشهد، فيصير الوضع مخصّصاً
    if (!scenePushing) { activeScene = null; markScene(); }
    if (t.checked) userOff.delete(t.dataset.group); else userOff.add(t.dataset.group);
    if (t.dataset.group === "crises" && t.checked) { wanted.set("crises-circle", true); ensureCrises().then(() => setVis("crises-circle", true)); }
    if (t.dataset.group === "knots" && t.checked && typeof ensureKnots === "function") { wanted.set("knots-circle", true); ensureKnots().then(() => setVis("knots-circle", true)); }
    for (const id of LAYER_GROUPS[t.dataset.group]) if (wanted.has(id)) setVis(id, wanted.get(id));
    if (t.dataset.group === "labels") updateLabels();
  } else if (t.id === "terrain-toggle") {
    terrainState.on = t.checked;
    applyTerrain();
  } else if (t.name === "projection") {
    map.setProjection({ type: t.value });
  } else if (t.name === "basemap") {
    applyBasemap(t.value);
  }
});
const exaggerationEl = document.getElementById("terrain-exaggeration");
const exaggerationVal = document.getElementById("terrain-exaggeration-val");
const exaggerationAutoEl = document.getElementById("terrain-auto");
function showExaggeration() {
  exaggerationEl.value = String(terrainState.exaggeration);
  exaggerationVal.textContent = `×${terrainState.exaggeration}${terrainState.auto ? " (تلقائي)" : ""}`;
  exaggerationAutoEl.checked = terrainState.auto;
}
showExaggeration();
exaggerationEl.addEventListener("input", () => {
  terrainState.auto = false;
  terrainState.exaggeration = Number(exaggerationEl.value);
  showExaggeration();
  if (terrainState.on) applyTerrain();
});
exaggerationAutoEl.addEventListener("change", () => {
  terrainState.auto = exaggerationAutoEl.checked;
  if (terrainState.auto) terrainState.exaggeration = autoExaggeration(map.getZoom());
  showExaggeration();
  if (terrainState.on) applyTerrain();
});

// ---------- أسماء الدول والكيانات على الخريطة ----------
// عناصر HTML يرسمها المتصفح، فيأتي الخط العربي سليماً بلا خطوط خارجية. تتبع التسميات سنة الحدود المعروضة:
// الدول اليوم (Natural Earth: الاسم والموضع وأدنى تقريب) أو كيانات السنة التاريخية (web/data/borders/labels_{سنة}.json:
// الاسم العربي من ويكي بيانات بعد التحقق، والموضع نقطة تمثيلية داخل الكيان، وأدنى تقريب من مساحته).
// ما لا اسم عربياً موثّقاً له يظهر باسمه الإنجليزي بخط مميّز، والتفاصيل في البطاقة.
// تظهر الأسماء عند تقريب أدنى بدرجة مما تقترحه البيانات، لأن الكرة تعرض العالم أصغر من الخريطة المسطحة.
let countryLabels = [];
let labelKey = null;
let labelInfo = new Map(); // الاسم الإنجليزي في المصدر ← بيانات تسميته، للبطاقة
const labelCache = new Map();
function updateLabels() {
  const on = !userOff.has("labels");
  const z = map.getZoom();
  for (const l of countryLabels) {
    // ما لا اسم عربياً موثّقاً له لا يظهر في المستويات البعيدة، فلا تزدحم الكرة بأسماء إنجليزية
    const show = on && z >= (l.latin ? Math.max(l.min, 3.5) : l.min - 1);
    if (show && !l.added) { l.marker.addTo(map); l.added = true; } else if (!show && l.added) { l.marker.remove(); l.added = false; }
  }
  declutterLabels();
}
// منع التراكب: الأسماء مرتبة بأولويتها (أدنى تقريب أو أكبر مساحة أولاً)، ويُخفى كل اسم يتراكب مع اسم أعلى منه أولوية
// حتى يُقرَّب. ما خلف الكرة أو التضاريس تخفيه MapLibre (opacityWhenCovered) فلا يحجز مكاناً.
let lastDeclutter = 0;
function declutterLabels() {
  // أثناء دوران الخمول يصدر moveend في كل إطار؛ فيُحسب منع التراكب مرة في الثانية لا ثلاثين
  const now = performance.now();
  if (idleSpin.raf && now - lastDeclutter < 400) return;
  lastDeclutter = now;
  const kept = [];
  // دوائر الشواهد طبقة في الخريطة لا عناصر، فيُسأل عنها في صندوق الاسم: الشاهد أولى بالظهور من اسم الكيان
  const dots = map.getLayer("claim-points") && map.getLayoutProperty("claim-points", "visibility") !== "none";
  const mapBox = map.getContainer().getBoundingClientRect();
  for (const l of countryLabels) {
    if (!l.added) continue;
    const el = l.marker.getElement();
    el.style.visibility = "";
    if (el.style.opacity === "0") continue;
    const r = el.getBoundingClientRect();
    const box = { l: r.left - 3, r: r.right + 3, t: r.top - 2, b: r.bottom + 2 };
    const onDot = dots && map.queryRenderedFeatures([[r.left - mapBox.left, r.top - mapBox.top], [r.right - mapBox.left, r.bottom - mapBox.top]], { layers: ["claim-points"] }).length > 0;
    // اسم يقطعه حدّ الشاشة لا يُقرأ، فيُخفى حتى يدخل كله
    const cut = r.left < mapBox.left + 2 || r.right > mapBox.right - 2;
    if (onDot || cut || kept.some((k) => box.l < k.r && box.r > k.l && box.t < k.b && box.b > k.t)) el.style.visibility = "hidden";
    else kept.push(box);
  }
}
// بيانات أسماء سنة (أو null إن تعذّرت)، تُحمَّل مرة واحدة وتستعملها الأسماء والألوان والبطاقة
function labelData(key) {
  const url = String(key) === "modern" ? "data/borders/modern_labels.json" : `data/borders/labels_${key}.json`;
  if (!labelCache.has(url)) labelCache.set(url, getJson(url).catch(() => null));
  return labelCache.get(url);
}
async function showLabels(key) {
  key = String(key);
  if (key === labelKey) return;
  labelKey = key;
  const data = await labelData(key);
  if (!data) return;
  if (key !== labelKey) return; // تغيّرت السنة أثناء التحميل
  for (const l of countryLabels) if (l.added) l.marker.remove();
  labelInfo = new Map(data.labels.map((l) => [l.en, l]));
  countryLabels = data.labels.map((l) => {
    const el = document.createElement("div");
    el.className = `country-label${l.min <= 2 ? " major" : l.min <= 3 ? " mid" : ""}${l.ar ? "" : " latin"}`;
    if (l.st === "arabized") {
      // تعريب تقديري: العربي هو الأساس، والإنجليزي تحته بخط صغير
      el.classList.add("arabized");
      el.append(l.ar, Object.assign(document.createElement("small"), { textContent: l.en }));
      el.title = `تعريب تقديري من الاسم الإنجليزي «${l.en}»، يحتاج مراجعة لغوية`;
    } else if (l.en_shown) {
      // تعديل تحريري معلن (scripts/config/hb_name_overrides.json): العربي والإنجليزي المعروضان بقرار صاحب المشروع
      el.textContent = l.ar ?? l.en_shown;
      el.title = l.en_shown;
    } else {
      el.textContent = l.ar ?? l.en;
      el.title = l.ar ? l.en : "لا اسم عربي موثّق بعد";
    }
    // MapLibre يجعل العلامة «زراً» باسم إنجليزي عام «Map marker» إن لم تحمل اسماً ودوراً، فيحجب الاسم المكتوب.
    // التسمية للقراءة لا للضغط: دورها صورة نصية، واسمها هو المكتوب نفسه
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", l.ar ?? l.en_shown ?? l.en);
    const marker = new maplibregl.Marker({ element: el, anchor: "center", opacity: "1", opacityWhenCovered: "0" }).setLngLat([l.x, l.y]);
    return { min: l.min, latin: !l.ar, added: false, marker };
  });
  // الأسماء العربية أولاً في منع التراكب، ثم ما لا عربي له، مع حفظ ترتيب الأهمية داخل كلٍّ منهما
  countryLabels.sort((a, b) => a.latin - b.latin);
  updateLabels();
}
map.on("zoomend", updateLabels);
map.on("moveend", declutterLabels);
// اسم المصدر الإنجليزي تحت التعريب التقديري يظهر من هذا التقريب فما فوق، حيث تتسع المساحة له
const LAB_EN_ZOOM = 4;
const syncLabEn = () => map.getContainer().classList.toggle("lab-en", map.getZoom() >= LAB_EN_ZOOM);
map.on("zoomend", syncLabEn);
syncLabEn();

// ---------- البطاقة: درج جانبي على المكتب، وورقة سفلية على الجوال ----------
// النقر على الخريطة يمرّ بحَكَم واحد (آخر الملف) يختار أعلى ما تحت المؤشر أولوية ويفتح بطاقته هنا،
// ويذكر ما تحته أيضاً. الاسم العربي عنوان، والشواهد قبل التفاصيل، ومصدر البيانات في تذييل مطويّ.
const fmtInt = (n) => Math.round(n).toLocaleString("ar-u-nu-latn");
// رقم كبير مقروء («5.3 مليون») والدقيق في التلميح
function fmtBig(n) {
  const f = (x, d) => x.toLocaleString("ar-u-nu-latn", { maximumFractionDigits: d });
  if (n >= 1e9) return `${f(n / 1e9, 2)} مليار`;
  if (n >= 1e6) return `${f(n / 1e6, 1)} مليون`;
  if (n >= 1e4) return `${f(n / 1e3, 0)} ألف`;
  return fmtInt(n);
}
const yearText = (y) => (String(y) === "modern" ? "اليوم" : yearLabel(Number(y)));
const cardEl = document.getElementById("card");
const cardBody = document.getElementById("card-body");
let cardToken = 0; // يُبطل تحميلاً متأخراً لبطاقة فُتحت بعدها أخرى
let cardCurrent = null; // { c, f }: المعروض الآن
let cardAlso = []; // ما تحت المؤشر غير المعروض، لروابط «وهنا أيضاً»
let cardEntity = null; // { name, kind }: الكيان المعروض، لتتبّعه عبر الزمن
// التركيز ينتقل إلى عنوان البطاقة عند فتحها، ويعود إلى حيث كان عند إغلاقها
let cardReturnFocus = null;
// تبويبات داخل البطاقة: يُحفظ آخر تبويب اختاره القارئ فيبقى عند الانتقال بين الدول وعند إعادة رسم البطاقة
let cardTabSel = "foresight";
function cardTabsHtml(tabs) {
  const ok = tabs.filter(([, , html]) => html);
  if (!ok.length) return "";
  const sel = ok.some(([id]) => id === cardTabSel) ? cardTabSel : ok[0][0];
  return `<div class="ctabs" role="tablist" aria-label="أقسام البطاقة">${ok.map(([id, label]) => `<button type="button" role="tab" id="ctab-${id}" data-ctab="${id}" aria-controls="ctabp-${id}" aria-selected="${id === sel}" tabindex="${id === sel ? 0 : -1}">${label}</button>`).join("")}</div>` +
    ok.map(([id, , html]) => `<div class="ctab-p" role="tabpanel" id="ctabp-${id}" aria-labelledby="ctab-${id}" data-ctabp="${id}"${id === sel ? "" : " hidden"}>${html}</div>`).join("");
}
function showCardTab(id, focus) {
  const bar = cardBody.querySelector(".ctabs");
  if (!bar || !bar.querySelector(`[data-ctab="${id}"]`)) return false;
  cardTabSel = id;
  for (const b of bar.querySelectorAll("[data-ctab]")) { const on = b.dataset.ctab === id; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); }
  for (const p of cardBody.querySelectorAll("[data-ctabp]")) p.hidden = p.dataset.ctabp !== id;
  return true;
}
cardBody.addEventListener("click", (e) => {
  const b = e.target.closest("[data-ctab]");
  if (!b) return;
  if (showCardTab(b.dataset.ctab) && !b.closest(".ctabs")) cardBody.querySelector(".ctabs")?.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
});
cardBody.addEventListener("keydown", (e) => {
  const b = e.target.closest(".ctabs [data-ctab]");
  if (!b || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
  const all = [...b.parentElement.querySelectorAll("[data-ctab]")], i = all.indexOf(b);
  // الاتجاه من اليمين إلى اليسار: السهم الأيسر إلى التالي
  const j = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : (i + (e.key === "ArrowLeft" ? 1 : -1) + all.length) % all.length;
  e.preventDefault();
  showCardTab(all[j].dataset.ctab, true);
});
function openCard(html) {
  if (isNarrow()) setPanelCollapsed(true); // على الجوال: البطاقة أو القائمة، لا الاثنتان
  if (cardEl.hidden) cardReturnFocus = document.activeElement;
  cardBody.innerHTML = html;
  cardEl.hidden = false;
  cardEl.scrollTop = 0;
  document.body.classList.add("card-open");
  const h = cardBody.querySelector("h2");
  if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  if (isNarrow()) easePadding();
  return ++cardToken;
}
function updateCard(token, html) {
  if (token === cardToken && !cardEl.hidden) cardBody.innerHTML = html;
}
function closeCard() {
  cardToken++;
  cardCurrent = null;
  cardEntity = null;
  const hadFocus = cardEl.contains(document.activeElement);
  cardEl.hidden = true;
  cardEl.classList.remove("full");
  document.body.classList.remove("card-open");
  if (hadFocus && cardReturnFocus?.isConnected) cardReturnFocus.focus({ preventScroll: true });
  cardReturnFocus = null;
  if (isNarrow()) easePadding();
  if (map.getLayer("borders-highlight")) map.setFilter("borders-highlight", ["==", ["get", "NAME"], ""]);
  markPoint(null);
}
cardEl.querySelector(".card-close").addEventListener("click", closeCard);
cardEl.querySelector(".card-grip").addEventListener("click", () => { cardEl.classList.toggle("full"); easePadding(); });
// سحب الورقة السفلية على الجوال: إلى الأعلى تتسع، وإلى الأسفل تضيق ثم تُغلق. يبدأ السحب من مقبضها أو رأس البطاقة
let sheetDrag = null;
cardEl.addEventListener("pointerdown", (e) => {
  if (!isNarrow() || e.pointerType === "mouse") return;
  if (!e.target.closest(".card-grip, .ch")) return;
  sheetDrag = { y: e.clientY, id: e.pointerId };
});
cardEl.addEventListener("pointerup", (e) => {
  if (!sheetDrag || e.pointerId !== sheetDrag.id) return;
  const dy = e.clientY - sheetDrag.y;
  sheetDrag = null;
  if (dy < -40) cardEl.classList.add("full");
  else if (dy > 60) { if (cardEl.classList.contains("full")) cardEl.classList.remove("full"); else closeCard(); }
  else return;
  easePadding();
});
cardEl.addEventListener("pointercancel", () => { sheetDrag = null; });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || cardEl.hidden) return;
  e.stopImmediatePropagation(); // يغلق البطاقة وحدها، لا الرحلة أو العرض تحتها
  closeCard();
});
// حلقة حول النقطة المختارة
function markPoint(coords) {
  const data = { type: "FeatureCollection", features: coords ? [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: coords } }] : [] };
  if (map.getSource("selected")) { map.getSource("selected").setData(data); return; }
  if (!coords) return;
  map.addSource("selected", { type: "geojson", data });
  map.addLayer({ id: "selected", type: "circle", source: "selected", paint: { "circle-radius": 16, "circle-opacity": 0, "circle-stroke-width": 2.5, "circle-stroke-color": HIGHLIGHT_COLOR[basemap.mode] } });
}

const chip = (text, cls = "", attrs = "") => (attrs
  ? `<button type="button" class="chip ${cls}" ${attrs}>${escapeHtml(text)}</button>`
  : `<span class="chip ${cls}">${escapeHtml(text)}</span>`);
function cardHead({ title, en = "", swatch = "", chips = [], note = "", icon = "", showEn = false, hero = "" }) {
  return `<header class="ch${hero ? " ch-hero" : ""}"${hero && swatch ? ` style="--sw:${swatch}"` : ""}><div class="ch-row">${icon ? `<span class="ch-ic" aria-hidden="true">${CARD_ICON[icon]}</span>` : ""}${swatch ? `<i class="ch-sw" style="background:${swatch}"></i>` : ""}<h2>${escapeHtml(title)}</h2></div>` +
    // الاسم العربي يُعرض بالعربية وحدها (قاعدة صاحب المشروع)؛ الاسم في المصدر يبقى في «عن هذه البيانات».
    // إلا التعريب التقديري (showEn): يُعرض معه اسم المصدر الإنجليزي ليتحقق القارئ من التعريب
    (en && en !== title && (showEn || !/[\u0600-\u06FF]/.test(title)) ? `<div class="ch-en" dir="${/[A-Za-z]/.test(en) ? "ltr" : "rtl"}">${escapeHtml(en)}</div>` : "") +
    (chips.length ? `<div class="chips">${chips.join("")}</div>` : "") +
    hero + (note ? `<p class="ch-note">${note}</p>` : "") + `</header>`;
}
// items: [التسمية، القيمة المقروءة، القيمة الدقيقة للتلميح]
function statsHtml(items) {
  const list = items.filter((x) => x && x[1]);
  return list.length ? `<div class="stats">${list.map(([k, v, t]) => `<div class="stat"${t ? ` title="${escapeHtml(t)}"` : ""}><b>${escapeHtml(v)}</b><span>${escapeHtml(k)}</span></div>`).join("")}</div>` : "";
}
function aboutHtml(rows) {
  const dl = rows.filter((r) => r && r[1]).map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${v}</dd>`).join("");
  return dl ? `<details class="card-about"><summary>عن هذه البيانات</summary><dl class="card-dl">${dl}</dl></details>` : "";
}
function alsoHtml() {
  if (!cardAlso.length) return "";
  return `<div class="card-also">وهنا أيضاً: <span class="chips">${cardAlso.map((h, i) => chip(`${h.c.kind}: ${h.c.label(h.f.properties)}`, "", `data-also="${i}"`)).join("")}</span></div>`;
}
function nameSourceHtml(info, modern) {
  if (modern) {
    return info?.source_ar
      ? `تعديل تحريري معلن لصاحب المشروع؛ الاسم في Natural Earth: «${escapeHtml(info.source_ar)}»`
      : "Natural Earth (ملك عام)";
  }
  if (info?.st === "other_era") {
    const when = [info.from != null ? `قام ${yearLabel(info.from)}` : "", info.to != null ? `وزال ${yearLabel(info.to)}` : ""].filter(Boolean).join(" ");
    return `الاسم «${escapeHtml(info.ar_other)}» في ويكي بيانات (${info.qid ? `<a href="https://www.wikidata.org/wiki/${encodeURIComponent(info.qid)}" target="_blank" rel="noopener">${escapeHtml(info.qid)}</a>` : ""}) لكيان آخر بالاسم نفسه ${when}، لا لهذه السنة؛ المعروض اسم المصدر`;
  }
  if (info?.st === "arabized" && info.ar_other) {
    const span = [info.from != null ? `قام ${yearLabel(info.from)}` : "", info.to != null ? `وزال ${yearLabel(info.to)}` : ""].filter(Boolean).join(" ");
    return `تعريب تقديري لهذه السنة؛ الاسم الموثّق «${escapeHtml(info.ar_other)}» في ويكي بيانات لكيان بالاسم نفسه ${span}`.trim() + "؛ يحتاج مراجعة لغوية";
  }
  if (info?.st === "arabized") return "تعريب تقديري من الاسم الإنجليزي، لا اسم عربي موثّق؛ يحتاج مراجعة لغوية";
  if (info?.st === "ne_name") return "الاسم العربي لدولة حديثة بالاسم الإنجليزي نفسه في Natural Earth (ملك عام)؛ مطابقة بالاسم لا بالهوية";
  if (!info?.ar) return "لا اسم عربي موثّق بعد؛ المعروض اسم المصدر";
  const link = info.qid ? `<a href="https://www.wikidata.org/wiki/${encodeURIComponent(info.qid)}" target="_blank" rel="noopener">${escapeHtml(info.qid)}</a>` : "";
  const span = [info.from != null ? `نشأ ${yearLabel(info.from)}` : "", info.to != null ? `زال ${yearLabel(info.to)}` : ""].filter(Boolean).join("، ");
  if (info.st === "verified") return `ويكي بيانات ${link} (CC0)، متحقق زمنياً${span ? ` (${span})` : ""}`;
  if (info.st === "undated") return `ويكي بيانات ${link} (CC0)، بلا تواريخ فيها للتحقق الزمني`;
  if (info.st === "override") return info.en_shown ? "تعديل تحريري معلن لصاحب المشروع (scripts/config/hb_name_overrides.json)" : `تعديل يدوي معلن ${link}`;
  return `ويكي بيانات ${link}`;
}

// شريط حياة الكيان على محور الحقب الثماني نفسه الذي يرسمه شريط الزمن (حقب متساوية العرض):
// الشريط الملوّن مدته في ويكي بيانات إن عُرفت، والنقاط خرائط الأطلس التي يظهر فيها اسمه، والضغط على نقطة ينقل الزمن إليها ويتبعه
function lifePos(y) {
  const y0 = Math.min(Math.max(y, ERAS[0].from), ERAS[ERAS.length - 1].to - 1);
  const i = Math.max(0, ERAS.findIndex((e) => y0 >= e.from && y0 < e.to));
  const e = ERAS[i];
  return (i + (y0 - e.from) / (e.to - e.from)) / ERAS.length;
}
// مدة الكيان: من عنصر التعريف المختار لسنة الخريطة أولاً، ثم من مطابقة الاسم العربي المتحقق زمنياً
function entitySpan(name, info) {
  const defs = defsFor(name);
  const ds = defs && definitionSlot(name);
  const it = ds?.slot && defs.items[ds.slot.q];
  if (it && (it.from != null || it.to != null)) return { from: it.from, to: it.to };
  if (info?.st === "verified" && (info.from != null || info.to != null)) return { from: info.from, to: info.to };
  return null;
}
function lifeHtml(years, key, swatch, span = null) {
  const on = new Set([...(years ?? []).map(String), String(key)]);
  const pct = (y) => `${(lifePos(y) * 100).toFixed(2)}%`;
  const dots = TIME_STOPS.map((k) => {
    const has = on.has(String(k));
    const now = String(k) === String(key);
    return `<button type="button" class="life-dot${has ? " on" : ""}${now ? " now" : ""}" style="inset-inline-start:${pct(yearOf(k))}" title="${escapeHtml(yearText(k))}"${has && !now ? ` data-follow="${k}"` : " disabled"}></button>`;
  }).join("");
  const eras = ERAS.map((e) => `<i class="life-era" title="الحقبة ${e.id}: ${escapeHtml(e.label)}"></i>`).join("");
  let bar = "", lived = "";
  if (span && (span.from != null || span.to != null)) {
    const a = span.from ?? span.to, b = span.to ?? Math.max(a, ...[...on].map(yearOf));
    bar = `<i class="life-span${span.to == null ? " open" : ""}${span.from == null ? " open-start" : ""}" style="inset-inline-start:${pct(a)};width:max(4px, ${((lifePos(b) - lifePos(a)) * 100).toFixed(2)}%)"></i>`;
    const n = span.from != null && span.to != null ? span.to - span.from - (span.from < 0 && span.to > 0 ? 1 : 0) : null;
    lived = `${span.from != null ? yearLabel(span.from) : "؟"} – ${span.to != null ? yearLabel(span.to) : "؟"}${n > 0 ? ` · نحو ${fmtInt(n)} سنة` : ""}`;
  }
  const count = TIME_STOPS.filter((k) => on.has(String(k))).length;
  const list = TIME_STOPS.filter((k) => on.has(String(k))).map(yearText).join("، ");
  return `<div class="life" style="--sw:${swatch}"><div class="life-title">${lived ? `<b>${escapeHtml(lived)}</b><span>ويكي بيانات</span>` : `<b>مدته غير معروفة في المصدر</b>`}</div>` +
    `<div class="life-track">${eras}${bar}${dots}</div><div class="life-labels"><span>${escapeHtml(yearText(TIME_STOPS[0]))}</span><span>اليوم</span></div>` +
    `<div class="life-sub" title="${escapeHtml(list)}">يظهر على ${fmtInt(count)} من ${fmtInt(TIME_STOPS.length)} خريطة: ${escapeHtml(list)}</div></div>`;
}

// شواهد الادعاءات الواقعة على أرض الكيان في هذه الخريطة (web/data/links، من scripts/build_spatial_links.py).
// ربط مكاني محسوب على حدود المصدر، لا حكم تاريخي: الكيان يُختار بالمكان داخل مضلعه.
const linksCache = new Map();
async function loadLinks(key) {
  if (!linksCache.has(key)) {
    try { linksCache.set(key, await getJson(`data/links/claims_by_entity_${key}.json`)); } catch { linksCache.set(key, {}); }
  }
  return linksCache.get(key);
}
// الشارة بشكلها ولونها معاً: متحقق ● قريب من الحد ▲ محل خلاف ◆ غير متحقق ○، والشعب بلا حكم
const TIER_CLASS = { "متحقق": "tier-v", "قريب من الحد": "tier-r", "شعب": "", "محل خلاف": "tier-x", "غير متحقق": "tier-u" };
// أيقونة نوع البطاقة بجانب عنوانها
const CARD_ICON = {
  state: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
  people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 20c0-2.4 1.2-4.4 4-4.6"/></svg>',
  place: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  claim: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 17h5l2-5V5H4v7h3l-3 5zm9 0h5l2-5V5h-7v7h3l-3 5z"/></svg>',
  demo: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="11" width="4" height="9" rx="1"/><rect x="10" y="5" width="4" height="15" rx="1"/><rect x="16" y="9" width="4" height="11" rx="1"/></svg>',
};
// ملخص المستويات في الكومة: عدد كل مستوى، من الحقول نفسها، بلا تقدير
function pileTally(list) {
  const counts = {};
  for (const c of list) counts[c.tier] = (counts[c.tier] ?? 0) + 1;
  return Object.entries(counts).map(([t, n]) => `<span class="chip ${TIER_CLASS[t] ?? ""}">${escapeHtml(t)} ${fmtInt(n)}</span>`).join("");
}
// ترتيب الكومة: الأعلى مستوى أولاً (متحقق، ثم قريب من الحد، ثم شعب، ثم محل خلاف، ثم غير متحقق). ترتيب عرض فقط
const TIER_RANK = { "متحقق": 0, "قريب من الحد": 1, "شعب": 2, "محل خلاف": 3, "غير متحقق": 4 };
function linkedEvidenceHtml(name, links) {
  const list = [...(links?.[name] ?? [])].sort((a, b) => (TIER_RANK[a.tier] ?? 9) - (TIER_RANK[b.tier] ?? 9));
  if (!list.length) return `<section class="card-sec"><h3>الشواهد على أرضه</h3><p class="sub">لا شاهد موثّقاً يقع على أرضه في هذه الخريطة بعد.</p></section>`;
  const rows = list.map((c, j) => `<article class="ev-card" style="--i:${j}"><div class="ev-st">${escapeHtml(c.statement)}</div>` +
    `<div class="ev-by"><bdi dir="auto">— ${escapeHtml(c.attributed_to)}</bdi></div>` +
    `<div class="ev-by"><bdi dir="auto">${escapeHtml(c.place_ar)}</bdi>${c.place_note ? ` (${escapeHtml(c.place_note)})` : ""}</div>` +
    `<div class="chips">${chip(c.tier, TIER_CLASS[c.tier] ?? "")}${gradeChip(c.id)}${c.sunan.map((s) => chip(s)).join("")}</div>` +
    `<div class="ev-by">${escapeHtml(c.tier_reason)}</div></article>`).join("");
  // كومة الشواهد: تُعرض مكدّسة، وتتفرّق عند النقر لتقرأ كل بطاقة. لا تُضاف أي معلومة، والعدد من القائمة نفسها
  // البطاقة الأمامية تحمل بداية أول شاهد، والخلفيتان بطاقتان فارغتان تعطيان العمق
  const front = `<span class="ev-pile-card ev-pile-front ${TIER_CLASS[list[0].tier] ?? ""}" style="--i:0"><span class="ev-pile-text">${escapeHtml(list[0].statement.slice(0, 96))}${list[0].statement.length > 96 ? "…" : ""}</span></span>`;
  const stack = front + list.slice(1, 3).map((_, i) => `<span class="ev-pile-card" style="--i:${i + 1}"></span>`).join("");
  return `<section class="card-sec"><h3>الشواهد على أرضه (${fmtInt(list.length)})</h3><p class="sub">ربط مكاني محسوب على حدود المصدر، يُصنَّف كل شاهد بمستواه وسببه، ولا يُعدّ حكماً تاريخياً.</p>` +
    `<details class="ev-pile"><summary><span class="ev-pile-stack" aria-hidden="true">${stack}</span><span class="ev-pile-label">اضغط لتفريق الشواهد (${fmtInt(list.length)})</span><span class="ev-pile-tally">${pileTally(list)}</span></summary>${rows}</details></section>`;
}

// ما لا نعرفه: فجوات الكيان في هذه الخريطة. كل فجوة تُقرأ من بيان معروض أصلاً، فلا تُضاف معلومة ولا تُقدَّر
function gapList({ links, econ, modern, approxAll, info, p, kind, key }) {
  const g = [];
  if (!p.NAME_AR && !info?.ar) g.push("لا اسم عربي موثّق لهذا الكيان");
  else if (info?.st === "arabized") g.push("اسمه العربي تعريب تقديري، لا من مصدر موثّق");
  if (!modern && (approxAll || Number(p.BORDERPRECISION) !== 3)) g.push("حدّه في هذه الخريطة تقريبي بحسب المصدر");
  if (info?.st !== "verified") g.push("لا تواريخ موثّقة له في ويكي بيانات");
  if (!modern && entityInfo && !entityInfo.entities?.[p.NAME] && !defSlot(p.NAME)?.slot) {
    g.push(entityDefs?.collective?.[p.NAME] ? "تسمية جامعة لا كيان واحد: تعريفها لنمط العيش والإقليم، لا لجماعة بعينها"
      : defSlot(p.NAME) ? "لا عنصر في ويكي بيانات يغطي سنة هذه الخريطة لهذا الاسم" : "لا وصف له في ويكي بيانات");
  }
  if (!(links?.[p.NAME] ?? []).length) g.push("لا شاهد موثّق يقع على أرضه في هذه الخريطة");
  if (kind !== "people") {
    const ent = lineageData?.lineage?.[String(key)]?.[p.NAME];
    if (!ent || (!Object.keys(ent.prev).length && !Object.keys(ent.next).length)) g.push("لا سلف ولا خلف له في الخرائط المتجاورة");
  }
  if (modern && !econ) g.push("لا سلسلة ناتج للفرد له في بيانات Maddison");
  return g;
}
function gapsHtml(gaps) {
  if (!gaps.length) return `<section class="card-sec gaps"><h3>ما لا نعرفه</h3><p class="sub">لا فجوة ظاهرة في البيانات التي يعرضها الأطلس لهذا الكيان في هذه الخريطة.</p></section>`;
  return `<section class="card-sec gaps"><h3>ما لا نعرفه (${fmtInt(gaps.length)})</h3>` +
    `<p class="sub">تُحسب من البيانات المعروضة هنا. الفجوة تعني أن الأطلس لا يملك الدليل، لا أن الكيان لم يوجد.</p>` +
    `<ul class="gap-list">${gaps.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul></section>`;
}
const entityTitle = (p) => p.NAME_AR || labelInfo.get(p.NAME)?.ar || entityDefs?.collective?.[p.NAME]?.ar || p.NAME || "أرض بلا كيان مسمّى";
let lastEntityCard = null;
// اسم في غير زمنه: مصدر الحدود يكتب أحياناً اسماً لاحقاً أو سابقاً على مضلع سنة أخرى («الإمارات» في 1945، و«زائير» في 2010).
// يُقال ذلك بجانب الاسم من تواريخ سجله، ولا يُبدَّل الاسم بالتخمين
function nameNote(info, key) {
  const y = Number(key);
  if (!info || !Number.isFinite(y)) return "";
  if (info.st === "verified" && info.from != null && info.from > y) return `تنبيه: هذا اسم مصدر الخريطة، وسجل هذا الكيان في ويكي بيانات يبدأ سنة ${yearLabel(info.from)}، أي بعد هذه الخريطة. فقد تكون الأرض يومها تابعة لغيره أو باسم آخر.`;
  if (info.st === "verified" && info.to != null && info.to < y) return `تنبيه: هذا اسم مصدر الخريطة، وسجل هذا الكيان في ويكي بيانات ينتهي سنة ${yearLabel(info.to)}، أي قبل هذه الخريطة. فقد يكون للأرض يومها اسم آخر.`;
  if (info.st === "ne_name" && y < 1990) return "تنبيه: هذا اسم الدولة اليوم، ولا سجل لدينا لوضعها في سنة هذه الخريطة: قد تكون مستقلة أو تابعة لغيرها.";
  return "";
}
function openEntityCard(f, kind) {
  const p = f.properties;
  const key = time.key;
  // كيان آخر يفتحه القارئ من الخريطة أو البحث يبدأ مساراً جديداً، أما التنقل داخل السلسلة أو إعادة رسم الكيان نفسه فلا
  if (!lineageNav && !(cardEntity && cardEntity.name === p.NAME)) lineageTrail = [];
  lastEntityCard = { f, kind };
  markPoint(null);
  if (!p.NAME) {
    cardEntity = null;
    openCard(cardHead({ title: "أرض بلا كيان مسمّى", note: `لا يسمّي المصدر كياناً على هذه الأرض في خريطة ${escapeHtml(yearText(key))}.` }) + alsoHtml());
    return;
  }
  const people = kind === "people";
  cardEntity = { name: p.NAME, kind };
  const pinnedHere = pinned && pinned.name === p.NAME && String(pinned.key) === String(key);
  if (map.getLayer("borders-highlight")) map.setFilter("borders-highlight", ["==", ["get", "NAME"], people ? "" : p.NAME]);
  const modern = String(key) === "modern";
  const info = labelInfo.get(p.NAME);
  const title = entityTitle(p);
  const swatch = people ? PEOPLE_COLOR : swatchColor(p._h ?? hueOf(info?.qid ?? p.NAME));
  const approxAll = !modern && Number(key) < 1900;
  const preciseBorder = modern || (!approxAll && Number(p.BORDERPRECISION) === 3);
  const chips = [chip(`خريطة ${yearText(key)}`), chip(people ? "شعب أو قبيلة" : "كيان سياسي"), chip(preciseBorder ? "حد محدد" : "حد تقريبي")];
  if (info?.st === "arabized") chips.push(chip("تعريب تقديري", "tier-r"));
  else if (!p.NAME_AR && !info?.ar) chips.push(chip("لا اسم عربي موثّق", "tier-u"));
  const notes = [];
  const late = modern || people ? "" : nameNote(info, key);
  if (late) notes.push(escapeHtml(late));
  if (people) notes.push("مجموعة بشرية لا دولة، وحدودها تقريبية في المصدر، ولا تُعدّ في إحصاء الدول.");
  if (p.PARTOF && p.PARTOF !== p.NAME) notes.push(`ضمن: <bdi>${escapeHtml(labelInfo.get(p.PARTOF)?.ar ?? p.PARTOF)}</bdi>`);
  const span = info?.st === "verified" && (info.from != null || info.to != null)
    ? `${info.from != null ? yearLabel(info.from) : "؟"} – ${info.to != null ? yearLabel(info.to) : "؟"}` : "";
  if (typeof passportNote === "function") passportNote("entity", p.NAME);
  // التعريف يلي العنوان مباشرة: أول ما يسأله القارئ «من هؤلاء؟»، ثم المساحة والمدة
  const head = () => cardHead({ title, en: info?.en_shown ?? p.NAME, swatch, chips, note: notes.join("<br>"), icon: people ? "people" : "state", showEn: info?.st === "arabized", hero: life() });
  const top = statsHtml([["المساحة على هذه الخريطة (كم²)", info?.a ? fmtBig(info.a) : "", info?.a ? `${fmtInt(info.a)} كم² تقريباً` : ""]]);
  // رأس بطلي: لون الكيان شريطاً خلف العنوان، وشريط عمره على محور الحقب تحته
  const life = () => lifeHtml(info?.years, key, swatch, entitySpan(p.NAME, info));
  const prec = modern ? "محددة (Natural Earth)" : `${PRECISION_LABEL[p.BORDERPRECISION] ?? "غير مذكورة"} بحسب المصدر${approxAll ? "، ويرسمها الأطلس تقريبية" : ""}`;
  const about = aboutHtml([
    ["الاسم في المصدر", info?.en_shown ? "معدّل تحريرياً بقرار صاحب المشروع" : escapeHtml(p.NAME)],
    ["دقة الحد", escapeHtml(prec)],
    ["مصدر الاسم العربي", nameSourceHtml(info, modern)],
    ["مصدر الحدود", modern ? "Natural Earth (ملك عام)" : "Historical Basemaps (GPL-3)"],
  ]);
  const facts = (links) => ({ name: p.NAME, kind, key, title, swatch, area: info?.a, span, years: info?.years ?? [String(key)], evidence: (links?.[p.NAME] ?? []).length });
  const pinBtn = `<div class="card-actions"><button type="button" class="chip" data-pin="${pinnedHere ? "off" : "on"}">${pinnedHere ? "إلغاء التثبيت" : pinned ? "ثبّت هذا بدلاً منه" : "ثبّت للمقارنة"}</button></div>`;
  const render = (links, econ = "") => {
    if (cardEntity) cardEntity.facts = facts(links);
    // سلسلة الكيان للدول والكيانات السياسية، لا للشعوب
    const lineage = kind === "people" ? "" : lineageSectionHtml(key, p.NAME, p.NAME_AR ?? p.NAME);
    // ما لا نعرفه: فجوات تُحسب من البيانات المعروضة نفسها، بعد وصولها فقط
    const gapsArr = links ? gapList({ links, econ, modern, approxAll, info, p, kind, key }) : [];
    const gaps = links ? gapsHtml(gapsArr) : "";
    // نسخ البطاقة كلها مع إسنادها: يُبنى عند وصول الشواهد، فيحمل النص ما هو معروض فعلاً
    const exportBtn = links ? `<div class="card-actions"><button type="button" class="chip" data-ecopy>انسخ البطاقة مع إسنادها</button></div>` : "";
    if (cardEntity) cardEntity.dossier = links ? () => entityExportText({ p, key, title, info, kind, links, span, gaps: gapsArr }) : null;
    // مقارنة السلسلتين تظهر مع المثبّت من الكيانات السياسية وحدها، وتحتاج بيانات السلسلة المحمّلة
    const lineageCmp = pinned && !pinnedHere && kind !== "people" && pinned.kind !== "people" ? lineageCompareHtml(pinned, { name: p.NAME, key, title }) : "";
    const evidence = links ? linkedEvidenceHtml(p.NAME, links) : `<section class="card-sec"><h3>الشواهد على أرضه</h3><p class="sub">جارٍ التحميل…</p></section>`;
    const lead = head() + disputedNote(p.NAME) + defineHtml(p.NAME);
    const compare = pinBtn + exportBtn + (pinned && !pinnedHere ? compareHtml(pinned, cardEntity.facts) : "") + lineageCmp;
    // دولة اليوم: شريط استخباري ثم تبويبات، فلا تُدفن العدسة والعمق تحت عشرين قسماً
    if (modern && kind !== "people" && typeof foresightHtml === "function") {
      return head() + disputedNote(p.NAME) + intelStripHtml(p.NAME) + defineHtml(p.NAME) + top + compare + cardTabsHtml([
        ["foresight", "الاستشراف", foresightHtml(p.NAME)],
        ["depth", "العمق والسلسلة", depthCountryHtml(p.NAME) + lineage],
        ["evidence", "الشواهد", evidence + gaps],
        ["relations", "علاقاتها", typeof relationsCountryHtml === "function" ? relationsCountryHtml(p.NAME) : ""],
        ["data", "المؤشرات", `<div class="card-actions"><button type="button" class="chip" data-dossier="${escapeHtml(p.NAME)}">ملف الدولة</button></div>` + khaldunHtml(p.NAME) + observatoryHtml(p.NAME) + econ],
        ["source", "المصدر", about],
      ]) + alsoHtml();
    }
    return lead + top + compare + lineage + (typeof depthCountryHtml === "function" && kind !== "people" ? (modern ? depthCountryHtml(p.NAME) : depthEntityHtml(p.NAME)) : "") + evidence + gaps + (modern && kind !== "people" ? `<div class="card-actions"><button type="button" class="chip" data-dossier="${escapeHtml(p.NAME)}">ملف الدولة</button></div>` + observatoryHtml(p.NAME) + khaldunHtml(p.NAME) : "") + econ + about + alsoHtml();
  };
  // جزء التعريف يُطلب قبل فتح البطاقة، ويُحدَّث قسمه وحده عند وصوله، فلا ينتظر الشواهد والسلسلة
  const defsLoad = loadDefs(p.NAME);
  const token = openCard(render(null));
  defsLoad.then(() => {
    if (token !== cardToken || cardEl.hidden) return;
    const sec = cardBody.querySelector(".define");
    if (sec) sec.outerHTML = defineHtml(p.NAME);
    const lf = cardBody.querySelector(".ch .life");
    if (lf) lf.outerHTML = life();
  });
  // الناتج للفرد للدول على خريطة اليوم وحدها: سلاسل Maddison لدول اليوم، ولا تُنسب إلى كيانات الخرائط التاريخية
  // الإغلاق قبل وصول البيانات يُلغي التحديث: لا تُبنى البطاقة المغلقة (كان ذلك يرمي خطأ «facts» عند إغلاق سريع)
  Promise.all([loadLinks(key), modern ? countryEconHtml(p.NAME) : "", ensureLineage(), modern && observatoryReady(), modern && khaldunReady(), modern && dossierReady(), entityInfoReady, entityDefsReady, gradingReady]).then(([links, econ]) => {
    if (token !== cardToken || cardEl.hidden) return;
    updateCard(token, render(links, econ));
  });
}
// المقارنة: كيان مثبّت يُقارن بكل كيان تُفتح بطاقته بعده، في أي سنة. الأرقام من بيانات البطاقتين نفسيهما.
let pinned = null;
function compareHtml(a, b) {
  const cell = (v) => `<td>${v ? escapeHtml(v) : "—"}</td>`;
  const row = (label, f) => `<tr><th>${escapeHtml(label)}</th>${cell(f(a))}${cell(f(b))}</tr>`;
  const head = (x) => `<td><i class="ch-sw" style="background:${x.swatch}"></i> <b>${escapeHtml(x.title)}</b></td>`;
  return `<section class="card-sec compare"><h3>مقارنة بالمثبّت</h3><table class="cmp"><tr><th></th>${head(a)}${head(b)}</tr>` +
    row("خريطة سنة", (x) => yearText(x.key)) +
    row("النوع", (x) => (x.kind === "people" ? "شعب أو قبيلة" : "كيان سياسي")) +
    row("المساحة (كم²)", (x) => (x.area ? fmtBig(x.area) : "")) +
    row("مدته في ويكي بيانات", (x) => x.span) +
    row("خرائط يظهر عليها", (x) => fmtInt(x.years.length)) +
    row("شواهد على أرضه", (x) => fmtInt(x.evidence)) +
    `</table><p class="sub">المساحة على خريطة سنته من حدود المصدر التقريبية، والشواهد ربط مكاني لا حكم تاريخي.</p></section>`;
}
// مقارنة السلسلتين عبر الزمن: لكل حقبة في أي من السلسلتين، ما يقابل كل كيان فيها، وهل تلتقيان في كيان واحد.
// تُبنى من أقوى صلة في كل اتجاه، فتُعرض الخيط الواحد لكل كيان، لا كل ما يتقاطع معه.
function lineageEntries(key, name, label) {
  const out = new Map([[String(key), label]]);
  for (const dirn of ["prev", "next"]) {
    for (const level of lineageChain(key, name, dirn, "strong", label)) {
      for (const x of level) if (!x.more) out.set(String(x.key), x.name_ar ?? x.name);
    }
  }
  return out;
}
function lineageCompareHtml(a, b) {
  if (!lineageData) return "";
  const ea = lineageEntries(a.key, a.name, a.title);
  const eb = lineageEntries(b.key, b.name, b.title);
  const keys = (lineageData._meta?.order ?? []).filter((k) => ea.has(k) || eb.has(k));
  if (!keys.length) return "";
  const rows = keys.map((k) => {
    const na = ea.get(k);
    const nb = eb.get(k);
    const status = na && nb ? (na === nb ? "تلتقيان في كيان واحد" : "تتوازيان: كيانان مختلفان") : "سلسلة واحدة فقط في هذه الحقبة";
    return `<tr><th>${escapeHtml(yearText(k))}</th><td>${na ? escapeHtml(na) : "—"}</td><td>${nb ? escapeHtml(nb) : "—"}</td><td class="sub">${status}</td></tr>`;
  }).join("");
  return `<section class="card-sec lin-compare"><h3>مقارنة السلسلتين عبر الزمن</h3>` +
    `<table class="cmp"><tr><th></th><td><b>${escapeHtml(a.title)}</b></td><td><b>${escapeHtml(b.title)}</b></td><td></td></tr>${rows}</table>` +
    `<p class="sub">أقوى صلة في كل اتجاه، والتطابق بالأرض لا بالاسم. «تلتقيان» تعني أن السلسلتين تصلان إلى الكيان نفسه في الحقبة نفسها، وهذا لا يثبت وحدة نسبهما.</p></section>`;
}
// تتبّع الكيان المعروض إلى سنة أخرى: ينتقل الزمن، ثم تُفتح بطاقته في تلك السنة إن وُجد فيها
async function followEntity(k) {
  if (!cardEntity) return;
  const { name, kind } = cardEntity;
  const data = await loadBorders(k);
  const src = kind === "people" ? peoplesData : data;
  const f = src?.features.find((x) => x.properties.NAME === name);
  cardAlso = [];
  if (f) { cardCurrent = { c: CLICKABLE.find((c) => c.layer === (kind === "people" ? "peoples-fill" : "borders-fill")), f }; openEntityCard(f, kind); } else closeCard();
}

// دور كل ادعاء في السنن: مؤيد أو مقيِّد (يُملأ عند تحميل السنن)
const claimRoles = new Map();
const COORD_SHORT = {
  "pleiades-representative": "نقطة تمثيلية من Pleiades",
  approximate: "موقع تقديري",
  "natural-earth-modern-city": "موقع المدينة الحديثة",
  "wikidata-modern-city": "موقع المدينة الحديثة",
};
// شاهد واحد: نصه واقتباسه المطابق وقائله وتحفّظه، ودوره في السنن. تستعمله بطاقة المكان وبطاقة الشاهد بلا مكان
// أدوات الباحث على كل شاهد: استشهاد منسوخ بإسناده ودرجته، ورابط ثابت يفتحه في الأطلس (#c<رقم>)
const claimReg = new Map();
function claimLink(id) { return `${location.origin}${location.pathname}#c${Number(String(id).slice(3))}`; }
function claimToolsHtml(c) {
  claimReg.set(c.id, c);
  return `<div class="card-actions claim-tools"><button type="button" class="chip" data-ccite="${escapeHtml(c.id)}">انسخ الاستشهاد</button><button type="button" class="chip" data-clink="${escapeHtml(c.id)}">انسخ رابط الشاهد</button></div>`;
}
function claimCitation(c) {
  const g = typeof gradeOf === "function" ? gradeOf(c.id) : null;
  // علامتا التنصيص لنص المصدر وحده: صياغة الأطلس تلخيص، لا قول صاحب المصدر
  return [`${c.statement} (بصياغة الأطلس)`, `المصدر: ${c.attributed_to}${c.chapter ? `، ${c.chapter}` : ""}`, `نص المصدر: “${c.quote}”`, c.hedge ? `تحفّظ: ${c.hedge}` : "",
    g ? `التقييم: ${g.src}${g.info}، ${gradeLabel(g)}` : "", `الأطلس الشامل، الشاهد ${c.id}: ${claimLink(c.id)}`].filter(Boolean).join("\n");
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-ccite], [data-clink]");
  if (!b) return;
  const id = b.dataset.ccite ?? b.dataset.clink;
  const c = claimReg.get(id);
  if (!c) return;
  if (b.dataset.clink != null) copyText(b, claimLink(id), "نُسخ رابط الشاهد", "انسخ رابط الشاهد");
  else copyText(b, claimCitation(c), "نُسخ الاستشهاد مع إسناده", "انسخ الاستشهاد");
});
// سياق الاقتباس: المقطع المحفوظ من المصدر والاقتباس مميّز فيه، فيحكم القارئ بنفسه هل يسند الاقتباسُ البيان
const contextHtml = (c) => `<details class="ev-ctx" data-ctx="${escapeHtml(c.id)}" data-q="${escapeHtml(c.quote)}"><summary>الاقتباس في سياقه</summary><p dir="auto" class="sub">جارٍ التحميل…</p></details>`;
document.addEventListener("toggle", async (e) => {
  const d = e.target;
  if (!d.matches?.("details.ev-ctx") || !d.open || d.dataset.done) return;
  const out = d.querySelector("p");
  try {
    const t = (await getJson("data/claims_context.json"))[d.dataset.ctx], q = d.dataset.q;
    d.dataset.done = "1";
    if (!t) { out.textContent = "المقطع غير معروض: طبعته حديثة، فلا يُنشر منها إلا الاقتباس."; return; }
    const i = t.indexOf(q);
    out.innerHTML = i < 0 ? escapeHtml(t) : `… ${escapeHtml(t.slice(0, i))}<mark>${escapeHtml(q)}</mark>${escapeHtml(t.slice(i + q.length))} …`;
  } catch { out.textContent = "تعذّر تحميل المقطع. أعد المحاولة بعد قليل."; }
}, true);
function claimRowHtml(c) {
  const era = ERAS.find((x) => x.id === Number(c.era));
  const roles = (claimRoles.get(c.id) ?? []).map((r) => chip(`${r.role === "limit" ? "يقيّد" : "يؤيد"}: ${r.name}`, r.role));
  return `<article class="ev-card" data-claim="${escapeHtml(c.id)}"><div class="ev-st">${escapeHtml(c.statement)}</div>` +
    `<blockquote class="ev-q" dir="auto">“${escapeHtml(c.quote)}”</blockquote>` +
    contextHtml(c) + `<div class="ev-by">— <bdi>${escapeHtml(c.attributed_to)}</bdi></div>` +
    (c.hedge ? `<div class="ev-hedge">تحفّظ: ${escapeHtml(c.hedge)}</div>` : "") +
    gradeDetails(c.id) + domainChips(c.id) + claimToolsHtml(c) +
    `<div class="chips">${era ? chip(`الحقبة ${era.id}: ${era.label}${era.id === eraOf(time.key).id ? " (الحقبة المعروضة)" : ""}`, era.id === eraOf(time.key).id ? "now-era" : "", `data-time="${era.border}" title="انقل الخريطة إلى زمنه"`) : ""}${roles.join("")}</div></article>`;
}
// شاهد لا مكان له على الخريطة (يجده البحث): يُعرض نصاً، ولا تُوضع له نقطة
function openClaimTextCard(c, era) {
  markPoint(null);
  if (map.getLayer("borders-highlight")) map.setFilter("borders-highlight", ["==", ["get", "NAME"], ""]);
  cardEntity = null;
  if (typeof passportNote === "function") passportNote("claim", c.id);
  openCard(cardHead({
    title: "شاهد موثّق", en: c.attributed_to, icon: "claim",
    chips: [chip("بلا مكان على الخريطة"), chip("مطابق لنص مصدره", "tier-v")],
    note: "لم يُربط هذا الشاهد بمكان محدد، فيُعرض نصه وحده.",
  }) + `<section class="card-sec">${claimRowHtml({ ...c, era })}</section>` + alsoHtml());
}
// كيان غائب عن خرائط الأطلس (يجده البحث): البطاقة تقول لماذا لا يظهر، من تواريخه في ويكي بيانات وسنوات الخرائط
function openAbsentCard(a) {
  markPoint(null);
  if (map.getLayer("borders-highlight")) map.setFilter("borders-highlight", ["==", ["get", "NAME"], ""]);
  cardEntity = null;
  const years = BORDER_YEARS.filter((k) => k !== "modern").map(Number).sort((x, y) => x - y);
  let why;
  if (a.from == null || a.to == null) {
    why = "لا تواريخ كاملة له في ويكي بيانات، فلا يُعرف أي خرائط الأطلس تقع في مدته.";
  } else {
    const inside = years.filter((y) => y >= a.from && y <= a.to);
    if (inside.length) {
      why = `خريطة ${inside.map(yearLabel).join("، ")} تقع في مدته، لكن خرائط المصدر (Historical Basemaps) لا ترسمه باسمه. هذه فجوة في المصدر، لا حكم بأنه لم يكن قائماً.`;
    } else {
      const before = years.filter((y) => y < a.from).pop();
      const after = years.find((y) => y > a.to);
      why = `مدته كلها تقع بين ${before != null ? `خريطة ${yearLabel(before)}` : "أول الخرائط"} و${after != null ? `خريطة ${yearLabel(after)}` : "آخر الخرائط"}، فلا تظهر في أي خريطة من خرائط الأطلس، وهي لقطات في سنوات محددة.`;
    }
  }
  const span = `${a.from != null ? yearLabel(a.from) : "؟"} – ${a.to != null ? yearLabel(a.to) : "؟"}`;
  const desc = a.d_ar ? `<p class="define-desc">${escapeHtml(a.d_ar)}</p>` : a.d_en ? `<p class="define-desc" dir="ltr" lang="en">${escapeHtml(a.d_en)}</p>` : "";
  const links = [
    a.arwiki ? `<a href="https://ar.wikipedia.org/wiki/${encodeURIComponent(a.arwiki)}" target="_blank" rel="noopener">ويكيبيديا العربية</a>` : "",
    a.enwiki ? `<a href="https://en.wikipedia.org/wiki/${encodeURIComponent(a.enwiki)}" target="_blank" rel="noopener" >ويكيبيديا الإنجليزية</a>` : "",
    `<a href="https://www.wikidata.org/wiki/${encodeURIComponent(a.q)}" target="_blank" rel="noopener">ويكي بيانات <bdi>${escapeHtml(a.q)}</bdi></a>`,
  ].filter(Boolean).join(" · ");
  openCard(cardHead({ title: a.ar, en: a.en, icon: "state", chips: [chip("غائب عن خرائط الأطلس", "tier-u"), chip(`مدته في ويكي بيانات: ${span}`)] }) +
    `<section class="card-sec define"><h3>تعريف</h3>${desc}<p class="define-links">${links}</p><p class="sub">الوصف والتواريخ من ويكي بيانات (CC0).</p></section>` +
    `<section class="card-sec gaps"><h3>لماذا لا يظهر على الخريطة؟</h3><p>${escapeHtml(why)}</p></section>` + alsoHtml());
}
function openClaimCard(f) {
  const p = f.properties;
  markPoint(f.geometry.coordinates);
  if (map.getLayer("borders-highlight")) map.setFilter("borders-highlight", ["==", ["get", "NAME"], ""]);
  cardEntity = null;
  const only = activeSunna ? new Set(activeSunna.ids) : null;
  const claims = JSON.parse(p.claims).filter((c) => !only || only.has(c.id));
  const rows = claims.map(claimRowHtml).join("");
  if (typeof passportNote === "function") for (const c of claims) passportNote("claim", c.id);
  openCard(cardHead({
    title: p.name_ar, en: p.name_en, icon: "claim",
    chips: [chip(COORD_SHORT[p.coord_status] ?? p.coord_status), chip(`الشواهد هنا: ${fmtInt(claims.length)}`, "tier-v")],
    note: p.place_note && p.place_note !== "null" ? escapeHtml(p.place_note) : "",
  }) + `<section class="card-sec"><h3>ما تقوله المصادر عن هذا المكان</h3><p class="sub">كل اقتباس مطابق لنص مصدره، ومعه قائله وتحفّظه.</p>${rows}</section>` +
    aboutHtml([["الموقع", escapeHtml(COORD_LABEL[p.coord_status] ?? p.coord_status)]]) + alsoHtml());
}
// تعريب الأسماء الإنجليزية: نطق عربي تقريبي (data/names/en_ar_phonetic.json) يحل محل الاسم الإنجليزي في العرض
let enArMap = null;
let enArReady = null;
function ensureEnAr() {
  enArReady ??= getJson("data/names/en_ar_phonetic.json").then((d) => { enArMap = d.names; }).catch(() => null);
  return enArReady;
}
const enAr = (en) => enArMap?.[en] ?? en;
// سيرة الموضع وتعريفه: من ويكي بيانات (places_info.json) ومن الحدود بالإحداثيات (place_lineage.json)
// الكيانات المتنازع عليها (data/disputed_territories.json): تُحمَّل مع بداية الصفحة لأنها صغيرة
let disputedData = null;
// يُحمَّل عند أول رسم للحدود لا عند بداية الملف (getJson تعتمد على متغيرات تُعلن لاحقاً)
let disputedReady = null;
function ensureDisputed() {
  disputedReady ??= getJson("data/disputed_territories.json").then((d) => { disputedData = d; if (map.getLayer("borders-disputed")) map.setFilter("borders-disputed", ["in", ["get", "NAME"], ["literal", disputedNames()]]); }).catch(() => null);
  return disputedReady;
}
const disputedNames = () => Object.keys(disputedData?.names ?? {});
const disputedNote = (name) => (disputedData?.names?.[name] ? `<section class="card-sec disputed-note"><p><b>وضع محل خلاف.</b> ${escapeHtml(disputedData.names[name])}</p><p class="sub">الخط المنقّط الكهرماني على الخريطة يمثّل هذا الحد، وليس حكماً من الأطلس.</p></section>` : "");
let placeInfo = null, placeLineage = null, placeSymbols = null, openedPlace = null;
// يُحمَّل الملفان عند أول فتح لبطاقة موضع، لا عند بداية الملف: getJson تعتمد على متغيرات تُعلن لاحقاً في الملف
let placeDataReady = null;
function ensurePlaceData() {
  ensureEnAr();
  placeDataReady ??= Promise.all([
    getJson("data/places_info.json").then((d) => { placeInfo = d; }).catch(() => null),
    getJson("data/place_lineage.json").then((d) => { placeLineage = d; }).catch(() => null),
    getJson("data/place_symbols.json").then((d) => { placeSymbols = d; }).catch(() => null),
  ]).then(() => {
    // إن بقيت البطاقة مفتوحة لهذا الموضع، تُعاد رسمها بالتعريف والسيرة
    if (openedPlace && !document.getElementById("card")?.hidden) openCard(placeCardBody(openedPlace));
  });
  return placeDataReady;
}
const LINEAGE_ORDER = ["-4000", "-1000", "-1", "700", "800", "900", "1000", "1200", "1279", "1600", "1800", "1914", "1945", "2010", "modern"];
const placeId = (f) => f.properties._id ?? f.id;
function placeInfoHtml(f) {
  if (!placeInfo || !placeLineage) return `<section class="card-sec"><p class="sub">جارٍ تحميل التعريف والسيرة…</p></section>`;
  const info = placeInfo.places[placeId(f)];
  const lin = placeLineage.places[placeId(f)];
  const def = info?.status === "verified"
    ? `<p>${escapeHtml(info.desc_ar ?? info.desc_en ?? "")}</p>` + (info.desc_ar ? "" : `<p class="sub">الوصف بالإنجليزية كما في ويكي بيانات.</p>`)
    : `<p class="sub">لا تعريف موثّق لهذا الموضع: ${escapeHtml(info?.reason ?? "غير مربوط بويكي بيانات")}</p>`;
  // أنواع الموضع بالعربية وحدها؛ ما لا اسم عربي له في ويكي بيانات يُترك (يبقى في ويكي بيانات نفسها)
  const types = info?.status === "verified" ? info.types.filter((t) => t.ar).map((t) => chip(t.ar)).join("") : "";
  const rows = LINEAGE_ORDER.map((k) => {
    const v = lin?.[k];
    const en = typeof v === "string" ? v : v?.names ? v.names.join(" / ") : v?.name ?? null;
    const ar = en ? placeLineage.names_ar?.[k]?.[en] : null;
    const label = en ? (ar ?? enAr(en)) : "لا كيان في المصدر";
    const yr = k === "modern" ? "اليوم" : yearLabel(Number(k));
    return `<li><span class="sub">${escapeHtml(yr)}</span> ${escapeHtml(label)}${!ar && en && !enArMap?.[en] ? ` <span class="sub">(بالإنجليزية في المصدر)</span>` : ""}</li>`;
  }).join("");
  return `<section class="card-sec place-info"><h3>تعريف</h3>${def}${types ? `<p>${types}</p>` : ""}` +
    `<details><summary>سيرته عبر الحدود (${escapeHtml(placeLineage._meta.years.length.toString())} سنة)</summary><ol class="lineage">${rows}</ol>` +
    `<p class="sub">الكيان هنا من حدود المصدر التاريخي عند إحداثيات الموضع وحدها، ولا يعني أن أهله عرفوا أنفسهم به. ${escapeHtml(placeLineage._meta.caution)}</p></details>` +
    `<p class="sub">التعريف من ويكي بيانات (CC0)، والسيرة من حدود Historical Basemaps (GPL-3) وNatural Earth.</p></section>`;
}
// رموز الموضع من ويكي بيانات: التراث، والشفيع، والدين، والنشيد، والشعار المكتوب، والعلم والشعار إحالةً بلا صور
const symName = (x) => (x.ar ? escapeHtml(x.ar) : `<span lang="en" dir="ltr">${escapeHtml(x.en)}</span>`);
function placeSymbolsHtml(f) {
  const s = placeSymbols?.places?.[placeId(f)];
  if (!s) return "";
  // الفئات بتعريف docs/SYMBOLS.md: دينية، ومدنية وسياسية، وثقافية وتراثية، وشعبية
  const names = (key) => s[key]?.length ? s[key].map(symName).join("، ") + (s[key].some((x) => !x.ar) ? ` <span class="sub">(بالإنجليزية في ويكي بيانات)</span>` : "") : "";
  const texts = (key) => s[key]?.length ? s[key].map((m) => `«<span lang="${escapeHtml(m.lang)}">${escapeHtml(m.text)}</span>»`).join("، ") : "";
  const commons = (file, label) => `<a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}" target="_blank" rel="noopener">${label}</a>`;
  const files = [s.flag?.[0] ? commons(s.flag[0], "العلم") : "", s.coat_of_arms?.[0] ? commons(s.coat_of_arms[0], "الشعار") : ""].filter(Boolean).join(" · ");
  const groups = [
    ["دينية", [["الدين", names("religion")], ["القديس الشفيع", names("patron_saint")]]],
    ["مدنية وسياسية", [["النشيد", names("anthem")], ["الشعار المكتوب", texts("motto")], ["العلم والشعار", files]]],
    ["ثقافية وتراثية", [["التصنيف التراثي", names("heritage")]]],
    ["شعبية", [["اللقب الشعبي", texts("nickname")]]],
  ].map(([g, rows]) => [g, rows.filter((r) => r[1])]).filter(([, rows]) => rows.length);
  if (!groups.length) return "";
  return `<section class="card-sec place-symbols"><h3>رموز الموضع</h3>` +
    groups.map(([g, rows]) => `<h4 class="sym-group">${g}</h4><dl class="card-dl">${rows.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${v}</dd>`).join("")}</dl>`).join("") +
    `<p class="sub">من ويكي بيانات (CC0) للكيان المربوط بالموضع، لا من الأطلس. غياب رمز هنا لا يعني غيابه. الصور غير معروضة لأن تراخيصها تختلف، والروابط للإحالة. الرموز الفكرية غير معروضة بعد لغياب معيار مكتوب لها.</p></section>`;
}
function placeCardBody(f) {
  const p = f.properties;
  const era = ERAS.find((x) => x.id === Number(p.era));
  return cardHead({
    title: p.name_ar, en: "", icon: "place",
    chips: [era ? chip(`الحقبة ${era.id}: ${era.label}`) : "", chip(COORD_SHORT[p.coord_status] ?? p.coord_status)].filter(Boolean),
  }) + aboutHtml([
    ["الموقع", escapeHtml(COORD_LABEL[p.coord_status] ?? p.coord_status)],
    ["في Pleiades", p.pleiades_id && p.pleiades_id !== "null" ? `<a href="https://pleiades.stoa.org/places/${encodeURIComponent(p.pleiades_id)}" target="_blank" rel="noopener">${escapeHtml(p.pleiades_title || p.pleiades_id)}</a>` : ""],
    ["في المصدر", p.source_name && p.source_name !== "null" ? escapeHtml(`${p.source_name}${p.source_country && !String(p.source_country).startsWith("wikidata") ? `، ${p.source_country}` : ""}`) : ""],
  ]) + placeInfoHtml(f) + placeSymbolsHtml(f) + alsoHtml();
}
function openPlaceCard(f) {
  const p = f.properties;
  markPoint(f.geometry.coordinates);
  if (map.getLayer("borders-highlight")) map.setFilter("borders-highlight", ["==", ["get", "NAME"], ""]);
  cardEntity = null;
  openedPlace = f;
  if (typeof passportNote === "function") passportNote("place", `${p.era}|${p.name_ar}`);
  ensurePlaceData();
  ensureEnAr().then(() => { if (openedPlace === f && !document.getElementById("card")?.hidden) openCard(placeCardBody(f)); });
  openCard(placeCardBody(f));
}
// أسماء الأقاليم الستة في سلسلة السكان الإقليمية، وأسماء الدول من أسماء Natural Earth العربية إن طابقت
const REGION_AR = { Africa: "أفريقيا", Asia: "آسيا", Europe: "أوروبا", "North and Central America": "أمريكا الشمالية والوسطى", "South America": "أمريكا الجنوبية", Oceania: "أوقيانوسيا" };
let modernAr = new Map();
const demoTitle = (p) => REGION_AR[p.name_en] ?? modernAr.get(p.name_en) ?? enAr(p.name_en);
function openDemoCard(f) {
  const p = f.properties;
  markPoint([Number(p._lon), Number(p._lat)]);
  if (map.getLayer("borders-highlight")) map.setFilter("borders-highlight", ["==", ["get", "NAME"], ""]);
  cardEntity = null;
  const region = p.level === "region";
  openCard(cardHead({
    title: demoTitle(p), en: "", icon: "demo",
    chips: [chip(`سنة ${yearLabel(Number(p.year))}`), chip(region ? "إقليم حديث التقسيم" : "دولة بحدودها الحديثة")],
    note: (region ? "الرقم لإقليم حديث التقسيم، وليس لحدود الحقبة." : "الرقم لأرض الدولة بحدودها الحديثة، لا لكيانات الحقبة.") + " ارتفاع العمود بالجذر التربيعي للسكان، بمقياس واحد لكل السنين.",
  }) + statsHtml([["نسمة", fmtBig(Number(p.population)), `${formatPop(p.population)} نسمة`]]) +
    aboutHtml([["المصدر", escapeHtml(demoMeta?.attribution ?? "")], ["ملاحظة", escapeHtml(demoMeta?.note ?? "")]]) + alsoHtml());
}

function fitTo(features, maxZoom) {
  if (!features.length || camLock.on) return;
  const bounds = new maplibregl.LngLatBounds();
  for (const f of features) bounds.extend(f.geometry.coordinates);
  map.fitBounds(bounds, { padding: fitPadding(), maxZoom, duration: 500 });
}
function pointerOn(layer) {
  map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
  map.on("mouseleave", layer, () => (map.getCanvas().style.cursor = ""));
}
// جلب مسبق لمحطة الزمن التالية أثناء التشغيل: يُحفظ نصها حتى يطلبها loadBorders فيجدها جاهزة، ثم يُمحى لئلا يحتل الذاكرة
const prefetched = new Map();
function prefetchText(url) {
  if (prefetched.has(url)) return;
  prefetched.set(url, fetch(url).then((r) => (r.ok ? r.text() : null)).catch(() => null));
}
async function getJson(url) {
  if (prefetched.has(url)) {
    const text = await prefetched.get(url);
    prefetched.delete(url);
    if (text) return JSON.parse(text);
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
function prefetchStop(key) {
  if (key == null) return;
  const modern = String(key) === "modern";
  prefetchText(modern ? "data/borders/modern_countries.geojson" : `data/borders/borders_${key}.geojson`);
  if (!modern) prefetchText(`data/borders/peoples_${key}.geojson`);
  labelData(key);
}

// ---------- الحقب ومواقعها ----------
// from وto مدة الحقبة كما في وصفها، ويُرسم بها شريط الزمن وتُعرف بها حقبة كل سنة حدود
const ERAS = [
  { id: 1, from: -4000, to: -1200, border: -4000, label: "الماء والاستقرار", file: "data/places_era1.geojson", desc: "الحقبة الأولى: وادي الرافدين ومصر القديمة (4000-1200 ق.م)." },
  { id: 2, from: -1200, to: -500, border: -1000, label: "الطرق والممالك", file: "data/places_era2.geojson", desc: "الحقبة الثانية: الطرق والممالك الأولى (1200-500 ق.م)." },
  { id: 3, from: -500, to: 300, border: -1, label: "الإمبراطوريات الكبرى", file: "data/places_era3.geojson", desc: "الحقبة الثالثة: الإمبراطوريات الكبرى (500 ق.م-300م)." },
  { id: 4, from: 300, to: 1000, border: 700, label: "الأديان الكبرى", file: "data/places_era4.geojson", desc: "الحقبة الرابعة: الأديان الكبرى وتشكّل العالم القديم المتأخر (300-1000م). مدن العصر الإسلامي (بغداد والبصرة وسامراء والقيروان والفسطاط) مواقع مدن حديثة، لا مواقع أثرية." },
  { id: 5, from: 1000, to: 1450, border: 1200, label: "التبادل العابر للقارات", file: "data/places_era5.geojson", desc: "الحقبة الخامسة: التبادل العابر للقارات (1000-1450م). مدن العالم الإسلامي (القاهرة وتونس وفاس وأصفهان وسمرقند وحلب ودلهي) مواقع مدن حديثة من Natural Earth، لا مواقع أثرية." },
  { id: 6, from: 1450, to: 1760, border: 1600, label: "الكشوف وتبادل العالم", file: "data/places_era6.geojson", desc: "الحقبة السادسة: الكشوف وتبادل العالم (1450-1760م). الحدود تقريبية لسنة 1600. المدن مراكز كبرى مختارة للحقبة، ومواقعها وأسماؤها من Natural Earth، وهي مواقع المدن الحديثة." },
  { id: 7, from: 1760, to: 1914, border: 1800, label: "الصناعة والمدينة", file: "data/places_era7.geojson", desc: "الحقبة السابعة: الصناعة والمدينة (1760-1914م). الحدود تقريبية لسنة 1800. المدن مراكز كبرى مختارة للحقبة، ومواقعها وأسماؤها من Natural Earth، وهي مواقع المدن الحديثة." },
  { id: 8, from: 1914, to: 2025, border: "modern", label: "الحروب العالمية والدولة الحديثة", file: "data/places_era8.geojson", desc: "الحقبة الثامنة: الحروب العالمية والدولة الحديثة (1914-2025م). الخريطة هنا حدود الدول اليوم من Natural Earth (ملك عام)، ويمكن اختيار حدود 1945 من القائمة. المواقع عواصم الدول اليوم من المصدر نفسه." },
];
// سنوات طبقة الحدود المتاحة (web/data/borders)، وتُختار بها الحقبة أو يدوياً من القائمة
const BORDER_YEARS = [-4000, -1000, -1, 700, 800, 900, 1000, 1200, 1279, 1600, 1800, 1914, 1945, 2010];
const yearLabel = (y) => (y < 0 ? `${-y} ق.م` : `${y}م`);
const COORD_LABEL = {
  "pleiades-representative": "إحداثيات من Pleiades (نقطة تمثيلية)",
  approximate: "إحداثيات تقديرية، لم تُطابَق بعد",
  "natural-earth-modern-city": "موقع المدينة الحديثة من Natural Earth (ملك عام)، لا موقع أثري",
  "wikidata-modern-city": "موقع المدينة من Wikidata (CC0)، لا موقع أثري",
};
const erasEl = document.getElementById("eras");
const descEl = document.getElementById("era-desc");
const warnEl = document.getElementById("era-warn");
const countEl = document.getElementById("count");

function markEra(id) {
  eraArc?.show(id);
}
const PRECISION_LABEL = { 1: "تقريبية", 2: "دقة متوسطة", 3: "محددة بالقانون الدولي" };
// طبقة الشعوب والقبائل: مضلعات يصنّفها ويكي بيانات شعوباً لا دولاً، ترسمها فوق الحدود بلون ونقط مختلفين.
// تقريبية كما في المصدر، ولا تُعدّ دولاً في الإحصاء ولا في الشواهد السياسية.
const PEOPLE_COLOR = "#7d4f8f";
let peoplesData = null;
// النفوذ الاسمي للخلافة: مضلع الدولة الفعلية بخط منقّط، لا ملء ولا ملكية (scripts/build_nominal.mjs)
async function loadNominal(key) {
  let data = { type: "FeatureCollection", features: [] };
  try { data = await getJson(`data/borders/nominal_${key}.geojson`); } catch {}
  if (map.getSource("nominal")) { map.getSource("nominal").setData(data); }
  else {
    map.addSource("nominal", { type: "geojson", data });
    map.addLayer({ id: "nominal-line", type: "line", source: "nominal", paint: { "line-color": "#2ED3B7", "line-width": 1.6, "line-dasharray": [1.2, 1.6], "line-opacity": 0.9 } });
  }
  for (const id of LAYER_GROUPS.borders) setVis(id, true);
}
// تهشير مائل للشعوب: انتماء بشري لا سيادة، فلا تُملأ مثل الدول
function peoplePattern() {
  if (map.hasImage("people-hatch")) return;
  const n = 12;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const ctx = c.getContext("2d");
  ctx.strokeStyle = PEOPLE_COLOR;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const d of [-n, 0, n]) { ctx.moveTo(d, n); ctx.lineTo(d + n, 0); }
  ctx.stroke();
  map.addImage("people-hatch", ctx.getImageData(0, 0, n, n));
}
async function loadPeoples(key) {
  let data;
  try { data = await getJson(`data/borders/peoples_${key}.geojson`); } catch { data = { type: "FeatureCollection", features: [] }; }
  peoplesData = data;
  setLayerCount("peoples", data.features.length ? `المضلعات: ${fmtInt(data.features.length)}` : "لا شيء في هذه السنة");
  if (map.getSource("peoples")) {
    map.getSource("peoples").setData(data);
  } else {
    peoplePattern();
    map.addSource("peoples", { type: "geojson", data });
    map.addLayer({ id: "peoples-fill", type: "fill", source: "peoples", paint: { "fill-pattern": "people-hatch", "fill-opacity": 0.8 } });
    map.addLayer({ id: "peoples-line", type: "line", source: "peoples", paint: { "line-color": PEOPLE_COLOR, "line-width": 1.2, "line-dasharray": [2, 2], "line-opacity": 0.85 } });
    pointerOn("peoples-fill");
  }
  for (const id of LAYER_GROUPS.peoples) setVis(id, true);
}

// ---------- الزمن: سنة واحدة تقود الحدود والأسماء والشعوب والمواقع والسكان والشواهد ----------
// سنوات الحدود المتاحة هي محطات الزمن، و«اليوم» آخرها. شريط الزمن وقائمة الحدود وأزرار الحقب والرحلات والعرض
// كلها تمرّ بـ loadBorders، فلا تجتمع حدود سنة مع مواقع حقبة أخرى أو سكانها.
const TIME_STOPS = [...BORDER_YEARS, "modern"];
const MODERN_YEAR = 2025; // موضع «اليوم» على الشريط، كما في scripts/config/spatial_rules.json
const time = { key: null, token: 0 };
const timeKey = (v) => (String(v) === "modern" ? "modern" : Number(v));
const yearOf = (k) => (String(k) === "modern" ? MODERN_YEAR : Number(k));
const eraOf = (k) => { const y = yearOf(k); return ERAS.find((e) => y >= e.from && y < e.to) ?? ERAS[ERAS.length - 1]; };
// طبقة السكان الأقرب إلى كل سنة حدود (r: الأقاليم الستة، c: الدول). 1914 و1945 لا طبقة قريبة منهما،
// فلا يُعرض لهما سكان بدل عرض أرقام سنة بعيدة. والسنة الفعلية للبيانات تُذكر في بطاقة الطبقة والبطاقة.
const DEMO_FOR_TIME = { "-4000": "r1", "-1000": "r2", "-1": "r3", 700: "r4", 1200: "r5", 1600: "r6", 1800: "r7", 2010: "c8", modern: "c8" };
const setLayerCount = (g, text) => { const el = document.getElementById(`lc-${g}`); if (el) el.textContent = text; };

// الانتقال بين سنتين تلاشٍ متقاطع: الخريطة السابقة تخفت والجديدة تظهر. ولا تُحرَّك الحدود من شكل إلى شكل،
// لأن الحدود الوسيطة تكون مختلَقة؛ والتلاشي يُري الفجوة بين الخريطتين ولا يملؤها بالتخمين.
const FADE_MS = 900;
const EMPTY_FC = { type: "FeatureCollection", features: [] };
let bordersShown = null;
let fadeRaf = 0;
// t من 0 إلى 1 يُضرب في عتامة كل طبقات الحدود
function bordersOpacity(t, fillOpacity) {
  map.setPaintProperty("borders-fill", "fill-opacity", t === 1 ? fillOpacity : ["*", t, fillOpacity]);
  map.setPaintProperty("borders-halo", "line-opacity", 0.28 * t);
  map.setPaintProperty("borders-line-approx", "line-opacity", 0.7 * t);
  map.setPaintProperty("borders-line", "line-opacity", 0.85 * t);
}
function crossfade(prev, fillOpacity) {
  cancelAnimationFrame(fadeRaf);
  if (!map.getSource("borders-prev")) {
    map.addSource("borders-prev", { type: "geojson", data: EMPTY_FC });
    const ec = entityColor(basemap.mode);
    map.addLayer({ id: "borders-prev-fill", type: "fill", source: "borders-prev", paint: { "fill-color": ec, "fill-opacity": 0 } }, "borders-fill");
    map.addLayer({ id: "borders-prev-line", type: "line", source: "borders-prev", paint: { "line-color": ec, "line-width": 1.1, "line-opacity": 0 } }, "borders-fill");
    setVis("borders-prev-fill", true);
    setVis("borders-prev-line", true);
  }
  map.getSource("borders-prev").setData(prev);
  const named = ["case", ["to-boolean", ["get", "NAME"]], 0.22, 0];
  const t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / FADE_MS);
    const e = t * t * (3 - 2 * t);
    bordersOpacity(e, fillOpacity);
    map.setPaintProperty("borders-prev-fill", "fill-opacity", ["*", 1 - e, named]);
    map.setPaintProperty("borders-prev-line", "line-opacity", 0.6 * (1 - e));
    if (t < 1) fadeRaf = requestAnimationFrame(step);
    else map.getSource("borders-prev").setData(EMPTY_FC);
  };
  fadeRaf = requestAnimationFrame(step);
}
async function loadBorders(key) {
  ensureDisputed();
  key = timeKey(key);
  const token = ++time.token;
  time.key = key;
  borderSelect.value = String(key);
  renderTime();
  updateCrisesFilter();
  const modern = key === "modern";
  const url = modern ? "data/borders/modern_countries.geojson" : `data/borders/borders_${key}.geojson`;
  let data, labels;
  try { [data, labels] = await Promise.all([getJson(url), labelData(key)]); } catch (err) { borderNoteEl.textContent = `تعذّر تحميل الحدود: ${err.message}`; return; }
  if (token !== time.token) return data; // طُلبت سنة أخرى أثناء التحميل
  // لون كل كيان من معرّفه في ويكي بيانات إن تحقق، وإلا من اسمه في المصدر
  const qids = new Map((labels?.labels ?? []).filter((l) => l.qid).map((l) => [l.en, l.qid]));
  for (const f of data.features) if (f.properties.NAME) f.properties._h = hueOf(qids.get(f.properties.NAME) ?? f.properties.NAME);
  // حكم من الأطلس لا من المصدر: قبل القرن العشرين لم تُرسم أكثر الحدود بمعاهدات، فتُرسم كلها تقريبية
  const approxAll = !modern && Number(key) < 1900;
  const namedFeats = data.features.filter((f) => f.properties.NAME);
  const preciseCount = namedFeats.filter((f) => f.properties.BORDERPRECISION === 3).length;
  const unnamedCount = data.features.length - namedFeats.length;
  borderNoteEl.textContent = modern
    ? `حدود الدول اليوم (${data.features.length} كياناً) من Natural Earth، ملك عام.`
    : `حدود سنة ${yearLabel(key)}: ${namedFeats.length} مضلعاً مسمّى، ` +
      (preciseCount ? `${preciseCount} منها يصفه المصدر بأنه محدد، و${namedFeats.length - preciseCount} تقريبي` : "كلها تقريبية في المصدر") +
      `${unnamedCount ? `، و${unnamedCount} أرضاً بلا كيان مسمّى` : ""}. المصدر: Historical Basemaps (GPL-3).` +
      (approxAll && preciseCount ? " قبل 1900 يرسم الأطلس كل الحدود تقريبية، لأن كثيراً منها لم يكن مرسوماً بمعاهدات آنذاك، والبطاقة تذكر وصف المصدر." : "");
  const named = ["to-boolean", ["get", "NAME"]];
  // قبل 1900 لا شيء يُرسم محدداً: شرط لا يتحقق (لا دقة سالبة في المصدر)
  const precise = ["==", ["get", "BORDERPRECISION"], approxAll ? -1 : 3];
  const fillOpacity = ["case", ["!", named], 0, precise, 0.3, 0.2];
  showLabels(key);
  if (map.getSource("borders")) {
    const prev = bordersShown;
    map.getSource("borders").setData(data);
    if (prev && prev !== data && !reduceMotion) crossfade(prev, fillOpacity); else bordersOpacity(1, fillOpacity);
    map.setFilter("borders-halo", ["all", named, ["!", precise]]);
    map.setFilter("borders-line-approx", ["all", named, ["!", precise]]);
    map.setFilter("borders-line", ["all", named, precise]);
    map.setFilter("borders-highlight", ["==", ["get", "NAME"], cardEntity?.kind === "state" ? cardEntity.name : ""]);
    if (map.getLayer("borders-disputed")) map.setFilter("borders-disputed", ["in", ["get", "NAME"], ["literal", disputedNames()]]);
  } else {
    map.addSource("borders", { type: "geojson", data });
    const before = map.getLayer("places") ? "places" : undefined;
    // الدقة ترسم اليقين: الحد المحدد خط متصل، والتقريبي (أو مجهول الدقة) خط متقطع فوق هالة ضبابية
    // تُري الحد منطقةً لا خطاً. والأرض التي لا يسمّي المصدر عليها كياناً تبقى بلا تعبئة ولا حد.
    const ec = entityColor(basemap.mode);
    map.addLayer({ id: "borders-fill", type: "fill", source: "borders", paint: { "fill-color": ec, "fill-opacity": fillOpacity } }, before);
    map.addLayer({
      id: "borders-halo", type: "line", source: "borders", filter: ["all", named, ["!", precise]],
      paint: { "line-color": ec, "line-opacity": 0.28, "line-width": ["interpolate", ["linear"], ["zoom"], 1, 4, 4, 10, 7, 22], "line-blur": ["interpolate", ["linear"], ["zoom"], 1, 3, 4, 8, 7, 18] },
    }, before);
    map.addLayer({ id: "borders-line-approx", type: "line", source: "borders", filter: ["all", named, ["!", precise]], paint: { "line-color": ec, "line-width": 1.1, "line-opacity": 0.7, "line-dasharray": [3, 3] } }, before);
    map.addLayer({ id: "borders-line", type: "line", source: "borders", filter: ["all", named, precise], paint: { "line-color": ec, "line-width": 1.4, "line-opacity": 0.85 } }, before);
    // المتنازع عليه: خط منقّط كهرماني فوق الحد، فيُرى أن الحد هنا ادعاء لا حكم
    map.addLayer({ id: "borders-disputed", type: "line", source: "borders", filter: ["in", ["get", "NAME"], ["literal", disputedNames()]], paint: { "line-color": "#2ed3b7", "line-width": 2, "line-opacity": 0.9, "line-dasharray": [1.2, 1.6] } }, before);
    map.addLayer({ id: "borders-highlight", type: "line", source: "borders", filter: ["==", ["get", "NAME"], ""], paint: { "line-color": HIGHLIGHT_COLOR[basemap.mode], "line-width": 3 } }, before);
    pointerOn("borders-fill");
    for (const id of LAYER_GROUPS.borders) setVis(id, true);
  }
  bordersShown = data;
  window.knotsOnTime?.();
  const names = new Set(namedFeats.map((f) => f.properties.NAME)).size;
  setLayerCount("borders", `الكيانات: ${fmtInt(names)}`);
  await loadPeoples(key);
  await loadNominal(key);
  if (token !== time.token) return data;
  const era = eraOf(key);
  markEra(era.id);
  descEl.textContent = era.desc;
  const places = await loadPlaces(era);
  if (token !== time.token) return data;
  loadDemography(DEMO_FOR_TIME[key] ?? "", { fit: false });
  ensureClaimPoints().then(() => { if (token === time.token) applyClaimView(); });
  const lit = LIGHTS_TIMES.has(String(key));
  setVis("lights", lit);
  setLayerCount("lights", lit ? "صورة سنة 2016" : "تُعرض عند 2010 واليوم");
  renderNow({ names, labels, places, era });
  // أثناء التشغيل الزمني تُجلب حدود المحطة التالية ولمّا تُطلب بعد، فتنتقل الخريطة بلا انتظار الشبكة
  if (playTimer) {
    const i = TIME_STOPS.findIndex((x) => String(x) === String(key));
    if (i >= 0 && i < TIME_STOPS.length - 1) prefetchStop(TIME_STOPS[i + 1]);
  }
  return data;
}
const placesCache = new Map();
let placesData = null;
async function loadPlaces(era) {
  if (!era.file) {
    setVis("places", false);
    countEl.textContent = "لا مواقع موثّقة لهذه الحقبة بعد.";
    warnEl.textContent = "";
    setLayerCount("places", "لا مواقع لهذه الحقبة");
    return null;
  }
  if (!placesCache.has(era.file)) placesCache.set(era.file, getJson(era.file));
  let data;
  try { data = await placesCache.get(era.file); } catch (err) { placesCache.delete(era.file); countEl.textContent = `تعذّر تحميل المواقع: ${err.message}`; return null; }
  // معرّف الموضع (كما في ملف الحقبة) يُحفظ في الخصائص، لأن MapLibre تعيد للمعالم معرّفاً رقمياً لا نصياً
  for (const f of data.features) if (f.properties._id === undefined) f.properties._id = f.id;
  placesData = data;
  const matched = data._meta?.matched ?? "";
  warnEl.textContent = matched ? `طابق Pleiades: ${matched}. المواقع التقديرية بمعيّن مفرّغ.` : "";
  countEl.textContent = `عدد المواقع: ${data.features.length}`;
  setLayerCount("places", `المواقع: ${fmtInt(data.features.length)}`);
  const source = map.getSource("places");
  if (source) {
    source.setData(data);
  } else {
    map.addSource("places", { type: "geojson", data });
    ensurePlaceIcons();
    map.addLayer({
      id: "places",
      type: "symbol",
      source: "places",
      layout: {
        "icon-image": ["concat", "pl-", PLACE_KIND_EXPR],
        "icon-size": ["interpolate", ["linear"], ["zoom"], 2, 0.62, 6, 1],
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    }, map.getLayer("demography") ? "demography" : map.getLayer("claim-halo") ? "claim-halo" : undefined);
    pointerOn("places");
  }
  setVis("places", true);
  return data;
}
// رمز الموقع بحسب نوعه من مصدر إحداثياته: موقع تاريخي في Pleiades (معيّن)، أو تقديري (معيّن مفرّغ)، أو مدينة قائمة اليوم
// من Natural Earth أو ويكي بيانات (دائرة بمركز). النوع من البيانات نفسها لا تصنيف يدوي.
const placeKind = (status) => (status === "approximate" ? "approx" : status === "pleiades-representative" ? "site" : "city");
const PLACE_KIND_EXPR = ["match", ["get", "coord_status"], "approximate", "approx", "pleiades-representative", "site", "city"];
const PLACE_KIND_LABEL = { site: "موقع تاريخي (Pleiades)", approx: "موقع تقديري الإحداثيات", city: "مدينة قائمة اليوم" };
function ensurePlaceIcons() {
  const draw = (name, fn) => {
    if (map.hasImage(`pl-${name}`)) return;
    const c = document.createElement("canvas");
    c.width = c.height = 36;
    const g = c.getContext("2d");
    fn(g);
    map.addImage(`pl-${name}`, g.getImageData(0, 0, 36, 36), { pixelRatio: 2 });
  };
  const diamond = (g) => { g.beginPath(); g.moveTo(18, 4); g.lineTo(32, 18); g.lineTo(18, 32); g.lineTo(4, 18); g.closePath(); };
  draw("site", (g) => { diamond(g); g.fillStyle = "#8a4b2a"; g.fill(); g.lineWidth = 4; g.strokeStyle = "#fffdf8"; g.stroke(); });
  draw("approx", (g) => { diamond(g); g.fillStyle = "rgba(255, 253, 248, 0.82)"; g.fill(); g.setLineDash([5, 3]); g.lineWidth = 3.5; g.strokeStyle = "#8a4b2a"; g.stroke(); });
  draw("city", (g) => {
    g.beginPath(); g.arc(18, 18, 12, 0, 2 * Math.PI); g.fillStyle = "#fffdf8"; g.fill(); g.lineWidth = 4; g.strokeStyle = "#2f4b7c"; g.stroke();
    g.beginPath(); g.arc(18, 18, 4.5, 0, 2 * Math.PI); g.fillStyle = "#2f4b7c"; g.fill();
  });
}
// الحقبة من أزرارها: زمنها، ثم تقريب إلى مواقعها
async function loadEra(era) {
  await loadBorders(era.border);
  if (era.file && placesCache.has(era.file)) {
    try { fitTo((await placesCache.get(era.file)).features, 6); } catch {}
  }
}
const borderSelect = document.getElementById("border-select");
const borderNoteEl = document.getElementById("border-note");
borderSelect.innerHTML = `<option value="modern">الدول اليوم (Natural Earth)</option>` + BORDER_YEARS.map((y) => `<option value="${y}">${escapeHtml(yearLabel(y))}</option>`).join("");
borderSelect.addEventListener("change", () => loadBorders(borderSelect.value));
// قوس الحقب: الحقب الثماني على قوس تُديره اليد أو الأسهم، والحقبة المركّزة يظهر وصفها.
// «ادخل الحقبة» والنقر على بطاقة يستدعيان loadEra نفسها، فلا منطق مكرر. الحقبة المحمّلة في الخريطة
// تُعلَّم (aria-pressed)، ويدور القوس إليها حين يغيّرها الشريط الزمني.
let eraArc = null;
const eraSpan = (e) => `${yearLabel(e.from)} – ${yearLabel(e.to)}`;
function buildEraArc() {
  const track = erasEl;
  const root = document.getElementById("eras-arc");
  const titleEl = document.getElementById("era-title");
  const spanEl = document.getElementById("era-span");
  const dotsEl = document.getElementById("era-dots");
  const enterEl = document.getElementById("era-enter");
  const n = ERAS.length;
  // ألوان الحقب من القديم (رملي ذهبي) إلى الحديث (أخضر مزرق)، كما في المكعّب
  const stops = [[204, 150, 74], [196, 100, 56], [150, 92, 170], [56, 150, 142]];
  const ramp = (t) => { const x = t * (stops.length - 1); const i = Math.min(Math.floor(x), stops.length - 2); const f = x - i; return stops[i].map((c, j) => Math.round(c + (stops[i + 1][j] - c) * f)); };
  const S = { spacing: 13, activeScale: 1.32, inactiveScale: 0.86, inactiveOpacity: 0.78, lift: 26, tilt: 1 };
  let R = 220, pos = 0, target = 0, raf = 0, shown = -1, loaded = -1, moved = false, drag = null, dragEnd = 0;
  const cards = ERAS.map((e, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "arc-card";
    b.dataset.era = String(e.id);
    b.setAttribute("aria-pressed", "false");
    b.setAttribute("aria-label", `${e.label}، ${eraSpan(e)}`);
    const [r, g, bl] = ramp(i / (n - 1));
    b.style.background = `linear-gradient(160deg, rgb(${Math.min(255, r + 40)},${Math.min(255, g + 40)},${Math.min(255, bl + 40)}), rgb(${r},${g},${bl}) 55%, rgb(${Math.round(r * .62)},${Math.round(g * .62)},${Math.round(bl * .62)}))`;
    b.innerHTML = `<span class="no">${String(e.id).padStart(2, "0")}</span><span class="yr">${escapeHtml(eraSpan(e))}</span>`;
    b.addEventListener("click", () => { if (performance.now() - dragEnd < 300) return; go(i); loadEra(e); });
    track.appendChild(b);
    dotsEl.appendChild(document.createElement("i"));
    return b;
  });

  function render() {
    cards.forEach((el, i) => {
      const d = i - pos; // موجب: أحدث من المركّزة، ويُرسم إلى اليسار (الزمن يسير من اليمين إلى اليسار)
      const a = (d * S.spacing * Math.PI) / 180;
      const x = -R * Math.sin(a);
      const y = R * (1 - Math.cos(a)) + (Math.abs(d) < 1 ? -S.lift * (1 - Math.abs(d)) : 0);
      const near = Math.max(0, 1 - Math.abs(d));
      const sc = S.inactiveScale + (S.activeScale - S.inactiveScale) * near;
      const op = Math.abs(d) > 3.5 ? Math.max(0, S.inactiveOpacity * (4.5 - Math.abs(d))) : S.inactiveOpacity + (1 - S.inactiveOpacity) * near;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(-d * S.spacing * S.tilt).toFixed(2)}deg) scale(${sc.toFixed(3)})`;
      el.style.opacity = op.toFixed(3);
      el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
    });
    const idx = Math.round(Math.max(0, Math.min(n - 1, pos)));
    if (idx !== shown) {
      shown = idx;
      const e = ERAS[idx];
      titleEl.textContent = e.label;
      spanEl.textContent = eraSpan(e);
      descEl.textContent = e.desc;
      [...dotsEl.children].forEach((d, j) => d.classList.toggle("on", j === idx));
      cards.forEach((b, j) => { b.tabIndex = j === idx ? 0 : -1; });
    }
    enterEl.disabled = idx === loaded;
    enterEl.textContent = idx === loaded ? "في الخريطة" : "ادخل الحقبة";
  }
  function tick() {
    const d = target - pos;
    if (Math.abs(d) < 0.001) { pos = target; render(); raf = 0; return; }
    pos += d * 0.16;
    render();
    raf = requestAnimationFrame(tick);
  }
  function go(i) {
    target = Math.max(0, Math.min(n - 1, i));
    if (reduceMotion) { pos = target; render(); return; }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function layout() {
    const w = track.clientWidth;
    if (w < 120) return; // مطويّة: تُحسب عند ظهورها (ResizeObserver)
    R = Math.round(Math.min(260, w * 0.62));
    track.style.setProperty("--cw", `${Math.round(Math.min(120, w * 0.3))}px`);
    render();
  }
  function show(id) {
    const i = ERAS.findIndex((e) => e.id === Number(id));
    loaded = i;
    cards.forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
    if (i >= 0) go(i);
    else render();
  }

  root.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => go(Math.round(target) + Number(b.dataset.step))));
  enterEl.addEventListener("click", () => loadEra(ERAS[Math.round(Math.max(0, Math.min(n - 1, target)))]));
  track.addEventListener("keydown", (e) => {
    // اتجاه الصفحة عربي: السهم الأيسر يتقدّم في الزمن
    if (e.key === "ArrowLeft") { e.preventDefault(); go(Math.round(target) + 1); }
    if (e.key === "ArrowRight") { e.preventDefault(); go(Math.round(target) - 1); }
  });
  track.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    cancelAnimationFrame(raf); raf = 0;
    moved = false;
    drag = { x0: e.clientX, p0: pos, x: e.clientX, t: performance.now(), v: 0 };
  });
  track.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x0;
    if (!moved && Math.abs(dx) > 6) { moved = true; track.setPointerCapture(e.pointerId); track.classList.add("drag"); }
    if (!moved) return;
    const per = (R * S.spacing * Math.PI) / 180;
    pos = target = Math.max(-0.4, Math.min(n - 0.6, drag.p0 - dx / per));
    const now = performance.now();
    drag.v = (e.clientX - drag.x) / Math.max(1, now - drag.t);
    drag.x = e.clientX; drag.t = now;
    render();
  });
  const endDrag = () => {
    if (!drag) return;
    const wasMoved = moved, v = drag.v;
    drag = null;
    track.classList.remove("drag");
    if (!wasMoved) return;
    dragEnd = performance.now(); // النقرة التي تلي السحب تُتجاهل، أما لوحة المفاتيح فلا
    // يستقر القوس على أقرب حقبة بعد زخم الرمية
    const per = (R * S.spacing * Math.PI) / 180;
    go(Math.round(pos - (v * 180) / per));
  };
  track.addEventListener("pointerup", endDrag);
  track.addEventListener("pointercancel", endDrag);
  if (window.ResizeObserver) new ResizeObserver(layout).observe(track);
  else layout();
  return { show };
}
eraArc = buildEraArc();

// ---------- السكان ----------
const DEMO = [
  { key: "r1", label: "إقليمي: ٤٠٠٠–١٢٠٠ ق.م (سنة ٢٠٠٠ ق.م)", file: "data/demography_regional_era1.geojson" },
  { key: "r2", label: "إقليمي: ١٢٠٠–٥٠٠ ق.م (سنة ١٠٠٠ ق.م)", file: "data/demography_regional_era2.geojson" },
  { key: "r3", label: "إقليمي: ٥٠٠ ق.م–٣٠٠م (سنة ١م)", file: "data/demography_regional_era3.geojson" },
  { key: "r4", label: "إقليمي: ٣٠٠–١٠٠٠م (سنة ٧٠٠)", file: "data/demography_regional_era4.geojson" },
  { key: "r5", label: "إقليمي: ١٠٠٠–١٤٥٠م (سنة ١٢٠٠)", file: "data/demography_regional_era5.geojson" },
  { key: "r6", label: "إقليمي: ١٤٥٠–١٧٦٠م (سنة ١٦٠٠)", file: "data/demography_regional_era6.geojson" },
  { key: "r7", label: "إقليمي: ١٧٦٠–١٩١٤م (سنة ١٨٠٠)", file: "data/demography_regional_era7.geojson" },
  { key: "c6", label: "بحسب الدولة: سنة ١٧٠٠", file: "data/demography_era6.geojson" },
  { key: "c7", label: "بحسب الدولة: سنة ١٨٠٠", file: "data/demography_era7.geojson" },
  { key: "c8", label: "بحسب الدولة: سنة ٢٠٠٨", file: "data/demography_era8.geojson" },
];
const demoSelect = document.getElementById("demo-select");
const demoNoteEl = document.getElementById("demo-note");
demoSelect.innerHTML = `<option value="">بدون طبقة سكان</option>` + DEMO.map((d) => `<option value="${d.key}">${escapeHtml(d.label)}</option>`).join("");
const formatPop = (n) => Number(n).toLocaleString("ar-u-nu-latn");

// السكان أعمدة: قاعدة ثابتة لكل نقطة (أعرض للأقاليم الستة من الدول)، وارتفاع بالجذر التربيعي للسكان بمقياس واحد لكل السنين،
// فتُقارن السنوات ببعضها ولا تُضخَّم أرقام الحقب الأولى. والرقم الدقيق في البطاقة.
const DEMO_M_PER_ROOT = 25; // متر لكل جذر نسمة: مليون ← 25 كم، مئة مليون ← 250 كم، مليار ← 790 كم
function demoColumns(data) {
  const ring = (lon, lat, km) => {
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      pts.push([lon + (km / (111.32 * Math.cos((lat * Math.PI) / 180))) * Math.cos(a), lat + (km / 110.57) * Math.sin(a)]);
    }
    return [pts];
  };
  return {
    type: "FeatureCollection",
    features: data.features.map((f) => {
      const [lon, lat] = f.geometry.coordinates;
      const km = f.properties.level === "region" ? 420 : 110;
      return { type: "Feature", properties: { ...f.properties, _lon: lon, _lat: lat, _h: Math.round(Math.sqrt(Number(f.properties.population)) * DEMO_M_PER_ROOT) }, geometry: { type: "Polygon", coordinates: ring(lon, lat, km) } };
    }),
  };
}
let demoMeta = null;
let demoColumnsData = null;
// MapLibre لا تُرجع أعمدة fill-extrusion في queryRenderedFeatures على الكرة، فيُختبر النقر هندسياً: قاعدة العمود على الشاشة
// ونصف قطرها المسقط (ولا يقلّ عن 12 بكسلاً)، ويُستبعد ما خلف الكرة (أبعد من 85° عن مركز النظر)
function demoHitAt(point) {
  if (!demoColumnsData || !map.getLayer("demography") || map.getLayoutProperty("demography", "visibility") !== "visible") return null;
  const c = map.getCenter();
  const rad = Math.PI / 180;
  let best = null;
  for (const f of demoColumnsData.features) {
    const lon = Number(f.properties._lon), lat = Number(f.properties._lat);
    const cosD = Math.sin(lat * rad) * Math.sin(c.lat * rad) + Math.cos(lat * rad) * Math.cos(c.lat * rad) * Math.cos((lon - c.lng) * rad);
    if (cosD < Math.cos(85 * rad)) continue;
    const q = map.project([lon, lat]);
    const edge = map.project(f.geometry.coordinates[0][0]);
    const r = Math.max(12, Math.hypot(edge.x - q.x, edge.y - q.y));
    const d = Math.hypot(q.x - point.x, q.y - point.y);
    if (d <= r && (!best || d < best.d)) best = { d, f };
  }
  return best?.f ?? null;
}
let demoData = null;
let demoRequest = 0;
// fit: تقريب إلى نقاط الطبقة حين يختارها القارئ من القائمة، لا حين تتبع الزمن
async function loadDemography(key, { fit = true } = {}) {
  const req = ++demoRequest;
  demoSelect.value = key || "";
  if (!key) {
    setVis("demography", false);
    demoNoteEl.textContent = "";
    demoMeta = null;
    setLayerCount("demography", "لا طبقة قريبة من هذه السنة");
    return;
  }
  const demo = DEMO.find((d) => d.key === key);
  let data;
  try { data = await getJson(demo.file); } catch (err) { demoNoteEl.textContent = `تعذّر تحميل طبقة السكان: ${err.message}`; return; }
  if (req !== demoRequest) return;
  const m = data._meta;
  demoMeta = m;
  demoData = data;
  const unit = m.countries ? `${m.countries} دولة` : "6 أقاليم";
  demoNoteEl.innerHTML = `سنة ${escapeHtml(m.year)}، ${unit}.<span class="research-only"> ${escapeHtml(m.note)}</span>`;
  setLayerCount("demography", `بيانات سنة ${yearLabel(Number(m.year))}`);
  const columns = demoColumns(data);
  demoColumnsData = columns;
  const source = map.getSource("demography");
  if (source) {
    source.setData(columns);
  } else {
    map.addSource("demography", { type: "geojson", data: columns });
    map.addLayer({
      id: "demography",
      type: "fill-extrusion",
      source: "demography",
      paint: {
        "fill-extrusion-color": ["interpolate", ["linear"], ["get", "_h"], 0, "#f1c27d", 300000, "#e0913f", 900000, "#c4572a"],
        "fill-extrusion-height": ["get", "_h"],
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": 0.88,
      },
    }, map.getLayer("claim-halo") ? "claim-halo" : undefined);
    pointerOn("demography");
  }
  setVis("demography", true);
  if (fit) fitTo(data.features, 3);
}
demoSelect.addEventListener("change", () => {
  if (demoSelect.value) { userOff.delete("demography"); syncLayerInputs(); }
  loadDemography(demoSelect.value);
});

// ---------- الادعاءات بحسب الحقبة ----------
const claimsEl = document.getElementById("claims-eras");
const claimsListEl = document.getElementById("claims-list");

// المجالات (web/data/domains.json): مجال كل ادعاء، ويُعرض شارةً في بطاقات الشواهد
let domainData = null;
const domainsReady = getJson("data/domains.json").then((d) => { domainData = d; renderDomainButtons(); return d; }).catch(() => null);
const domainName = (id) => domainData?.domains.find((d) => d.id === id)?.ar ?? id;
function domainChips(id) {
  const ds = domainData?.claims[id];
  return ds?.length ? `<span class="chips dom-chips">${ds.map((d) => chip(domainName(d), "dom")).join("")}</span>` : "";
}
// تقييم المصدر والمعلومة (web/data/grading.json، من verification/GRADING.md): حرف لموثوقية المصدر (A–F)
// ورقم لصحة المعلومة (1–6) بنطاقها: واقعة، أو نسبة قول إلى صاحبه. الدرجتان لا تُدمجان، ولكل منهما سبب مكتوب
let gradingData = null;
const gradingReady = getJson("data/grading.json").then((d) => { gradingData = d; return d; }).catch(() => null);
function gradeOf(id) {
  const g = gradingData?.claims?.[id];
  const s = g && gradingData.sources[g.source];
  return s ? { ...g, src: s.grade, src_why: s.why, src_status: s.status } : null;
}
const gradeLabel = (g) => `${gradingData.scale.source[g.src]} · ${gradingData.scale.info[g.scope][g.info]}`;
function gradeChip(id) {
  const g = gradeOf(id);
  if (!g) return "";
  return `<span class="chip grade grade-${g.info}" title="${escapeHtml(`${gradeLabel(g)}. ${gradingData.scale.scope_note[g.scope]}`)}"><b dir="ltr">${g.src}${g.info}</b> ${escapeHtml(gradingData.scale.info[g.scope][g.info])}</span>`;
}
function gradeDetails(id) {
  const g = gradeOf(id);
  if (!g) return "";
  const sc = gradingData.scale;
  // الحالة المعروضة أضعف الحالتين (المصدر والمعلومة): مسودة، ثم مراجعة مفوَّضة، ثم مراجعة صاحب المشروع
  const RANK = { model_draft: 0, delegated_review: 1, reviewed: 2 };
  const status = (RANK[g.status] ?? 0) <= (RANK[g.src_status] ?? 0) ? g.status : g.src_status;
  const rev = (r, what) => !r ? "" : r.agree
    ? `<li class="sub">${what}: اتفق التقييمان المستقلان.</li>`
    : `<li class="sub">${what}: قدّر التقييم الثاني <b dir="ltr">${escapeHtml(r.second)}</b>، والحسم: ${escapeHtml(r.resolution)}</li>`;
  const s = gradingData.sources[g.source];
  return `<details class="grade-why"><summary>التقييم <b dir="ltr">${g.src}${g.info}</b>: ${escapeHtml(gradeLabel(g))}</summary>` +
    `<ul class="gap-list"><li><b>المصدر (${g.src}):</b> ${escapeHtml(g.src_why)}</li><li><b>المعلومة (${g.info}):</b> ${escapeHtml(g.why)}</li>` +
    `<li>${escapeHtml(sc.scope_note[g.scope])}.</li>${rev(s?.review, "المصدر")}${rev(g.review, "المعلومة")}</ul>` +
    `<p class="sub">${escapeHtml(sc.status[status] ?? sc.status.model_draft)}.</p></details>`;
}
function claimHtml(c, extra = "") {
  return `<div class="ev ${extra}">${escapeHtml(c.statement)}${domainChips(c.id)}${gradeChip(c.id)}` +
    `<div class="sub">${escapeHtml(c.attributed_to)}</div>` +
    `<details class="research-only"><summary class="sub">الاقتباس والتحفّظ والتقييم</summary>` +
    `<div class="src-quote">“${escapeHtml(c.quote)}”</div>${contextHtml(c)}<div class="sub">تحفّظ: ${escapeHtml(c.hedge)}</div>${gradeDetails(c.id)}${claimToolsHtml(c)}</details></div>`;
}
// تصفّح المجالات: ادعاءات مجال واحد في كل الحقب
const claimsDomainsEl = document.getElementById("claims-domains");
function renderDomainButtons() {
  if (!claimsDomainsEl || !domainData) return;
  claimsDomainsEl.replaceChildren(...domainData.domains.map((d) => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.domain = d.id;
    b.title = d.hint;
    b.textContent = `${d.ar} (${fmtInt(domainData.counts[d.id] ?? 0)})`;
    b.addEventListener("click", () => loadDomainClaims(d.id));
    return b;
  }));
}
async function loadDomainClaims(dom) {
  for (const b of claimsDomainsEl.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.domain === dom));
  claimsListEl.textContent = "جارٍ التحميل...";
  try {
    const index = await getJson("data/claims_index.json");
    await gradingReady;
    const all = (await Promise.all(index.map((x) => getJson(`data/claims_era${x.era}.json`).then((d) => d.claims.map((c) => ({ ...c, era: x.era })))))).flat();
    const hit = all.filter((c) => (domainData?.claims[c.id] ?? []).includes(dom));
    claimsListEl.innerHTML = `<p class="sub">مجال «${escapeHtml(domainName(dom))}»: ${fmtInt(hit.length)} ادعاءً في كل الحقب. ${escapeHtml(domainData._meta.status)}.</p>` +
      (hit.length ? hit.map((c) => claimHtml(c)).join("") : "<p>لا ادعاءات موثّقة في هذا المجال بعد.</p>");
  } catch (err) {
    claimsListEl.textContent = `تعذّر تحميل الادعاءات: ${err.message}`;
  }
}
async function loadClaims(n) {
  for (const b of claimsDomainsEl?.querySelectorAll("button") ?? []) b.setAttribute("aria-pressed", "false");
  claimsListEl.textContent = "جارٍ التحميل...";
  try {
    const data = await getJson(`data/claims_era${n}.json`);
    await gradingReady;
    claimsListEl.innerHTML = `<p class="sub">${escapeHtml(data._meta.status)} (${data._meta.count})</p>` +
      (data.claims.length ? data.claims.map((c) => claimHtml(c)).join("") : "<p>لا ادعاءات موثّقة لهذه الحقبة بعد.</p>");
  } catch (err) {
    claimsListEl.textContent = `تعذّر تحميل الادعاءات: ${err.message}`;
  }
  for (const btn of claimsEl.querySelectorAll("button")) btn.setAttribute("aria-pressed", String(Number(btn.dataset.claims) === n));
}
// أزرار الحقب تُبنى من الفهرس الذي يولّده scripts/build_claims.mjs.
getJson("data/claims_index.json").then((index) => {
  for (const { era: n, count } of index) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = `الحقبة ${n} (${count})`;
    btn.dataset.claims = n;
    btn.setAttribute("aria-pressed", "false");
    btn.addEventListener("click", () => loadClaims(n));
    claimsEl.appendChild(btn);
  }
}).catch((err) => { claimsListEl.textContent = `تعذّر تحميل فهرس الادعاءات: ${err.message}`; });

// ---------- أماكن الادعاءات ----------
const claimMapBtn = document.getElementById("claim-map-btn");
let claimPoints = null;
let claimPointsReady = null;
// ما يُعرض من أماكن الادعاءات: ادعاءات حقبة الزمن الحالي، إلا إذا اختارت سُنّة أو رحلة أو زرّ «كلها» غير ذلك
const claimView = { override: false, filter: null, sunna: null, sig: "" };
// دور كل ادعاء في السنن: claimId ← { sup: [معرّفات السنن التي يؤيدها], lim: [التي يقيّدها] }، من data/sunan.json
const claimSunnaRoles = new Map();
let sunanReady = null;

function ensureClaimPoints() {
  claimPointsReady ??= (async () => {
    try { claimPoints = await getJson("data/claim_points.geojson"); } catch { claimPointsReady = null; return false; }
    await loadSunan(); // أدوار الادعاءات في السنن قبل تلوين أماكنها
    // حقب ادعاءات كل مكان، ليُصفّى بها بحسب الزمن، والسنن التي تؤيدها ادعاؤه أو تقيّدها، ليُلوَّن بدوره في السُّنّة المختارة
    for (const f of claimPoints.features) {
      const cs = JSON.parse(f.properties.claims);
      f.properties.eras = `,${[...new Set(cs.map((c) => c.era))].join(",")},`;
      const roles = cs.map((c) => claimSunnaRoles.get(c.id) ?? { sup: [], lim: [] });
      f.properties.sup = `,${[...new Set(roles.flatMap((r) => r.sup))].join(",")},`;
      f.properties.lim = `,${[...new Set(roles.flatMap((r) => r.lim))].join(",")},`;
    }
    map.addSource("claim-points", { type: "geojson", data: claimPoints });
    const radius = ["+", 8, ["*", 1.8, ["get", "count"]]];
    // هالة تنبض حول أماكن الشواهد لتُميَّز عن المواقع؛ ساكنة لمن يفضّل تقليل الحركة
    map.addLayer({ id: "claim-halo", type: "circle", source: "claim-points", layout: { visibility: "none" }, paint: { "circle-radius": ["+", radius, 4], "circle-color": cssVar("--evidence"), "circle-opacity": reduceMotion ? 0.22 : 0.3, "circle-blur": 0.35 } });
    map.addLayer({
      id: "claim-points",
      type: "circle",
      source: "claim-points",
      layout: { visibility: "none" },
      paint: {
        "circle-radius": radius,
        "circle-color": cssVar("--evidence"),
        "circle-opacity": 0.82,
        "circle-stroke-color": "#fffdf8",
        "circle-stroke-width": 2,
      },
    });
    pointerOn("claim-points");
    claimRadius = radius;
    return true;
  })();
  return claimPointsReady;
}
// النبض: ثلاث نبضات كلما تغيّر ما يُعرض من أماكن الشواهد، ثم هالة ساكنة. نبض لا ينتهي كان يُبقي الخريطة ترسم بلا توقف
// (فلا تبلغ حال «idle» أبداً، ويُستهلك المعالج الرسومي بلا قارئ)، فصار نبضاً قصيراً يلفت النظر ثم تسكن الخريطة.
// النبضة تتسع وتخفت بانتقالات MapLibre. وتبقى الهالة ساكنة لمن يفضّل تقليل الحركة.
let claimRadius = null, pulseLeft = 0, pulseTimer = 0;
const HALO_STATIC_OPACITY = 0.3;
function haloStatic() {
  if (!map.getLayer("claim-halo") || !claimRadius) return;
  for (const k of ["circle-radius", "circle-opacity"]) map.setPaintProperty("claim-halo", `${k}-transition`, { duration: 0, delay: 0 });
  map.setPaintProperty("claim-halo", "circle-radius", ["+", claimRadius, 4]);
  map.setPaintProperty("claim-halo", "circle-opacity", HALO_STATIC_OPACITY);
}
function pulseBurst(n = 3) {
  if (reduceMotion || !claimRadius) return;
  pulseLeft = n;
  if (pulseTimer) return;
  const tick = () => {
    pulseTimer = 0;
    if (pulseLeft <= 0 || document.hidden || map.getLayoutProperty("claim-halo", "visibility") !== "visible") { pulseLeft = 0; haloStatic(); return; }
    pulseLeft--;
    for (const k of ["circle-radius", "circle-opacity"]) map.setPaintProperty("claim-halo", `${k}-transition`, { duration: 0, delay: 0 });
    map.setPaintProperty("claim-halo", "circle-radius", ["+", claimRadius, 3]);
    map.setPaintProperty("claim-halo", "circle-opacity", 0.45);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      for (const k of ["circle-radius", "circle-opacity"]) map.setPaintProperty("claim-halo", `${k}-transition`, { duration: 1500, delay: 0 });
      map.setPaintProperty("claim-halo", "circle-radius", ["+", claimRadius, 16]);
      map.setPaintProperty("claim-halo", "circle-opacity", 0);
    }));
    pulseTimer = setTimeout(tick, 2000);
  };
  tick();
}
// لون مكان الشاهد: محايد في عرض الحقبة، وفي السُّنّة المختارة (أو رحلتها) بدوره فيها: مؤيد، أو مقيِّد، أو الاثنان معاً
// (تعبئة المؤيد وحلقة المقيِّد)، لأن المكان الواحد قد يحمل ادعاءات بدورين
function claimRolePaint(sunna) {
  const ev = cssVar("--evidence"), lim = cssVar("--limit");
  if (!sunna) return { color: ev, stroke: "#fffdf8", width: 2 };
  const S = ["in", `,${sunna},`, ["get", "sup"]], L = ["in", `,${sunna},`, ["get", "lim"]];
  return { color: ["case", S, ev, L, lim, ev], stroke: ["case", ["all", S, L], lim, "#fffdf8"], width: ["case", ["all", S, L], 4, 2] };
}
const eraClaimFilter = () => ["in", `,${eraOf(time.key ?? "modern").id},`, ["get", "eras"]];
function applyClaimView() {
  if (!map.getLayer("claim-points")) return;
  const filter = claimView.override ? claimView.filter : eraClaimFilter();
  for (const id of LAYER_GROUPS.claims) map.setFilter(id, filter);
  const paint = claimRolePaint(claimView.override ? claimView.sunna : null);
  map.setPaintProperty("claim-points", "circle-color", paint.color);
  map.setPaintProperty("claim-points", "circle-stroke-color", paint.stroke);
  map.setPaintProperty("claim-points", "circle-stroke-width", paint.width);
  map.setPaintProperty("claim-halo", "circle-color", paint.color);
  for (const id of LAYER_GROUPS.claims) setVis(id, true);
  // نبضات الانتباه عند تغيّر ما يُعرض من أماكن (السُّنّة أو الفلتر)، لا عند كل تغيّر في الزمن
  const sig = JSON.stringify([filter, claimView.override ? claimView.sunna : null]);
  if (sig !== claimView.sig) { claimView.sig = sig; pulseBurst(); }
  if (claimView.override) { setLayerCount("claims", claimView.filter ? "مختارة" : "كلها"); return; }
  const id = `,${eraOf(time.key ?? "modern").id},`;
  const n = claimPoints.features.filter((f) => f.properties.eras.includes(id)).length;
  setLayerCount("claims", n ? `الأماكن في الحقبة: ${fmtInt(n)}` : "لا أماكن في هذه الحقبة");
}
// show=false يعيد العرض إلى ادعاءات الحقبة الحالية. وsunna تلوّن الأماكن بدورها في تلك السُّنّة
function showClaimPoints(show, filter = null, sunna = null) {
  claimView.override = show;
  claimView.filter = show ? filter : null;
  claimView.sunna = show ? sunna : null;
  applyClaimView();
  claimMapBtn.setAttribute("aria-pressed", String(show && !filter));
}
claimMapBtn.addEventListener("click", async () => {
  if (!(await ensureClaimPoints())) return;
  const show = claimMapBtn.getAttribute("aria-pressed") !== "true";
  clearSunna();
  showClaimPoints(show);
  if (show) fitTo(claimPoints.features, 4);
});

// ---------- السلاسل الاقتصادية (Maddison 2023، web/data/econ) ----------
// خط زمني بمحور واحد لوغاريتمي، والماضي على اليمين كشريط الزمن. سلسلتان ملونتان على الأكثر، والعالم مرجع رمادي متقطع.
// الألوان مفحوصة بمدقق الألوان على سطح اللوحة الداكن (#0B1630): نطاق الإضاءة، والتمييز لعمى الألوان، والتباين.
const ECON_COLORS = ["#BF8A2E", "#3B8FD0"];
const econCache = new Map();
const econData = (file) => { if (!econCache.has(file)) econCache.set(file, getJson(`data/econ/${file}`).catch(() => null)); return econCache.get(file); };
function econChartHtml(all, meta, from = null) {
  const W = 340, H = 168, L = 14, R = 52, T = 10, B = 24;
  // سلسلة تبدأ بنقاط متفرقة قبل 1820 تضغط القرنين الأخيرين في شريط ضيق؛ فيبدأ الرسم من 1820 وتبقى الأقدم في الجدول
  const lines = all.map((l) => ({ ...l, pts: from ? l.pts.filter((p) => p[0] >= from) : l.pts }));
  const pts = lines.flatMap((l) => l.pts);
  if (!pts.length) return "";
  const y0 = Math.min(...pts.map((p) => p[0])), y1 = Math.max(...pts.map((p) => p[0]));
  const v0 = Math.min(...pts.map((p) => p[1])), v1 = Math.max(...pts.map((p) => p[1]));
  const lo = Math.log10(Math.max(100, v0 * 0.85)), hi = Math.log10(v1 * 1.15);
  const x = (yr) => W - R - ((yr - y0) / Math.max(1, y1 - y0)) * (W - L - R); // الماضي يميناً
  const y = (v) => T + (1 - (Math.log10(v) - lo) / (hi - lo)) * (H - T - B);
  const ticks = [300, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000].filter((v) => Math.log10(v) >= lo && Math.log10(v) <= hi);
  const grid = ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="eg"/><text x="${W - R + 10}" y="${(y(v) + 3).toFixed(1)}" class="et">${fmtInt(v)}</text>`).join("");
  const span = y1 - y0, step = span > 1500 ? 500 : span > 400 ? 100 : 50;
  const xt = [];
  for (let yr = Math.ceil(y0 / step) * step; yr <= y1; yr += step) xt.push(yr);
  const xaxis = xt.map((yr) => `<text x="${x(yr).toFixed(1)}" y="${H - 8}" class="et" text-anchor="middle">${yr}</text>`).join("");
  const now = Number(time.key);
  const nowLine = Number.isFinite(now) && now >= y0 && now <= y1 ? `<line x1="${x(now).toFixed(1)}" x2="${x(now).toFixed(1)}" y1="${T}" y2="${H - B}" class="enow"/>` : "";
  const paths = lines.map((l) => {
    const d = l.pts.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
    // نقطة على كل قيمة لا تجاورها قيمة السنة السابقة: تقدير منفرد، والخط إليها وصل لا قياس
    const dots = l.pts.filter((p, i) => i === 0 || p[0] - l.pts[i - 1][0] > 1).map((p) => `<circle cx="${x(p[0]).toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="2.6" fill="${l.color}" class="edot"/>`).join("");
    const last = l.pts[l.pts.length - 1];
    const lab = l.label ? `<text x="${(x(last[0]) - 4).toFixed(1)}" y="${(y(last[1]) + 3).toFixed(1)}" class="elab" text-anchor="end">${escapeHtml(l.label)}</text>` : "";
    return `<path d="${d}" fill="none" stroke="${l.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"${l.dash ? ' stroke-dasharray="4 3"' : ""}/>${l.dash ? "" : dots}${lab}`;
  }).join("");
  const legend = lines.length > 1 ? `<div class="elegend">${lines.map((l) => `<span><i style="background:${l.color}"${l.dash ? ' class="dash"' : ""}></i>${escapeHtml(l.name)}</span>`).join("")}</div>` : "";
  const data = escapeHtml(JSON.stringify({ lines: lines.map((l) => ({ n: l.name, c: l.color, p: l.pts })), y0, y1, W, L, R }));
  const allPts = all.flatMap((l) => l.pts);
  const older = from && allPts.some((p) => p[0] < from) ? `<p class="sub">في جدول القيم تقديرات أقدم من ${from} لنقاط متفرقة.</p>` : "";
  const table = `<div class="etable"><table><thead><tr><th>السنة</th>${all.map((l) => `<th>${escapeHtml(l.name)}</th>`).join("")}</tr></thead><tbody>${[...new Set(allPts.map((p) => p[0]))].sort((a, b) => b - a).filter((yr, i, a) => yr <= 1950 || yr % 10 === 0 || i === 0).map((yr) => `<tr><td>${escapeHtml(yearLabel(yr))}</td>${all.map((l) => { const p = l.pts.find((q) => q[0] === yr); return `<td>${p ? fmtInt(p[1]) : "—"}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`;
  // ثلاثة أوجه للبيانات نفسها: الرسم، والجدول بقيمه، والمصدر بترخيصه ووحدته وتحفظه (نمط Our World in Data)
  const tabs = `<div class="etabs" role="tablist" aria-label="عرض البيانات">${[["chart", "الرسم"], ["table", "الجدول"], ["src", "المصدر"]].map(([k, t], i) =>
    `<button type="button" role="tab" data-etab="${k}" aria-selected="${i === 0}">${t}</button>`).join("")}</div>`;
  const src = `<dl class="card-dl esrc"><dt>المصدر</dt><dd>${escapeHtml(meta.source)}</dd><dt>الوحدة</dt><dd>${escapeHtml(meta.unit)}</dd><dt>تحفّظ</dt><dd>${escapeHtml(meta.note)}</dd></dl>` +
    `<button type="button" class="chip" data-ecsv>تنزيل القيم (CSV)</button>`;
  return `<div class="etabbed">${tabs}<div class="etab-p" data-p="chart">${legend}<div class="econ" data-econ="${data}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="الناتج للفرد عبر الزمن، بمقياس لوغاريتمي">${grid}${nowLine}${paths}${xaxis}<line class="ecross" y1="${T}" y2="${H - B}" x1="-10" x2="-10"/></svg><div class="etip" hidden></div></div><p class="sub efoot">${escapeHtml(meta.unit)}، بمقياس لوغاريتمي · Maddison Project عبر OWID</p></div>` +
    `<div class="etab-p" data-p="table" hidden>${older}${table}</div><div class="etab-p" data-p="src" hidden>${src}</div></div>`;
}
cardBody.addEventListener("click", (e) => {
  const tab = e.target.closest?.("[data-etab]");
  if (tab) {
    const box = tab.closest(".etabbed");
    for (const b of box.querySelectorAll("[data-etab]")) b.setAttribute("aria-selected", String(b === tab));
    for (const p of box.querySelectorAll(".etab-p")) p.hidden = p.dataset.p !== tab.dataset.etab;
    return;
  }
  const csv = e.target.closest?.("[data-ecsv]");
  if (!csv) return;
  const d = JSON.parse(csv.closest(".etabbed").querySelector(".econ").dataset.econ);
  const years = [...new Set(d.lines.flatMap((l) => l.p.map((p) => p[0])))].sort((a, b) => a - b);
  const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [["year", ...d.lines.map((l) => l.n)].map(q).join(","), ...years.map((yr) => [yr, ...d.lines.map((l) => l.p.find((p) => p[0] === yr)?.[1] ?? "")].join(","))];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.join("\n")], { type: "text/csv;charset=utf-8" }));
  a.download = "gdp_per_capita_maddison.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
// تلميح التمرير: أقرب سنة لها قيمة، وقيم كل سلسلة فيها
cardBody.addEventListener("pointermove", (e) => {
  const box = e.target.closest?.(".econ");
  if (!box) return;
  const d = JSON.parse(box.dataset.econ), svg = box.querySelector("svg"), r = svg.getBoundingClientRect();
  const sx = ((e.clientX - r.left) / r.width) * d.W;
  const yr = d.y0 + ((d.W - d.R - sx) / (d.W - d.L - d.R)) * (d.y1 - d.y0);
  const years = [...new Set(d.lines.flatMap((l) => l.p.map((p) => p[0])))];
  if (!years.length) return;
  const near = years.reduce((a, b) => (Math.abs(b - yr) < Math.abs(a - yr) ? b : a));
  const cx = d.W - d.R - ((near - d.y0) / Math.max(1, d.y1 - d.y0)) * (d.W - d.L - d.R);
  const cross = svg.querySelector(".ecross");
  cross.setAttribute("x1", cx); cross.setAttribute("x2", cx);
  const tip = box.querySelector(".etip");
  tip.hidden = false;
  tip.innerHTML = `<b>${escapeHtml(yearLabel(near))}</b>` + d.lines.map((l) => { const p = l.p.find((q) => q[0] === near); return p ? `<div><i style="background:${l.c}"></i>${escapeHtml(l.n)}: <bdi>${fmtInt(p[1])}</bdi> دولار</div>` : ""; }).join("");
  tip.style.left = `${Math.min(r.width - 150, Math.max(0, (cx / d.W) * r.width - 75))}px`;
});
cardBody.addEventListener("pointerleave", () => { for (const t of cardBody.querySelectorAll(".etip")) t.hidden = true; for (const c of cardBody.querySelectorAll(".ecross")) { c.setAttribute("x1", -10); c.setAttribute("x2", -10); } }, true);
// قسم الناتج للفرد لمنطقة من شريط القارات
async function regionEconHtml(id) {
  const d = await econData("gdppc_regions.json");
  const m = d?.map[id];
  if (!m) return "";
  const lines = m.series.map((n, i) => ({ name: d.names[n] ?? n, label: "", pts: d.series[n], color: ECON_COLORS[i] }));
  lines.push({ name: d.names[d.world] ?? "العالم", label: "", pts: d.series[d.world], color: "var(--muted)", dash: true });
  return `<section class="card-sec"><h3>الناتج للفرد عبر الزمن</h3><p class="sub">${escapeHtml(m.note)}.</p>${econChartHtml(lines, d._meta)}</section>`;
}
// قسم الناتج للفرد لدولة على خريطة الدول اليوم
async function countryEconHtml(name) {
  const d = await econData("gdppc_countries.json");
  const pts = d?.countries[name];
  if (!pts?.length) return "";
  const w = (await econData("gdppc_regions.json"));
  const lines = [{ name: "الدولة", label: "", pts, color: ECON_COLORS[0] }];
  if (w) lines.push({ name: "العالم", label: "", pts: w.series[w.world], color: "var(--muted)", dash: true });
  return `<section class="card-sec"><h3>الناتج للفرد عبر الزمن</h3>${econChartHtml(lines, d._meta, 1820)}</section>`;
}

// ---------- حركة الكرة: دوران في الخمول، ونبضة عند الوصول ----------
// الدوران بطيء ويبدأ بعد 45 ثانية بلا تفاعل، ويتوقف عند أي لمس أو مفتاح أو عجلة، ويتوقف مع إخفاء الصفحة وفتح بطاقة
// وأثناء الرحلة والعرض الشامل والتشغيل الزمني وعند التقريب أو الإمالة أو الخريطة المسطحة. ويتوقف من تلقاء نفسه بعد دقيقتين
// حتى لا تبقى الشاشة ترسم بلا قارئ. وهو معطّل مع تقليل الحركة، ويُطفأ من الإعدادات.
const IDLE_AFTER_MS = 45000, IDLE_MAX_MS = 120000, SPIN_DEG_PER_S = 1.4, SPIN_FRAME_MS = 33;
function spinBlocked() {
  return document.hidden || !idleSpin.on || document.body.classList.contains("showcasing") || document.body.classList.contains("card-open") ||
    (typeof journeyState !== "undefined" && journeyState) || playTimer || map.getZoom() > 3.4 || map.getPitch() > 20 || map.getProjection?.()?.type !== "globe";
}
function spinStop() { cancelAnimationFrame(idleSpin.raf); idleSpin.raf = 0; }
function spinFrame(now) {
  idleSpin.raf = 0;
  if (spinBlocked() || now - idleSpin.started > IDLE_MAX_MS) return;
  if (now - idleSpin.last >= SPIN_FRAME_MS) {
    const dt = Math.min(0.25, (now - idleSpin.last) / 1000);
    idleSpin.last = now;
    const c = map.getCenter();
    map.jumpTo({ center: [((c.lng + SPIN_DEG_PER_S * dt + 540) % 360) - 180, c.lat] });
  }
  idleSpin.raf = requestAnimationFrame(spinFrame);
}
function spinArm() {
  clearTimeout(idleSpin.timer);
  spinStop();
  if (!idleSpin.on) return;
  idleSpin.timer = setTimeout(() => {
    if (spinBlocked()) return spinArm();
    idleSpin.started = idleSpin.last = performance.now();
    idleSpin.raf = requestAnimationFrame(spinFrame);
  }, IDLE_AFTER_MS);
}
for (const ev of ["pointerdown", "wheel", "keydown", "touchstart"]) window.addEventListener(ev, spinArm, { passive: true, capture: true });
document.addEventListener("visibilitychange", spinArm);
map.on("movestart", (e) => { if (e.originalEvent) spinArm(); });
spinArm();
// نبضة وصول: حلقتان تتسعان وتخفتان عند الموضع بعد انتهاء الكاميرا، بحركة transform وopacity وحدهما. وبلا نبضة مع تقليل الحركة.
function arrivePulse(lngLat) {
  if (reduceMotion || !lngLat) return;
  const el = document.createElement("div");
  el.className = "arrive";
  el.innerHTML = "<i></i><i></i>";
  const m = new maplibregl.Marker({ element: el, anchor: "center", pitchAlignment: "map" }).setLngLat(lngLat).addTo(map);
  setTimeout(() => m.remove(), 1700);
}
function arriveAfterMove(lngLat) {
  if (reduceMotion) return;
  map.once("moveend", () => arrivePulse(lngLat));
}

// ---------- جودة العرض ----------
function applyQuality(q) {
  qualityPref = q in QUALITY ? q : "balanced";
  map.setPixelRatio(pixelRatioFor(qualityPref));
  try { localStorage.setItem("atlas-quality", qualityPref); } catch {}
  for (const r of document.querySelectorAll('input[name="quality"]')) r.checked = r.value === qualityPref;
}
for (const r of document.querySelectorAll('input[name="quality"]')) r.addEventListener("change", () => { if (r.checked) applyQuality(r.value); });
document.querySelector(`input[name="quality"][value="${qualityPref}"]`)?.setAttribute("checked", "");
const spinToggle = document.getElementById("idle-spin");
if (spinToggle) {
  spinToggle.checked = idleSpin.on;
  spinToggle.disabled = reduceMotion;
  spinToggle.addEventListener("change", () => {
    idleSpin.on = spinToggle.checked;
    try { localStorage.setItem("atlas-spin", idleSpin.on ? "on" : "off"); } catch {}
    spinArm();
  });
}

// ---------- سلسلة الكيان: من أين جاء وإلى أين صار، عبر الخرائط المتجاورة (web/data/lineage.json، من ملفات الانتقال) ----------
// وضعان: «أقوى صلة لكل حقبة» (الافتراضي، خفيف) و«كل الصلات» (كل ما يتقاطع، بحدّ ثمانية لكل خطوة).
// التطابق بالأرض لا بالاسم: الصلة تعني أن جزءاً من الأرض مشترك، وليست حكماً على الهوية.
let lineageData = null;
// الملف نحو 900 كيلوبايت: يُحمَّل عند أول بطاقة كيان، لا عند فتح الأطلس
let lineageReady = null;
const ensureLineage = () => (lineageReady ??= getJson("data/lineage.json").then((d) => { lineageData = d; return d; }).catch(() => null));
let lineageMode = "strong";
try { if (localStorage.getItem("atlas-lineage") === "all") lineageMode = "all"; } catch {}
// مسار التنقل داخل السلسلة: الكيانات التي فتحها القارئ بالصلات، فيرجع إليها. يُمسح حين يفتح كياناً آخر من الخريطة أو البحث
let lineageTrail = [];
let lineageNav = false;
// خطوات السلسلة في اتجاه واحد (prev أو next)، كل خطوة مصفوفة من الكيانات المتصلة بالخطوة السابقة
function lineageChain(key, name, dirn, mode, rootLabel) {
  // أقوى صلة: خيط واحد، في كل خطوة الأقوى. كل الصلات: في كل خطوة الأقوى من كل ما تحت الكيانات السابقة، بحدّ ثمانية،
  // فلا ينفجر عدد الأزرار مع العمق (كان ينفجر إلى مئة وعشرين)
  const PER_LEVEL = mode === "strong" ? 1 : 8;
  const levels = [];
  let frontier = [{ key: String(key), name, label: rootLabel }];
  const seen = new Set([`${key}|${name}`]);
  for (let depth = 0; depth < BORDER_YEARS.length && frontier.length; depth++) {
    const cands = [];
    for (const cur of frontier) {
      const ent = lineageData?.lineage[cur.key]?.[cur.name];
      const neighbour = ent?.[dirn] ? Object.entries(ent[dirn])[0] : null;
      if (!neighbour) continue;
      const [nKey, { items: links }] = neighbour;
      for (const l of links) {
        if (seen.has(`${nKey}|${l.name}`)) continue;
        cands.push({ key: nKey, name: l.name, name_ar: l.name_ar, ownShare: l.ownShare, otherShare: l.otherShare, places: l.places, from: cur.label });
      }
    }
    if (!cands.length) break;
    cands.sort((a, b) => Math.min(b.ownShare, b.otherShare) - Math.min(a.ownShare, a.otherShare) || b.ownShare - a.ownShare);
    const kept = cands.slice(0, PER_LEVEL);
    const items = kept.map((x) => ({ ...x }));
    for (const x of kept) seen.add(`${x.key}|${x.name}`);
    if (cands.length > kept.length) items.push({ more: cands.length - kept.length, key: kept[0].key });
    levels.push(items);
    frontier = kept.map((x) => ({ key: x.key, name: x.name, label: x.name_ar ?? x.name }));
  }
  return levels;
}
// الاسم العربي لكيان في السلسلة: من عنصره، وإلا من أي عنصر آخر في بيانات السلسلة يحمل الاسم نفسه بالعربية،
// وإلا من التعريب الصوتي (قاعدة صاحب المشروع: لا يُعرض اسم إنجليزي حيث وُجد له اسم عربي)
let lineageArMap = null;
function lineageAr(name) {
  if (!lineageArMap && lineageData) {
    lineageArMap = new Map();
    const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === "object") { if (o.name && o.name_ar && !lineageArMap.has(o.name)) lineageArMap.set(o.name, o.name_ar); Object.values(o).forEach(walk); } };
    walk(lineageData);
  }
  return lineageArMap?.get(name) ?? enAr(name);
}
function lineageLevelsHtml(levels) {
  // الخطوة الأولى (أقرب حقبة) مفتوحة، والباقي مطوي بعدد صلاته، فلا تثقل البطاقة بكل الأزرار دفعة واحدة
  return levels.map((items, i) => {
    const key = items.find((x) => x.key)?.key;
    const n = items.filter((x) => !x.more).length;
    const rows = items.map((x) => x.more
      ? `<p class="sub">و${fmtInt(x.more)} صلة أخرى في هذه الخريطة</p>`
      : `<button type="button" class="lin-btn" data-lkey="${escapeHtml(String(x.key))}" data-lname="${escapeHtml(x.name)}">` +
        `<b>${escapeHtml(x.name_ar ?? lineageAr(x.name))}</b>` +
        `<small>${pct(x.ownShare)} من أرض ${escapeHtml(x.from)} داخل هذا الكيان، و${pct(x.otherShare)} من أرضه داخل ${escapeHtml(x.from)}</small>` +
        (x.places?.length
          ? `<span class="chip tier-v">شاهد على الأرض المشتركة</span><small>${escapeHtml(x.places.join("، "))}</small>`
          : `<span class="chip">تطابق أرض فقط</span>`) +
        `</button>`).join("");
    return `<details class="lin-level"${i === 0 ? " open" : ""}><summary>${escapeHtml(yearText(key))}<span class="sub"> · ${fmtInt(n)}</span></summary>${rows}</details>`;
  }).join("");
}
function lineageSectionHtml(key, name, label) {
  if (!lineageData) return "";
  const back = lineageChain(key, name, "prev", lineageMode, label);
  const fwd = lineageChain(key, name, "next", lineageMode, label);
  const modeBtns = `<div class="seg lin-mode" role="radiogroup" aria-label="وضع السلسلة">` +
    `<button type="button" data-lmode="strong" aria-pressed="${lineageMode === "strong"}">أقوى صلة لكل حقبة</button>` +
    `<button type="button" data-lmode="all" aria-pressed="${lineageMode === "all"}">كل الصلات</button></div>`;
  const last = lineageTrail[lineageTrail.length - 1];
  const backBtn = last ? `<button type="button" class="lin-back" data-lback>↩ رجوع إلى ${escapeHtml(last.label)}</button>` : "";
  if (!back.length && !fwd.length) {
    return `<section class="card-sec lineage"><h3>سلسلة الكيان</h3>${backBtn}<p class="sub">لا سلف ولا خلف لهذا الكيان في الخرائط المتجاورة. إما أن أرضه لم تتقاطع مع كيان موثّق في الخريطة المجاورة، أو أنها خارج التغطية.</p></section>`;
  }
  // العدسة النشطة تقترح سؤالها الأول قراءةً للسلسلة. هذا إطار للقراءة، لا تصفية: الروابط لا تحمل بعد وسوماً عسكرية أو اقتصادية
  const lens = activeLens ? lensById(activeLens) : null;
  const lensNote = lens?.questions?.[0] ? `<p class="sub lin-lens">تقرؤها عدسة «${escapeHtml(lens.ar)}»: ${escapeHtml(lens.questions[0])}</p>` : "";
  const copyBtn = `<button type="button" class="lin-copy" data-lcopy data-lkey="${escapeHtml(String(key))}" data-lname="${escapeHtml(name)}" data-llabel="${escapeHtml(label)}">انسخ السلسلة مع إسنادها</button>`;
  const rewindBtn = back.length ? `<button type="button" class="lin-rewind" data-rewind data-rkey="${escapeHtml(String(key))}" data-rname="${escapeHtml(name)}" data-rlabel="${escapeHtml(label)}">▶ عُد بالشريط إلى الجذر</button>` : "";
  return `<section class="card-sec lineage"><h3>سلسلة الكيان</h3>${backBtn}${modeBtns}${rewindBtn}` +
    `<p class="sub">التطابق بالأرض لا بالاسم: كل صلة تعني أن جزءاً من الأرض مشترك بين الكيانين. «شاهد على الأرض المشتركة» تعني أن موقع شاهد موثّق يقع داخل تلك الأرض، لا أن الشاهد يذكر الصلة نفسها.</p>` +
    lensNote + copyBtn +
    (back.length ? `<h4 class="lin-dir">سبقه</h4>${lineageLevelsHtml(back)}` : "") +
    (fwd.length ? `<h4 class="lin-dir">خلفه</h4>${lineageLevelsHtml(fwd)}` : "") +
    `</section>`;
}
// نص السلسلة للاستشهاد: الحقب بترتيبها الزمني، وكل صلة بنسبتيها ونوعها، ثم الإسناد وترخيص المصادر
// سطور السلسلة وحدها (بلا إسناد)، لتُستعمل في النص المنسوخ للسلسلة وللبطاقة كلها
function lineageBodyLines(key, name, label) {
  const mode = lineageMode === "all" ? "كل الصلات (بحدّ ثمانية لكل خطوة)" : "أقوى صلة لكل حقبة";
  const line = (x) => `${yearText(x.key)}: ${x.name_ar ?? x.name}، ${pct(x.ownShare)} من أرض ${label} داخل هذا الكيان، و${pct(x.otherShare)} من أرضه داخل ${label}، ` +
    (x.places?.length ? `شاهد على الأرض المشتركة: ${x.places.join("، ")}` : "تطابق أرض فقط");
  const out = [`سلسلة ${label} (${yearText(key)})، وضع: ${mode}`];
  const back = lineageChain(key, name, "prev", lineageMode, label).reverse();
  const fwd = lineageChain(key, name, "next", lineageMode, label);
  if (back.length) { out.push("", "سبقه:"); for (const lv of back) for (const x of lv) if (!x.more) out.push(`  ${line(x)}`); }
  if (fwd.length) { out.push("", "خلفه:"); for (const lv of fwd) for (const x of lv) if (!x.more) out.push(`  ${line(x)}`); }
  return out;
}
function lineageExportText(key, name, label) {
  const out = lineageBodyLines(key, name, label);
  out.push("", "الإسناد:");
  out.push("- حدود الخرائط التاريخية: Historical Basemaps (GPL-3)، وحدود اليوم: Natural Earth (ملك عام). الحدود التاريخية تقريبية.");
  out.push("- ownShare: نصيب أرض هذا الكيان داخل الآخر. otherShare: نصيب أرض الآخر داخل هذا الكيان. التطابق بالأرض لا بالاسم.");
  out.push("- «شاهد على الأرض المشتركة» ربط مكاني بمواقع الشواهد في الأطلس، لا يعني أن الشاهد يذكر الصلة نفسها.");
  out.push(`- نُسخ من الأطلس الشامل في ${new Date().toISOString().slice(0, 10)}`);
  return out.join("\n");
}
// بطاقة الكيان كلها للنسخ: الفجوات، والشواهد بمعرّفاتها ومصادرها، والسلسلة، والإسناد
function entityExportText({ p, key, title, info, kind, links, span, gaps }) {
  const out = [title + (info?.en_shown || p.NAME ? ` (${info?.en_shown ?? p.NAME})` : "")];
  out.push(`الخريطة: ${yearText(key)}، ${kind === "people" ? "شعب أو قبيلة" : "كيان سياسي"}`);
  if (info?.a) out.push(`المساحة على هذه الخريطة: ${fmtInt(info.a)} كم² تقريباً`);
  if (span) out.push(`مدته في ويكي بيانات: ${span}`);
  out.push("", "ما لا نعرفه:");
  out.push(...(gaps.length ? gaps.map((g) => `  - ${g}`) : ["  - لا فجوة ظاهرة في البيانات المعروضة"]));
  const list = links?.[p.NAME] ?? [];
  out.push("", `الشواهد على أرضه (${fmtInt(list.length)}):`);
  out.push(...(list.length
    ? list.map((c) => `  - [${c.id}] ${c.statement}\n    المصدر: ${c.attributed_to}؛ المكان: ${c.place_ar}${c.place_note ? ` (${c.place_note})` : ""}؛ المستوى: ${c.tier}، ${c.tier_reason}`)
    : ["  - لا شاهد موثّق يقع على أرضه في هذه الخريطة"]));
  if (kind !== "people" && lineageData) out.push("", ...lineageBodyLines(key, p.NAME, title));
  out.push("", "الإسناد:");
  out.push("- الشواهد من قاعدة ادعاءات الأطلس، ولكل شاهد مصدره المذكور. الربط بالمكان محسوب على حدود المصدر، ولا يُعدّ حكماً تاريخياً.");
  out.push("- حدود الخرائط التاريخية: Historical Basemaps (GPL-3)، وحدود اليوم: Natural Earth (ملك عام). الحدود التاريخية تقريبية.");
  out.push(`- نُسخ من الأطلس الشامل في ${new Date().toISOString().slice(0, 10)}`);
  return out.join("\n");
}
// نسخ نص إلى الحافظة مع إعلام الزر بالنتيجة لحظات
async function copyText(btn, text, okLabel, idleLabel) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {}
  btn.textContent = ok ? okLabel : "تعذّر النسخ من هذا المتصفح";
  setTimeout(() => { btn.textContent = idleLabel; }, 2500);
}
function copyLineage(btn) {
  return copyText(btn, lineageExportText(btn.dataset.lkey, btn.dataset.lname, btn.dataset.llabel), "نُسخت السلسلة مع إسنادها", "انسخ السلسلة مع إسنادها");
}
// فتح كيان في خريطة أخرى باسمه، ينتقل الزمن إليها ثم تُفتح بطاقته
// back: العودة من المسار، فلا يُضاف الكيان الحالي إليه مجدداً
async function openLineageEntity(k, name, back = false) {
  // الحالة قبل التنقل: الزمن والكيان الحاليان يُحفظان قبل أن يغيّرهما تحميل الخريطة الجديدة
  const from = cardEntity && lastEntityCard ? { key: String(time.key), name: cardEntity.name, label: entityTitle(lastEntityCard.f.properties) } : null;
  const data = await loadBorders(k);
  const f = data?.features.find((x) => x.properties.NAME === name);
  if (!f) return;
  if (!back && from) {
    lineageTrail.push(from);
    if (lineageTrail.length > 20) lineageTrail.shift();
  }
  cardAlso = [];
  cardCurrent = { c: CLICKABLE.find((c) => c.layer === "borders-fill"), f };
  lineageNav = true;
  try { openEntityCard(f, "state"); } finally { lineageNav = false; }
}
cardBody.addEventListener("click", (e) => {
  const mode = e.target.closest("[data-lmode]");
  if (mode) {
    lineageMode = mode.dataset.lmode;
    try { localStorage.setItem("atlas-lineage", lineageMode); } catch {}
    if (lastEntityCard) openEntityCard(lastEntityCard.f, lastEntityCard.kind);
    return;
  }
  const cp = e.target.closest("[data-lcopy]");
  if (cp) { copyLineage(cp); return; }
  const dz = e.target.closest("[data-dossier]");
  if (dz) { openDossierCard(dz.dataset.dossier); return; }
  const ec = e.target.closest("[data-ecopy]");
  if (ec) { if (cardEntity?.dossier) copyText(ec, cardEntity.dossier(), "نُسخت البطاقة مع إسنادها", "انسخ البطاقة مع إسنادها"); return; }
  if (e.target.closest("[data-lback]")) {
    const prev = lineageTrail.pop();
    if (prev) openLineageEntity(prev.key, prev.name, true);
    return;
  }
  const b = e.target.closest(".lin-btn");
  if (b) openLineageEntity(b.dataset.lkey, b.dataset.lname);
});

// ---------- العدسات: بداية محددة لتخصص (web/data/lenses.json، مولَّد من scripts/config/lenses.json) ----------
// العدسة تضع الطبقات بالنقر على مربّعاتها، وتطلب الزمن، وتختار سُنّتها، فتمرّ بالمسارات نفسها التي يمرّ بها القارئ.
// وتحفظ اسمها في الرابط (g<اسم>)، فيفتح الرابط على العدسة نفسها.
let activeLens = null;
let lensData = null;
const lensReady = getJson("data/lenses.json").then((d) => { lensData = d; renderLensButtons(); return d; }).catch(() => null);

// ---------- السوابق: كل مضيق بسوابقه الموثّقة (web/data/precedents.json، من scripts/config/precedents.json) ----------
// الاقتباسات من نصوص المصادر وتُطابَق بالنص، أما أوجه الشبه والاختلاف فقراءة تحليلية للأطلس، وتُعرض كذلك
let precedentsData = null;
const precedentsReady = getJson("data/precedents.json").then((d) => { precedentsData = d; return d; }).catch(() => null);

// ---------- المرصد: مؤشرات حالية لكل دولة اليوم (web/data/observatory.json، من scripts/build_observatory.py) ----------
// كل مؤشر يُحسب من ملف خام مرخّص، ويُعرض معه مصدره وترخيصه والسُّنّة التي يُختبر بها بوصفها فرضية
let observatoryData = null;
// يُحمَّل عند أول بطاقة دولة اليوم لا عند فتح الأطلس (تخفيف الحمولة الأولى)
let observatoryReadyP = null;
const observatoryReady = () => (observatoryReadyP ??= getJson("data/observatory.json").then((d) => { observatoryData = d; return d; }).catch(() => null));
function observatoryHtml(name) {
  if (!observatoryData?.indicators?.length) return "";
  const rows = observatoryData.indicators.map((ind) => {
    const v = ind.values?.[name];
    if (!v) return "";
    const src = observatoryData._meta.sources[ind.source];
    return `<section class="card-sec obs"><h3>${escapeHtml(ind.name_ar)}</h3>` +
      `<div class="stats"><div class="stat"><b>${v.of != null ? `${fmtInt(v.value)} من ${fmtInt(v.of)}` : (Number.isInteger(v.value) ? fmtInt(v.value) : v.value.toFixed(1))}</b><span>${escapeHtml(ind.unit_ar)}${v.year ? ` · ${v.year}` : ""}</span></div></div>` +
      `<p class="sub">${escapeHtml(ind.definition_ar)}</p>` +
      `<p class="sub">${escapeHtml(ind.sunna_link_ar)}</p>` +
      `<p class="sub">المصدر: ${escapeHtml(src.attribution)}. الترخيص: ${escapeHtml(src.license)}</p></section>`;
  }).join("");
  return rows;
}

// ملف الدولة (web/data/dossier.json، من scripts/build_dossier.py): طبقات الأطلس لدولة اليوم في صفحة واحدة
let dossierData = null;
// يُحمَّل عند أول بطاقة دولة اليوم لا عند فتح الأطلس (تخفيف الحمولة الأولى)
let dossierReadyP = null;
const dossierReady = () => (dossierReadyP ??= getJson("data/dossier.json").then((d) => { dossierData = d; return d; }).catch(() => null));
function openDossierCard(name) {
  const c = dossierData?.countries?.[name];
  if (!c) return;
  cardEntity = null;
  markPoint(null);
  const f = (x) => (Number.isInteger(x) ? fmtInt(x) : Number(x).toFixed(1));
  const indRows = dossierData._meta.indicator_meta.map((m) => {
    const v = c.indicators[m.id];
    if (!v) return `<li><b>${escapeHtml(m.name_ar)}:</b> غائب من المصادر المرخّصة</li>`;
    return `<li><b>${escapeHtml(m.name_ar)}:</b> ${f(v.value)} ${escapeHtml(m.unit_ar)}${v.year ? ` (${v.year})` : ""}</li>`;
  }).join("");
  const idx = c.index;
  const idxHead = idx.composite != null
    ? `<p><b>${Math.round(idx.composite * 100)}%</b> المركّب، من ${fmtInt(idx.available)} شروط من ${fmtInt(idx.total)}</p>`
    : `<p class="sub">المركّب لا يُحسب إلا بثلاثة شروط على الأقل، والمتاح ${fmtInt(idx.available)} من ${fmtInt(idx.total)}.</p>`;
  const econ = c.economy ? `<p>${fmtInt(c.economy.gdppc_value)} دولار دولي للفرد (${c.economy.gdppc_year})</p>` : `<p class="sub">لا سلسلة ناتج للفرد لهذه الدولة.</p>`;
  const side = (x, label, isNext) => x ? `<li><b>${label} (${escapeHtml(String(x.map))}):</b> ${escapeHtml(x.name)}، ${pct(x.ownShare)} من أرضها داخل هذه الدولة، و${pct(x.otherShare)} من أرضه داخل الدولة الأخرى</li>` : `<li><b>${label}:</b> ${isNext ? "لا خريطة لاحقة: هذه آخر الحقب في الأطلس" : "لا صلة موثّقة في الخرائط المتجاورة"}</li>`;
  const gaps = c.gaps.length ? `<ul class="gap-list">${c.gaps.map((g) => `<li>${escapeHtml(g)}</li>`).join("")}</ul>` : `<p class="sub">لا فجوة ظاهرة في الطبقات الموجودة.</p>`;
  const src = Object.entries(dossierData._meta.sources.observatory || {}).map(([k, v]) => `<li>${escapeHtml(v.attribution)}: ${escapeHtml(v.license)}</li>`).join("");
  openCard(cardHead({ title: c.name_ar || name, en: name, icon: "state", note: [c.continent, c.subregion].filter(Boolean).join(" · ") }) +
    `<section class="card-sec"><h3>المؤشرات الحالية</h3><ul class="gap-list">${indRows}</ul></section>` +
    `<section class="card-sec"><h3>مؤشر الشروط الخلدونية</h3>${idxHead}</section>` +
    `<section class="card-sec"><h3>الاقتصاد</h3>${econ}</section>` +
    `<section class="card-sec"><h3>السلف والخلف</h3><ul class="gap-list">${side(c.lineage.prev, "سبقها", false)}${side(c.lineage.next, "خلفها", true)}</ul></section>` +
    `<section class="card-sec"><h3>ما لا نعرفه</h3>${gaps}</section>` +
    `<section class="card-sec"><h3>الإسناد</h3><ul class="gap-list">${src}</ul><p class="sub">${escapeHtml(dossierData._meta.sources.index)}</p></section>`);
}
// مؤشر الشروط الخلدونية (web/data/khaldun.json، من scripts/build_khaldun.py): درجات الشروط المتاحة للدولة، وما ينقصه
let khaldunData = null;
// يُحمَّل عند أول بطاقة دولة اليوم لا عند فتح الأطلس (تخفيف الحمولة الأولى)
let khaldunReadyP = null;
const khaldunReady = () => (khaldunReadyP ??= getJson("data/khaldun.json").then((d) => { khaldunData = d; return d; }).catch(() => null));

// البطاقة التعريفية: وصف الكيان ونوعه كما في ويكي بيانات (CC0)، بعد تصحيحات الهوية (scripts/build_entity_info.py).
// لا يكتب الأطلس وصفاً من عنده: يعرض وصف ويكي بيانات كما هو، ويحيل إلى ويكيبيديا للاستزادة دون نقل نصها.
let entityInfo = null;
const entityInfoReady = getJson("data/names/entity_info.json").then((d) => { entityInfo = d; return d; }).catch(() => null);
// التعريف الوافي (web/data/names/defs/NN.json، من scripts/build_definitions.py): لكل اسم في كل سنة خريطة عنصرُه
// المختار لتلك السنة، بملخص مقالته من ويكيبيديا ووقائعه من ويكي بيانات. والتسميات الجامعة لها تعريفها التحريري المعلن.
// الملف مقسوم 64 جزءاً بحسب الاسم (نحو 8 ك.ب مضغوطاً للجزء)، فالبطاقة تطلب جزء اسمها وحده. وكان ملفاً واحداً
// بـ430 ك.ب مضغوطاً يتأخر ثواني قبل أن يظهر أي تعريف. ودالة التوزيع مطابقة لـ shard_of في المولّد.
const DEF_SHARDS = 64;
const defLoads = new Map();
const defData = new Map();
function defShard(name) {
  let h = 0;
  for (const ch of name) h = (Math.imul(h, 31) + ch.codePointAt(0)) >>> 0;
  return h % DEF_SHARDS;
}
function loadDefs(name) {
  const i = defShard(name);
  if (!defLoads.has(i)) {
    defLoads.set(i, getJson(`data/names/defs/${String(i).padStart(2, "0")}.json`)
      .then((d) => { defData.set(i, d); return d; })
      .catch(() => { defLoads.delete(i); return null; }));
  }
  return defLoads.get(i);
}
const defsFor = (name) => defData.get(defShard(name)) ?? null;
function definitionSlot(name) {
  const ys = defsFor(name)?.names?.[name];
  if (!ys) return null;
  const key = String(time.key) === "modern" ? "modern" : String(time.key);
  return { key, slot: ys[key] ?? null, all: ys };
}
function richDefineHtml(name) {
  const head = `<section class="card-sec define"><h3>تعريف</h3>`;
  const definitions = defsFor(name);
  if (!definitions) return null;
  const ds = definitionSlot(name);
  const gap = definitions.gaps?.[name]?.[String(time.key)];
  if (!ds?.slot) {
    if (!gap) return null;
    return `${head}<p class="sub">لا تعريف موثوق لهذا الاسم في خريطة ${escapeHtml(yearText(time.key))}: ${escapeHtml(gap)}.</p></section>`;
  }
  const it = definitions.items[ds.slot.q];
  const title = it.ar ?? it.en ?? name;
  const span = it.from != null || it.to != null ? `${it.from != null ? yearLabel(it.from) : "؟"} – ${it.to != null ? yearLabel(it.to) : "؟"}` : "";
  const chips = [span ? chip(span) : "", ...(it.types ?? []).slice(0, 2).map((t) => chip(t.ar ?? t.en))].join("");
  const body = it.x_ar
    ? `<p class="define-summary">${escapeHtml(it.x_ar).replace(/\n/g, "</p><p class=\"define-summary\">")}</p>`
    : it.x_en
      ? `<p class="define-summary" dir="ltr" lang="en">${escapeHtml(it.x_en)}</p><p class="sub">لا مقالة عربية لهذا الكيان، فالملخص من ويكيبيديا الإنجليزية.</p>`
      : it.d_ar ? `<p class="define-desc">${escapeHtml(it.d_ar)}</p>` : it.d_en ? `<p class="define-desc" dir="ltr" lang="en">${escapeHtml(it.d_en)}</p>` : `<p class="sub">لا ملخص ولا وصف لهذا العنصر.</p>`;
  const dims = it.dims ? dimsHtml(it.dims, definitions._meta.dims_labels) : "";
  // عنصر قائم إلى اليوم يصف حاضره، لا حاله في سنة خريطة قديمة. وغياب تاريخ النهاية وحده لا يكفي:
  // شعب قديم بلا تواريخ في ويكي بيانات (كالكيميريين) ليس قائماً، فيُشترط تاريخ بدء ونوع غير تاريخي
  const historic = (it.types ?? []).some((t) => /historical|ancient|former|archaeolog|تاريخي|قديم|سابق/i.test(`${t.en ?? ""} ${t.ar ?? ""}`));
  const present = it.to == null && it.from != null && !historic && String(time.key) !== "modern" && Number(time.key) < new Date().getFullYear() - 30
    ? `<p class="sub define-note">الكيان قائم إلى اليوم، فملخصه ووقائعه لحاضره، لا لحاله سنة ${escapeHtml(yearText(time.key))}.</p>` : "";
  const others = [...new Set(Object.values(ds.all).map((s) => s.q))].filter((q) => q !== ds.slot.q).map((q) => {
    const o = definitions.items[q];
    const ys = Object.entries(ds.all).filter(([, s]) => s.q === q).map(([k]) => (k === "modern" ? "اليوم" : yearLabel(Number(k)))).join("، ");
    return `${escapeHtml(o?.ar ?? o?.en ?? q)} (خريطة ${ys})`;
  });
  const elsewhere = others.length ? `<p class="sub define-note">الاسم نفسه يدل في خرائط أخرى على: ${others.join("؛ ")}.</p>` : "";
  const pin = ds.slot.m === "pin" ? `<p class="sub define-note">العنصر مثبّت لهذه السنة بمراجعة معلنة (scripts/config/entity_defs_overrides.json).</p>` : "";
  const links = wikiLinks({ arwiki: it.wp_ar, enwiki: it.wp_en, q: ds.slot.q });
  const credit = it.x_ar || it.x_en ? "الملخص من مقدمة مقالة ويكيبيديا (CC BY-SA 4.0) بنصه، والمدة والوقائع من ويكي بيانات (CC0)، والعنصر مختار لسنة هذه الخريطة." : "الوصف والوقائع من ويكي بيانات (CC0)، والعنصر مختار لسنة هذه الخريطة.";
  return `${head}<div class="define-head"><b class="define-title">${escapeHtml(title)}</b><div class="chips">${chips}</div></div>${body}${present}${dims}${pin}${elsewhere}` +
    `<p class="define-links">${links}</p><p class="sub">${credit}</p></section>`;
}
function defineHtml(name) {
  const head = `<section class="card-sec define"><h3>تعريف</h3>`;
  if (entityDefs?.collective?.[name]) return collectiveDefHtml(name);
  if (defsFor(name)) { const r = richDefineHtml(name); if (r) return r; }
  // الجزء قيد التحميل: لا يُعرض الوصف القصير القديم ثم يُستبدل، بل إشارة انتظار قصيرة
  else if (defLoads.has(defShard(name))) return `${head}<p class="sub define-wait">جارٍ تحميل التعريف…</p></section>`;
  if (!entityInfo) return `${head}<p class="sub">جارٍ التحميل…</p></section>`;
  const e = entityInfo.entities?.[name];
  if (!e) {
    if (entityDefs?.collective?.[name]) return collectiveDefHtml(name);
    if (entityDefs?.entities?.[name]) return entityDefHtml(name);
    return `${head}<p class="sub">${entityDefs ? "لا وصف لهذا الكيان في ويكي بيانات، أو لم يُطابَق اسمه بعنصر فيها مطابقة صارمة." : "جارٍ التحميل…"}</p></section>`;
  }
  const desc = e.d_ar ? `<p class="define-desc">${escapeHtml(e.d_ar)}</p>`
    : e.d_en ? `<p class="define-desc" dir="ltr" lang="en">${escapeHtml(e.d_en)}</p><p class="sub">لا وصف عربي في ويكي بيانات، والمعروض وصفها الإنجليزي.</p>`
    : `<p class="sub">لا وصف له في ويكي بيانات.</p>`;
  const types = (e.t ?? []).map((q) => entityInfo.types?.[q]).filter(Boolean).map((l) => chip(l.ar ?? l.en)).join("");
  const note = e.g ? `<p class="sub define-note">${escapeHtml(entityInfo._meta?.grouping_note ?? "")}</p>` : "";
  const fix = e.fix ? `<details class="sub define-fix"><summary>تصحيح هوية معلن</summary><p>${escapeHtml(e.fix)}</p></details>` : "";
  const links = [
    e.arwiki ? `<a href="https://ar.wikipedia.org/wiki/${encodeURIComponent(e.arwiki)}" target="_blank" rel="noopener">ويكيبيديا العربية</a>` : "",
    e.enwiki ? `<a href="https://en.wikipedia.org/wiki/${encodeURIComponent(e.enwiki)}" target="_blank" rel="noopener" >ويكيبيديا الإنجليزية</a>` : "",
    `<a href="https://www.wikidata.org/wiki/${encodeURIComponent(e.q)}" target="_blank" rel="noopener">ويكي بيانات <bdi>${escapeHtml(e.q)}</bdi></a>`,
  ].filter(Boolean).join(" · ");
  return head + desc + (types ? `<div class="chips" title="النوع في ويكي بيانات">${types}</div>` : "") + note +
    `<p class="define-links">${links}</p><p class="sub">الوصف والنوع من ويكي بيانات (CC0) كما هما، لا من الأطلس.</p>${fix}</section>`;
}
// تعريفات الأسماء التي لا مدخل لها في entity_info.json (web/data/names/entity_defs.json، من scripts/build_entity_defs.py):
// (أ) عنصر ويكي بيانات مطابَق بالاسم والصنف والمدة، بوصفه وأبعاده كما هي، (ب) التسميات الجامعة (قبائل، رحّل، صيادون...)
// بتعريف تحريري معلن لنمط العيش وأبعاده، والإقليم والجماعة من ويكي بيانات، ونص ابن خلدون المطابَق حرفياً.
let entityDefs = null;
const entityDefsReady = getJson("data/names/entity_defs.json").then((d) => { entityDefs = d; return d; }).catch(() => null);
const wdLink = (q) => q ? `<a href="https://www.wikidata.org/wiki/${encodeURIComponent(q)}" target="_blank" rel="noopener">ويكي بيانات <bdi>${escapeHtml(q)}</bdi></a>` : "";
const wikiLinks = (e) => [
  e.arwiki ? `<a href="https://ar.wikipedia.org/wiki/${encodeURIComponent(e.arwiki)}" target="_blank" rel="noopener">ويكيبيديا العربية</a>` : "",
  e.enwiki ? `<a href="https://en.wikipedia.org/wiki/${encodeURIComponent(e.enwiki)}" target="_blank" rel="noopener">ويكيبيديا الإنجليزية</a>` : "",
  wdLink(e.q),
].filter(Boolean).join(" · ");
const dimVal = (l) => l.ar ? escapeHtml(l.ar) : `<bdi dir="ltr" lang="en">${escapeHtml(l.en)}</bdi>`;
// أبعاد العنصر من خصائصه في ويكي بيانات، مرتبة من الأقرب إلى سؤال «من هم؟» إلى المصادر
const DIM_ORDER = ["type", "gov", "capital", "lang", "lang_used", "religion", "currency", "replaces", "follows", "replaced_by", "followed_by", "sources"];
function dimsHtml(dims, labels) {
  const rows = DIM_ORDER.filter((k) => dims?.[k]?.length).map((k) => `<li><b>${escapeHtml(labels[k] ?? k)}:</b> ${dims[k].slice(0, 4).map(dimVal).join("، ")}</li>`).join("");
  return rows ? `<ul class="gap-list define-dims">${rows}</ul>` : "";
}
// التعريف يُختار لكل سنة خريطة على حدة (by_year): الاسم الواحد قد يدل على دول مختلفة عبر العصور
// (Albania في 1914 وفي 2010). «اليوم» يأخذ تعريف أحدث سنة. وسنة بلا عنصر يغطيها تبقى بلا تعريف معلَن.
function defSlot(name) {
  const e = entityDefs?.entities?.[name];
  if (!e) return null;
  const years = Object.keys(e.by_year);
  const y = String(time.key) === "modern" ? years.reduce((a, b) => (Number(b) > Number(a) ? b : a), years[0]) : String(time.key);
  return { e, y, slot: e.by_year[y] ?? null };
}
function entityDefHtml(name) {
  const { e, y, slot } = defSlot(name);
  const others = [...new Set(Object.values(e.by_year).filter(Boolean).map((s) => s.q))].filter((q) => q !== slot?.q)
    .map((q) => { const it = entityDefs.items[q]; const ys = Object.entries(e.by_year).filter(([, s]) => s?.q === q).map(([k]) => yearLabel(Number(k))).join("، "); return `${escapeHtml(it.ar ?? it.en ?? q)} (خريطة ${ys})`; });
  const elsewhere = others.length ? `<p class="sub define-note">الاسم نفسه يدل في خرائط أخرى على: ${others.join("؛ ")}.</p>` : "";
  if (!slot) {
    const why = e.gaps?.[y] ? `<p class="define-note">${escapeHtml(e.gaps[y])}.</p>` : "";
    return `<section class="card-sec define"><h3>تعريف</h3><p class="sub">لا عنصر في ويكي بيانات يطابق هذا الاسم وتقع سنة هذه الخريطة (${escapeHtml(yearText(y))}) في مدته، فلا يُعرض تعريف لها.</p>${why}${elsewhere}</section>`;
  }
  const it = entityDefs.items[slot.q];
  const desc = it.d_ar ? `<p class="define-desc">${escapeHtml(it.d_ar)}</p>`
    : it.d_en ? `<p class="define-desc" dir="ltr" lang="en">${escapeHtml(it.d_en)}</p><p class="sub">لا وصف عربي في ويكي بيانات، والمعروض وصفها الإنجليزي.</p>`
    : "";
  const label = it.ar ? chip(it.ar) : it.en ? chip(it.en) : "";
  const span = it.inc != null || it.dis != null ? chip(`${it.inc != null ? yearLabel(it.inc) : "؟"} – ${it.dis != null ? yearLabel(it.dis) : "؟"}`) : "";
  const chips = [label, chip(it.class), span, it.demonym ? chip(`النسبة: ${it.demonym}`) : ""].join("");
  const match = slot.match === "pin" ? `<p class="sub define-note">تثبيت معلن لهذه السنة: ${escapeHtml(slot.why)}.</p>`
    : slot.match === "prefer" ? `<p class="sub define-note">العنصر مختار بمراجعة يدوية معلنة (scripts/config/entity_defs_overrides.json).</p>`
    : slot.match === "label" && slot.n > 1 ? `<p class="sub define-note">لهذه السنة ${fmtInt(slot.n)} عناصر بالاسم نفسه تغطيها، واختير ذو التواريخ ثم الأكثر روابط. قد لا يكون هو المقصود.</p>`
    : slot.match === "label" ? `<p class="sub define-note">مطابقة بالاسم الإنجليزي والصنف والمدة، لا بمعرّف مسجَّل في المصدر.</p>` : "";
  // عنصر قائم إلى اليوم يصف حاضره (الحكم والعاصمة والعملة الآن)، لا حاله في سنة خريطة قديمة
  const present = it.dis == null && Number(y) < new Date().getFullYear() - 30
    ? `<p class="sub define-note">العنصر قائم إلى اليوم، فوصفه وأبعاده لحاضره، لا لحاله سنة ${escapeHtml(yearText(y))}.</p>` : "";
  return `<section class="card-sec define"><h3>تعريف</h3>${desc}<div class="chips">${chips}</div>` + present +
    dimsHtml(it.dims, entityDefs._meta.dims_labels) + match + elsewhere +
    `<p class="define-links">${wikiLinks(it)}</p><p class="sub">الوصف والأبعاد من ويكي بيانات (CC0) كما هي، لا من الأطلس، والعنصر مختار لسنة هذه الخريطة.</p></section>`;
}
function khaldunQuoteHtml(k) {
  return `<blockquote class="khal-q"><p>«${escapeHtml(k.quote)}»</p><cite>${escapeHtml(k.location)}</cite></blockquote>` +
    `<p class="sub">${escapeHtml(k.reading_ar)}${k.hedge_ar ? ` <b>تحفّظ:</b> ${escapeHtml(k.hedge_ar)}` : ""}</p>`;
}
function collectiveDefHtml(name) {
  const c = entityDefs.collective[name];
  const M = entityDefs.collective_meta;
  const modes = c.modes.map((id) => M.modes[id]).filter(Boolean);
  const modeHtml = modes.map((m, i) => `<details class="define-mode"${i === 0 ? " open" : ""}><summary>${escapeHtml(m.label_ar)}</summary>` +
    `<p>${escapeHtml(m.def_ar)}</p><ul class="gap-list define-dims">${Object.entries(M.dims_labels).map(([k, lab]) => m.dims[k] ? `<li><b>${escapeHtml(lab)}:</b> ${escapeHtml(m.dims[k])}</li>` : "").join("")}</ul></details>`).join("");
  const refRow = (lab, r) => r ? `<li><b>${lab}:</b> ${escapeHtml(r.ar ?? r.en)}${r.d_ar && lab === "الجماعة" ? `، ${escapeHtml(r.d_ar)}` : ""}${r.q ? ` (${wikiLinks(r)})` : ""}</li>` : "";
  const refs = refRow("الإقليم", c.region) + refRow("الجماعة", c.group);
  const groupDims = c.group?.dims ? dimsHtml(c.group.dims, entityDefs._meta.dims_labels) : "";
  const kh = [M.general_khaldun, ...modes.flatMap((m) => m.khaldun ?? []), ...(c.khaldun_extra ?? [])];
  const khHtml = `<details class="define-khal"><summary>عند ابن خلدون (${fmtInt(kh.length)})</summary>${kh.map(khaldunQuoteHtml).join("")}` +
    `<p class="sub">النص من تفريغ ويكي مصدر لمقدمة ابن خلدون، مطابَق حرفياً. وتطبيقه على هذه التسمية قراءة من الأطلس.</p></details>`;
  return `<section class="card-sec define"><h3>تعريف</h3><p class="define-desc">${escapeHtml(M.what_ar)}</p>` +
    `<div class="chips">${modes.map((m) => chip(m.label_ar)).join("")}${chip("تسمية جامعة", "tier-r")}</div>` +
    (c.note_ar ? `<p class="define-note">${escapeHtml(c.note_ar)}</p>` : "") + modeHtml +
    (refs ? `<ul class="gap-list">${refs}</ul>` : "") + groupDims + khHtml +
    `<p class="sub">${escapeHtml(M.editorial_note_ar)}</p></section>`;
}
function khaldunHtml(name) {
  const c = khaldunData?.countries?.[name];
  if (!khaldunData?.conditions?.length) return "";
  const total = khaldunData._meta.total_conditions;
  const min = khaldunData._meta.min_conditions;
  const head = c?.composite != null
    ? `<div class="stats"><div class="stat"><b>${Math.round(c.composite * 100)}%</b><span>المركّب، من ${fmtInt(c.available)} شروط</span></div></div>`
    : `<p class="sub">المركّب لا يُحسب إلا بـ${fmtInt(min)} شروط على الأقل، والمتاح لهذه الدولة ${fmtInt(c?.available ?? 0)} من ${fmtInt(total)}.</p>`;
  const perCond = khaldunData.conditions.map((k) => {
    const score = c?.conditions?.[k.id];
    if (score == null) return `<li><b>${escapeHtml(k.name_ar)}:</b> ${escapeHtml(k.gap_ar || "لا بيانات لهذه الدولة")}</li>`;
    return `<li><b>${escapeHtml(k.name_ar)}:</b> رتبته المئينية ${Math.round(score * 100)} من 100 بين الدول، والسُّنّة: «${escapeHtml(k.hypothesis)}»` +
      (k.proxy_note_ar ? ` ${escapeHtml(k.proxy_note_ar)}` : "") + `</li>`;
  }).join("");
  return `<section class="card-sec khal"><h3>مؤشر الشروط الخلدونية</h3>${head}<ul class="gap-list">${perCond}</ul>` +
    `<p class="sub">الدرجات رتب مئينية بين الدول (0 الأسوأ و100 الأفضل، والمتعادلون في منتصف رتبتهم المشتركة)، لا مستوى مطلقاً، والارتباط بالسُّنن فرضية تُختبر لا تُثبت.</p></section>`;
}
function openPrecedentCard(chokeId) {
  const C = precedentsData?.chokepoints.find((x) => x.id === chokeId);
  if (!C) return;
  const list = precedentsData.precedents.filter((p) => p.chokepoint === chokeId);
  cardEntity = null;
  markPoint(null);
  const bullets = (xs) => `<ul class="gap-list">${xs.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>`;
  const items = list.map((p) => `<section class="card-sec prec"><h3>${escapeHtml(p.period)}</h3>` +
    `<p>${escapeHtml(p.statement_ar)}</p>` +
    `<blockquote class="prec-q" dir="ltr">${escapeHtml(p.quote)}</blockquote>` +
    `<p class="sub">المصدر: ${escapeHtml(p.attributed_to)}</p>` +
    `<h4>أوجه الشبه (قراءة الأطلس)</h4>${bullets(p.similarities)}` +
    `<h4>أوجه الاختلاف (قراءة الأطلس)</h4>${bullets(p.differences)}` +
    `<p class="sub">تحفظ: ${escapeHtml(p.hedge)}</p></section>`).join("");
  const today = C.today
    ? `<section class="card-sec"><h3>الحالة المعاصرة</h3><p>${escapeHtml(C.today)}</p></section>`
    : `<p class="sub">لم يُضَف بعد وصف معاصر لهذا المضيق من مصدر موثّق، فلا تُعرض مقارنة بحالة اليوم.</p>`;
  openCard(cardHead({ title: C.name_ar, en: C.name_en, icon: "place", note: `${fmtInt(list.length)} سابقة موثّقة` }) +
    today + (items || `<p class="sub">لا سابقة مضافة لهذا المضيق بعد.</p>`) +
    `<p class="sub">الاقتباسات بالإنجليزية كما وردت في نص المصدر.</p>`);
}
const lensById = (id) => lensData?.lenses.find((x) => x.id === id) ?? null;
const lensAboutEl = document.getElementById("lens-about");
function renderLensButtons() {
  const box = document.getElementById("lens-list");
  if (!box || !lensData) return;
  box.replaceChildren(...lensData.lenses.map((L) => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.lens = L.id;
    b.setAttribute("aria-pressed", String(L.id === activeLens));
    b.textContent = L.ar;
    b.addEventListener("click", () => applyLens(L.id));
    return b;
  }));
}
function showLensAbout(L) {
  lensAboutEl.hidden = false;
  lensAboutEl.innerHTML = `<h3>عدسة ${escapeHtml(L.ar)}</h3><p class="sub">${escapeHtml(L.about)}</p>` +
    `<p class="sub">أسئلة للبدء:</p><ol>${L.questions.map((q) => `<li>${escapeHtml(q)}</li>`).join("")}</ol>`;
}
// moveTime=false: الزمن من الرابط نفسه (t) يبقى، وإلا تنتقل الخريطة إلى زمن العدسة
async function applyLens(id, { moveTime = true } = {}) {
  await lensReady;
  const L = lensById(id);
  if (!L) return false;
  activeLens = L.id;
  setMode("research");
  for (const [g, on] of Object.entries(L.layers)) {
    const cb = document.querySelector(`#layer-panel input[data-group="${g}"]`);
    if (cb && !cb.disabled && cb.checked !== on) cb.click();
  }
  if (moveTime) await loadBorders(timeKey(L.time));
  await loadSunan();
  if (L.sunna) {
    const s = sunanData?.sunan.find((x) => x.id === L.sunna);
    if (s) await selectSunna(s);
  } else if (activeSunna) clearSunna();
  for (const b of document.querySelectorAll("#lens-list button")) b.setAttribute("aria-pressed", String(b.dataset.lens === L.id));
  showLensAbout(L);
  writeHash();
  return true;
}

// ---------- «عن الطبقة»: مصدرها وترخيصها وتغطيتها (web/data/layers_info.json، مولَّد من المانيفست وملفات البيانات) ----------
const TIER_LABEL = { A: "ملك عام أو إسناد بسيط", B: "مرخّص بإسناد", C: "مرجع فقط" };
let layerInfo = null;
async function openLayerInfo(group) {
  layerInfo ??= await getJson("data/layers_info.json").catch(() => null);
  const g = layerInfo?.groups[group];
  if (!g) return;
  const srcs = g.sources.map((x) => `<div class="src">` +
    `<b>${x.landing ? `<a href="${escapeHtml(x.landing)}" target="_blank" rel="noopener">${escapeHtml(x.id)}</a>` : escapeHtml(x.id)}</b>` +
    `<div class="sub">${escapeHtml(x.attribution ?? "")}</div>` +
    `<div class="chips">${chip(`الفئة ${x.tier}: ${TIER_LABEL[x.tier] ?? ""}`, x.tier === "A" ? "tier-v" : "")}</div>` +
    `<div class="sub">الترخيص: ${escapeHtml(x.license ?? "")}</div></div>`).join("");
  openCard(cardHead({ title: g.ar, note: escapeHtml(g.about), chips: [chip("طبقة"), ...(g.coverage?.count != null ? [chip(`${g.coverage.label}: ${fmtInt(g.coverage.count)}`)] : [])] }) +
    (g.coverage ? `<section class="card-sec"><h3>${escapeHtml(g.coverage.label)}</h3><p>${escapeHtml(g.coverage.text)}</p></section>` : "") +
    `<section class="card-sec"><h3>المصادر</h3>${srcs || '<p class="sub">لا مصدر خارجي: تُحسب من بيانات الأطلس نفسها.</p>'}</section>` +
    aboutHtml([["أصل هذه المعلومات", "sources/manifest.json: لكل مصدر ترخيصه وتجزئة ملفه، وscripts/build_layer_info.mjs يولّد هذه البطاقة منه ومن ملفات البيانات"]]));
}
for (const lc of document.querySelectorAll("#layer-panel .layer-cards .lc, #layer-panel label.opt")) {
  const cb = lc.querySelector("input[data-group]");
  if (!cb) continue;
  const name = lc.querySelector(".lc-name")?.textContent.trim() ?? lc.textContent.trim();
  const b = Object.assign(document.createElement("button"), { type: "button", className: "lc-i", textContent: "i", title: `عن طبقة «${name}»` });
  b.setAttribute("aria-label", `عن طبقة ${name}`);
  b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); openLayerInfo(cb.dataset.group); });
  if (lc.classList.contains("lc")) lc.append(b);
}

// ---------- المفتاح الحيّ ----------
// صفوف للطبقات الظاهرة على الخريطة الآن فقط، بالرمز المرسوم عليها. أنواع المواقع من مواقع الحقبة المحمّلة، وأدوار
// الشواهد لا تظهر إلا حين تختار سُنّة أو رحلة، لأن عرض الحقبة يلوّنها لوناً واحداً.
const legendEl = document.getElementById("legend");
const legendBody = document.getElementById("legend-body");
const legendToggle = document.getElementById("legend-toggle");
if (firstVisit) legendToggle.setAttribute("aria-expanded", "false");
try { if (localStorage.getItem("atlas-legend") === "closed" || (localStorage.getItem("atlas-legend") === null && matchMedia("(max-width: 600px)").matches)) legendToggle.setAttribute("aria-expanded", "false"); } catch {}
legendToggle.addEventListener("click", () => {
  const open = legendToggle.getAttribute("aria-expanded") !== "true";
  legendToggle.setAttribute("aria-expanded", String(open));
  try { localStorage.setItem("atlas-legend", open ? "open" : "closed"); } catch {}
});
function scheduleLegend() {
  if (scheduleLegend.queued) return;
  scheduleLegend.queued = true;
  // بعد المهمة الجارية لا في الإطار التالي: يُجمع ما تغيّر معاً ولا يتأخر المفتاح ببطء الرسم
  queueMicrotask(() => { scheduleLegend.queued = false; renderLegend(); });
}
function renderLegend() {
  const row = (sw, text, sub = "") => `<div class="lg-row"><i class="lg-sw lg-${sw}"></i><span>${text}${sub ? ` <span class="sub">${sub}</span>` : ""}</span></div>`;
  const rows = [];
  if (groupShown("borders")) rows.push(row("borders", "دول وكيانات", "لون ثابت لكل كيان عبر الزمن"), row("approx", "حد تقريبي", "منطقة لا خط"));
  if (groupShown("peoples")) rows.push(row("peoples", "شعوب وقبائل", "انتماء لا سيادة"));
  if (groupShown("places") && placesData) {
    const kinds = new Set(placesData.features.map((f) => placeKind(f.properties.coord_status)));
    for (const k of ["site", "approx", "city"]) if (kinds.has(k)) rows.push(row(k === "approx" ? "approxsite" : k, PLACE_KIND_LABEL[k]));
  }
  if (groupShown("claims")) {
    if (claimView.override && claimView.sunna) rows.push(row("ev", "شاهد مؤيد للسُّنّة"), row("lim", "شاهد مقيِّد لها"), row("both", "مكان فيه الدوران"));
    else rows.push(row("ev", "مكان شاهد موثّق", "الحجم بعدد شواهده"));
  }
  if (groupShown("demography")) rows.push(row("demo", "السكان", "ارتفاع العمود بالجذر التربيعي للعدد"));
  if (groupShown("lights")) rows.push(row("lights", "أضواء الليل اليوم", "NASA Black Marble"));
  legendEl.hidden = rows.length === 0;
  legendBody.innerHTML = rows.join("");
}

// ---------- السنن ----------
const sunanListEl = document.getElementById("sunan-list");
const sunanDetailEl = document.getElementById("sunan-detail");
let sunanData = null;
let activeSunna = null;

// العدسات التحليلية: تصنيف تحليلي للمشروع لكل شاهد، يُعرض في بطاقة السُّنّة ملخصاً بعدد كل نوع.
// المرجعية (فيبر): من أين تأتي السلطة. الوسيط: القناة التي وصل بها الخطاب. ملفاتها في web/data/lenses/.
const LENSES = [
  { file: "authority", title: "عدسة المرجعية (فيبر)", data: null },
  { file: "medium", title: "عدسة الوسيط", data: null },
  { file: "need", title: "عدسة الحاجة", data: null },
  { file: "cost", title: "عدسة الكلفة", data: null },
];
lensesReady = Promise.all(LENSES.map((L) => getJson(`data/lenses/${L.file}.json`).then((d) => { L.data = d; return d; }).catch(() => null)))
  .then(() => { if (activeSunna && sunanData) renderSunna(sunanData.sunan.find((x) => x.id === activeSunna.id), activeSunna.placesLinked ?? false); });
function lensSummaryHtml(s) {
  const ids = [...s.supporting, ...s.limiting].map((x) => x.id ?? x.claim).filter(Boolean);
  return LENSES.filter((L) => L.data).map((L) => {
    const byClaim = new Map(L.data.entries.map((e) => [e.claim, e]));
    const counts = {};
    for (const id of ids) { const e = byClaim.get(id); if (e) counts[e.type] = (counts[e.type] ?? 0) + 1; }
    const parts = Object.entries(counts).map(([t, n]) => `${L.data._meta.types[t]} ×${n}`);
    if (!parts.length) return "";
    // الغياب معلومة بذاته، وتخمين المحرر (إن وُجد) يظهر معلَّماً منفصلاً عن نص الشاهد
    const guesses = L.data.entries.filter((e) => ids.includes(e.claim) && e.analysis);
    const guessHtml = guesses.length
      ? `<details class="lens-guess"><summary class="sub">تخمين المحرر (لا يستند إلى نص الشاهد)</summary>${guesses.map((e) => `<p class="sub">${escapeHtml(e.analysis)}</p>`).join("")}</details>`
      : "";
    return `<div class="lens-authority"><span class="sub"><b>${escapeHtml(L.title)}:</b> ${escapeHtml(parts.join("، "))}. <i>تصنيف تحليلي للمشروع، لا ادعاء من المصدر.</i></span>${guessHtml}</div>`;
  }).join("");
}
// روابط التحليل (scripts/build_analysis_links.py): مختبر الفرضية، وتعارض داخل المكان، وخيط الشاهد عبر المكان
let analysisLinks = null;
const analysisReady = getJson("data/analysis/links.json").then((d) => { analysisLinks = d; return d; }).catch(() => null);
// سجل الادعاءات من تاريخ Git (scripts/build_claim_history.py): متى أُضيفت شواهد السُّنّة، ومتى عُدّلت آخر مرة
let claimHistory = null;
let claimHistoryReady = null;
function ensureClaimHistory() {
  claimHistoryReady ??= getJson("data/claim_history.json").then((d) => { claimHistory = d.claims; if (activeSunna && sunanData) renderSunna(sunanData.sunan.find((x) => x.id === activeSunna.id), activeSunna.placesLinked ?? false); }).catch(() => null);
  return claimHistoryReady;
}
function historyHtml(s) {
  if (!claimHistory) { ensureClaimHistory(); return ""; }
  const ids = [...s.supporting, ...s.limiting].map((x) => x.id ?? x.claim).filter(Boolean);
  const hs = ids.map((id) => claimHistory[id]).filter(Boolean);
  if (!hs.length) return "";
  const first = hs.map((h) => h.added.date).sort()[0];
  const last = hs.map((h) => h.last.date).sort().reverse()[0];
  return `<div class="ana-history"><span class="sub"><b>سجل الشواهد:</b> أقدمها أُضيف في ${escapeHtml(first)}، وآخر تعديل في ${escapeHtml(last)}. <i>لا يسجّل الأطلس بعد من راجع كل شاهد.</i></span></div>`;
}
function analysisBlockHtml(s) {
  if (!analysisLinks) return "";
  const parts = [historyHtml(s)];
  const conf = analysisLinks.conflicts.filter((c) => c.sunna === s.id);
  for (const c of conf) {
    parts.push(`<div class="ana-conflict"><span class="sub"><b>تعارض داخل المكان:</b> ${escapeHtml(c.place)}: ${c.sup.length} شاهد مؤيد، و${c.lim.length} مقيِّد لهذه السُّنّة في المكان نفسه. <i>تُقرأ الروايتان معاً، فالتعارض لا يُحسم هنا.</i></span></div>`);
  }
  const ids = [...s.supporting, ...s.limiting].map((x) => x.id ?? x.claim).filter(Boolean);
  const places = new Set();
  for (const id of ids) for (const t of analysisLinks.threads[id] ?? []) places.add(t.place);
  if (places.size) parts.push(`<div class="ana-thread"><span class="sub"><b>خيط عبر المكان:</b> شواهد هذه السُّنّة تشترك في أماكن مع شواهد أخرى: ${escapeHtml([...places].join("، "))}.</span></div>`);
  // بصمة المكان: توزيع العدسات الأربع على شواهده، ليقرأ الباحث الأماكن بالأدوات لا بالأسماء وحدها
  for (const pl of places) {
    const prof = analysisLinks.profiles?.[pl];
    if (!prof) continue;
    const lines = Object.entries(prof).map(([lens, types]) => {
      const L = LENSES.find((x) => x.file === lens);
      const label = L ? L.title.replace(/^عدسة /, "") : lens;
      const items = Object.entries(types).map(([t, n]) => `${L?.data?._meta.types[t] ?? t} ×${n}`).join("، ");
      return `<span class="prof-line">${escapeHtml(label)}: ${escapeHtml(items)}</span>`;
    }).join("");
    parts.push(`<div class="ana-profile"><span class="sub"><b>بصمة ${escapeHtml(pl)}:</b></span>${lines}</div>`);
  }
  return parts.join("");
}
// مختبر الفرضية: جدول السُّنن × الحقب، بعدد المؤيد والمقيِّد في كل خلية. الخلية الفارغة فجوة في الشواهد، وتُعرض كذلك.
function renderLab() {
  if (!analysisLinks || !sunanData) return;
  let lab = document.getElementById("sunan-lab");
  if (!lab) {
    lab = document.createElement("details");
    lab.id = "sunan-lab";
    lab.className = "lab";
    lab.innerHTML = `<summary>مختبر الفرضية: الشواهد عبر الحقب</summary><div id="sunan-lab-body"></div>`;
    sunanDetailEl.before(lab);
  }
  const eras = [1, 2, 3, 4, 5, 6, 7, 8];
  const head = `<div class="lab-head" aria-hidden="true"><span></span>${eras.map((e) => `<span>${e}</span>`).join("")}</div>`;
  const rows = analysisLinks.matrix.map((r) => {
    const cells = eras.map((e) => {
      const c = r.eras[String(e)];
      if (!c) return `<span class="lab-cell lab-gap" title="لا شاهد في هذه الحقبة">—</span>`;
      return `<span class="lab-cell"><span class="lab-sup">+${c.sup}</span><span class="lab-lim">−${c.lim}</span></span>`;
    }).join("");
    // الصف زرّ لوحي: يُعلن قارئ الشاشة شواهده كاملة، والخلايا المرئية تُخفى عنه تجنباً للتكرار
    const spoken = eras.map((e) => { const c = r.eras[String(e)]; return c ? `الحقبة ${e}: ${c.sup} مؤيد، ${c.lim} مقيِّد` : `الحقبة ${e}: لا شاهد`; }).join("، ");
    return `<div class="lab-row" role="button" tabindex="0" aria-label="${escapeHtml(`${r.name}. ${spoken}. افتح السُّنّة`)}" data-sunna="${escapeHtml(r.sunna)}"><div class="lab-name" aria-hidden="true">${escapeHtml(r.name)}</div><div class="lab-cells" aria-hidden="true">${cells}</div></div>`;
  }).join("");
  document.getElementById("sunan-lab-body").innerHTML =
    `<p class="sub">عدد الشواهد المؤيدة (+) والمقيِّدة (−) لكل سُنّة في كل حقبة. الفجوات (—) تبيّن ما لم يُوثَّق بعد، وليست نفياً للسُّنّة.</p>` +
    `<div class="lab-grid" role="group" aria-label="جدول الشواهد: السُّنن والحقب">${head}${rows}</div>`;
  const openRow = (tr) => {
    const sn = sunanData.sunan.find((x) => x.id === tr.dataset.sunna);
    if (sn) selectSunna(sn);
  };
  for (const tr of document.querySelectorAll("#sunan-lab-body .lab-row[data-sunna]")) {
    tr.addEventListener("click", () => openRow(tr));
    tr.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openRow(tr); }
    });
  }
}
analysisReady.then(renderLab);
// التقدير (verification/ESTIMATIVE.md): الاحتمال بلفظ من المقياس ومداه، والثقة منفصلة عنه ومحسوبة من الشواهد ودرجاتها
function assessmentHtml(s) {
  const a = s.assessment;
  if (!a) return "";
  const est = sunanData?._meta?.estimative;
  if (a.likelihood === "unassessed") return `<div class="assess"><div class="assess-head"><span class="assess-l">${escapeHtml(a.likelihood_ar)}</span></div><p class="sub">${escapeHtml(a.why)}</p></div>`;
  const b = a.basis;
  return `<div class="assess"><div class="assess-head"><span class="assess-l">${escapeHtml(a.likelihood_ar)} <bdi dir="ltr">${a.range[0]}–${a.range[1]}%</bdi></span>` +
    `<span class="assess-c">${escapeHtml(a.confidence_ar)}</span></div>` +
    `<p class="sub">الاحتمال هنا: ${escapeHtml(est?.proposition ?? "")}. والثقة منفصلة عنه: قوة الشواهد التي يقوم عليها الحكم.</p>` +
    `<p class="assess-why">${escapeHtml(a.why)}</p>` +
    `<details class="research-only"><summary class="sub">الافتراضات وأساس الثقة</summary><ul class="gap-list">${a.assumptions.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>` +
    `<p class="sub">أساس الثقة: ${fmtInt(b.facts)} وقائع مرجّحة أو مؤكدة، و${fmtInt(b.views)} آراء موافقة لا تُحسب وقائع، و${fmtInt(b.limiting)} مقيِّد، و${fmtInt(b.quant_decisive)} من ${fmtInt(b.quant_total)} اختبار كمي حاسم. القاعدة: ${escapeHtml(est?.confidence?.[a.confidence]?.rule ?? "")}.</p></details>` +
    (a.review ? `<p class="sub">${a.review.agree ? "اتفق التقديران المستقلان." : `قدّر التقدير الثاني «${escapeHtml(a.review.second_ar)}»، والحسم: ${escapeHtml(a.review.resolution)}`}</p>` : "") +
    `<p class="sub">${escapeHtml(est?.status?.[a.status] ?? "")}${a.owner?.note ? `: ${escapeHtml(a.owner.note)}` : ""}.</p></div>`;
}
function renderSunna(s, placesLinked) {
  const khaldun = s.khaldun.map((k) => `<div class="khaldun">«${escapeHtml(k.quote)}»<div class="sub">ابن خلدون، المقدمة: ${escapeHtml(k.location)}</div></div>`).join("");
  const support = s.supporting.length
    ? s.supporting.map((c) => claimHtml(c, "support")).join("")
    : `<p class="sub">لا شواهد مؤيدة موثّقة بعد.</p>`;
  const limits = s.limiting.map((x) => {
    if (x.kind === "claim") return claimHtml({ ...x, statement: `${x.statement} — ${x.note}` }, "limit");
    if (x.kind === "khaldun") return `<div class="ev limit">«${escapeHtml(x.quote)}» <span class="sub">(${escapeHtml(x.location)})</span><div class="sub">${escapeHtml(x.note)}</div></div>`;
    return `<div class="ev limit research-only">${escapeHtml(x.note)}</div>`;
  }).join("");
  const antecedents = (s.antecedents || []).length
    ? `<details class="research-only"><summary class="sub">صياغات سابقة للفكرة (لا تُحسب شواهد)</summary>${s.antecedents.map((c) => claimHtml({ ...c, statement: `${c.statement} — ${c.why}` }, "antecedent")).join("")}</details>`
    : "";
  const modern = s.modern.length
    ? `<details class="research-only"><summary class="sub">قراءات حديثة (إحالة عامة لم تُقتبس)</summary>${s.modern.map((m) => `<div class="sub">${escapeHtml(m.work)}: ${escapeHtml(m.note)}</div>`).join("")}</details>`
    : "";
  const quant = (s.quantitative || []).length
    ? `<div class="quant"><div class="sub"><b>اختبار كمي ببيانات Seshat</b> (ارتباط لا سببية):</div>` +
      s.quantitative.map((q) => `<div class="ev"><span class="badge">${escapeHtml(q.verdict)}</span> ${escapeHtml(q.scope)}<div class="sub research-only">${escapeHtml(q.text)}</div></div>`).join("") +
      `</div>`
    : "";
  const mapNote = placesLinked ? `<p class="sub">أماكن الشواهد على الخريطة بدورها في السُّنّة: <span class="role-dot sup"></span>المؤيدة، و<span class="role-dot lim"></span>المقيِّدة، وما فيه الاثنان بحلقة.</p>` : `<p class="sub">لا أماكن موثّقة الإحداثيات لشواهد هذه السُنّة بعد.</p>`;
  const journey = (typeof journeyIndex !== "undefined" ? journeyIndex : []).find((j) => j.sunna === s.id);
  sunanDetailEl.innerHTML =
    (journey ? `<div class="row"><button type="button" data-start-journey="${escapeHtml(journey.id)}">ابدأ رحلة هذه السُّنّة (${journey.steps} خطوات)</button></div>` : "") +
    `<div class="hyp">${escapeHtml(s.hypothesis)}</div>` +
    `<span class="badge">${escapeHtml(s.strength)}: ${s.supporting.length} مؤيد، ${s.limiting.length} مقيِّد</span>` +
    assessmentHtml(s) + lensSummaryHtml(s) + analysisBlockHtml(s) + khaldun + quant + mapNote + support + limits + antecedents + modern;
}
function clearSunna() {
  activeSunna = null;
  sunanRing?.show(null);
  writeHash();
}
async function selectSunna(s) {
  if (typeof passportNote === "function") passportNote("sunna", s.id);
  sunanRing?.show(s.id); // يدوّر الدوّار إلى السُّنّة، ويضبط aria-pressed
  const ids = [...s.supporting, ...s.limiting].filter((x) => x.id).map((x) => x.id);
  activeSunna = { id: s.id, ids };
  writeHash();
  const ready = await ensureClaimPoints();
  let linked = [];
  if (ready && ids.length) {
    linked = claimPoints.features.filter((f) => ids.some((id) => f.properties.claim_ids.includes(`,${id},`)));
    showClaimPoints(linked.length > 0, ["any", ...ids.map((id) => ["in", `,${id},`, ["get", "claim_ids"]])], s.id);
    fitTo(linked, 4);
  } else if (ready) {
    showClaimPoints(false);
  }
  if (activeSunna) activeSunna.placesLinked = linked.length > 0;
  renderSunna(s, linked.length > 0);
}
// دوّار السنن: بطاقات على أسطوانة تدوّرها اليد أو الأسهم، والسُّنّة المواجهة هي المختارة.
// كل تفاعل يمرّ على onPick نفسه الذي كان يستدعيه زرّ السُّنّة، فلا يتكرر المنطق.
let sunanRing = null;
const strengthKind = (s) => (s.includes("متعددة") ? "m" : s.includes("قليلة") ? "f" : "n");
function buildSunanRing(list, sunnas, onPick) {
  const rot = document.createElement("div");
  rot.className = "sunan-rot";
  list.appendChild(rot);
  const n = sunnas.length, step = 360 / n;
  const cards = sunnas.map((s, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sunan-card";
    b.title = s.name;
    b.dataset.sunna = s.id;
    b.setAttribute("aria-pressed", "false");
    b.innerHTML =
      `<span class="sc-name">${escapeHtml(s.name.replace("سُنّة ", ""))}</span>` +
      `<span class="sc-hyp">${escapeHtml(s.hypothesis)}</span>` +
      `<span class="sc-st"><i class="sc-dot ${strengthKind(s.strength)}"></i>${escapeHtml(s.strength)} · ${s.supporting.length} مؤيد، ${s.limiting.length} مقيِّد</span>`;
    b.addEventListener("click", () => { if (performance.now() - dragEnd < 300) return; onPick(s, "click"); });
    rot.appendChild(b);
    return b;
  });
  let angle = 0, target = 0, raf = 0, activeIdx = -1, radius = 190, dragMoved = false, drag = null, dragEnd = 0;

  // كل بطاقة تحمل تحويلها الكامل، فلا سياق ثلاثي متداخل يُفسد الترتيب؛ وترتيب الطبقات من درجة المواجهة
  function render() {
    cards.forEach((b, i) => {
      const a = angle + i * step;
      const rel = (((a % 360) + 360) % 360);
      const facing = Math.cos((rel * Math.PI) / 180); // 1 مواجهة، و-1 في الخلف
      b.style.transform = `translate(-50%, -50%) rotateX(-6deg) rotateY(${a}deg) translateZ(${radius}px)`;
      b.style.zIndex = String(Math.round(100 * facing) + 200);
      b.style.opacity = String(facing < -0.35 ? 0 : 0.3 + 0.7 * Math.max(0, facing));
      b.style.pointerEvents = facing > -0.2 ? "auto" : "none";
    });
  }
  function layout() {
    const w = list.clientWidth;
    if (w < 120) return; // مطويّة: تُحسب عند ظهورها (ResizeObserver)
    // نصف قطر يُبقي الجيران الحاليين داخل الإطار فيُنقرون، والبطاقة المواجهة تبقى مقروءة
    radius = Math.round(Math.min(200, w * 0.44));
    list.style.setProperty("--sr", `${radius}px`);
    list.style.setProperty("--sw", `${Math.round(Math.min(176, w * 0.46))}px`);
    render();
  }
  function tick() {
    const d = target - angle;
    if (Math.abs(d) < 0.05) { angle = target; render(); raf = 0; return; }
    angle += d * 0.14;
    render();
    raf = requestAnimationFrame(tick);
  }
  // أقصر طريق إلى الزاوية المطلوبة، ثم انزلاق ناعم (أو قفزة عند تقليل الحركة)
  function rotateTo(i) {
    let t = -i * step;
    while (t - angle > 180) t -= 360;
    while (t - angle < -180) t += 360;
    target = t;
    if (reduceMotion) { angle = t; render(); return; }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function show(id) {
    activeIdx = id ? sunnas.findIndex((s) => s.id === id) : -1;
    cards.forEach((b, i) => {
      b.setAttribute("aria-pressed", String(i === activeIdx));
      b.classList.toggle("on", i === activeIdx);
      b.tabIndex = i === Math.max(activeIdx, 0) ? 0 : -1;
    });
    if (activeIdx >= 0) rotateTo(activeIdx);
  }

  list.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    cancelAnimationFrame(raf); raf = 0;
    dragMoved = false;
    drag = { x0: e.clientX, a0: angle, x: e.clientX, t: performance.now(), v: 0, id: e.pointerId };
  });
  list.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x0;
    if (!dragMoved && Math.abs(dx) > 6) { dragMoved = true; list.setPointerCapture(e.pointerId); list.classList.add("drag"); }
    if (!dragMoved) return;
    angle = target = drag.a0 + dx * 0.3;
    const now = performance.now();
    drag.v = (e.clientX - drag.x) / Math.max(1, now - drag.t);
    drag.x = e.clientX; drag.t = now;
    render();
  });
  const endDrag = () => {
    if (!drag) return;
    const moved = dragMoved, v = drag.v;
    drag = null;
    list.classList.remove("drag");
    if (!moved) return;
    dragEnd = performance.now(); // النقرة التي تلي السحب تُتجاهل، أما لوحة المفاتيح فلا
    // يستقر الدوّار على السُّنّة الأقرب بعد زخم الرمية
    const thrown = angle + v * 260;
    const i = (((Math.round(-thrown / step)) % n) + n) % n;
    onPick(sunnas[i], "focus");
  };
  list.addEventListener("pointerup", endDrag);
  list.addEventListener("pointercancel", () => { drag = null; list.classList.remove("drag"); });
  list.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const cur = cards.indexOf(document.activeElement);
    const base = cur >= 0 ? cur : Math.max(activeIdx, 0);
    const next = (base + (e.key === "ArrowLeft" ? 1 : -1) + n) % n;
    cards[next].focus({ preventScroll: true });
    onPick(sunnas[next], "focus");
  });
  if (window.ResizeObserver) new ResizeObserver(layout).observe(list);
  else layout();
  return { show };
}
function loadSunan() {
  sunanReady ??= loadSunanNow().then((x) => { renderLab(); return x; });
  return sunanReady;
}
async function loadSunanNow() {
  try { [sunanData] = await Promise.all([getJson("data/sunan.json"), gradingReady]); } catch (err) { sunanDetailEl.textContent = `تعذّر تحميل السنن: ${err.message}`; return; }
  for (const s of sunanData.sunan) {
    for (const c of s.supporting) if (c.id) { const r = claimSunnaRoles.get(c.id) ?? { sup: [], lim: [] }; r.sup.push(s.id); claimSunnaRoles.set(c.id, r); }
    for (const c of s.limiting) if (c.id) { const r = claimSunnaRoles.get(c.id) ?? { sup: [], lim: [] }; r.lim.push(s.id); claimSunnaRoles.set(c.id, r); }
    for (const c of s.supporting) if (c.id) claimRoles.set(c.id, [...(claimRoles.get(c.id) ?? []), { name: s.name, role: "support" }]);
    for (const c of s.limiting) if (c.id) claimRoles.set(c.id, [...(claimRoles.get(c.id) ?? []), { name: s.name, role: "limit" }]);
  }
  sunanRing = buildSunanRing(sunanListEl, sunanData.sunan, (s, how) => {
    // الضغط على السُّنّة المختارة يلغي اختيارها ويعيد أماكن الشواهد إلى حقبة الزمن الحالي
    if (how === "click" && activeSunna?.id === s.id) { clearSunna(); showClaimPoints(false); sunanDetailEl.textContent = ""; return; }
    if (activeSunna?.id === s.id) { sunanRing.show(s.id); return; }
    selectSunna(s);
  });
}

map.on("load", () => { loadSunan(); });

// ---------- لوحة التحولات: مطابقة جغرافية بين خريطتين (مسبقة الحساب في scripts/build_transitions.py) ----------
const TRANSITION_KEYS = [...BORDER_YEARS.map(String), "modern"];
const transitionLabel = (k) => (k === "modern" ? "الدول اليوم" : yearLabel(k));
const trFrom = document.getElementById("tr-from");
const trTo = document.getElementById("tr-to");
const trResultEl = document.getElementById("tr-result");
const trOptions = TRANSITION_KEYS.map((k) => `<option value="${k}">${escapeHtml(transitionLabel(k))}</option>`).join("");
trFrom.innerHTML = trOptions;
trTo.innerHTML = trOptions;
trFrom.value = "1800";
trTo.value = "1945";
const pct = (x) => `${Math.round(x * 100)}%`;
// زر اسم يُظهر الكيان على خريطة سنته
// الأسماء العربية لكيانات السنتين المعروضتين (تُملأ في showTransition)، والإنجليزي في التلميح ومفتاح الإبراز
let trAr = {};
let trShown = {};
const entBtn = (name, key) => {
  const ar = trAr[key]?.get(name);
  const shown = trShown[key]?.get(name) ?? name;
  return `<button type="button" class="ent${ar ? "" : " latin"}" data-key="${escapeHtml(key)}" data-name="${escapeHtml(name)}" title="${escapeHtml(shown)}">${escapeHtml(ar ?? shown)}</button>`;
};
// المصير والمنشأ: علاقات مكانية بين خريطتين، لا أحكام تاريخية بالسببية
const FATES = [
  ["split", "انقسمت أرضه", "كيانان أو أكثر أخذ كل منهما 10% فأكثر من أرضه"],
  ["succeeded", "خلفه اسم آخر على معظم أرضه", "أكثر من نصف أرضه في كيان واحد، وأكثر من نصف ذلك الكيان من أرضه: تغيّر اسم أو خلافة دولة"],
  ["absorbed", "دخلت أرضه في كيان أوسع", "ربع أرضه فأكثر صار جزءاً صغيراً من كيان أكبر"],
  ["reduced", "تقلّص", "بقي ربع أرضه فأكثر في كيان قائم عليها، وما بقي بلا كيان مسمّى"],
  ["dispersed", "توزّعت أرضه بين كيانات صغيرة", "لم يأخذ أي كيان ربع أرضه"],
  ["vanished", "زال ولم يغطِّ أرضه كيان مسمّى", "أقل من ربع أرضه تحت كيانات مسمّاة في الخريطة الثانية"],
  ["name_moved", "بقي اسمه في موضع آخر", "الاسم نفسه لكن التداخل أقل من الربع"],
  ["kept", "بقي اسمه", "الاسم نفسه على جزء من الأرض نفسها"],
];
const ORIGINS = [
  ["merged", "تكوّن من أراضي عدة كيانات", "كيانان أو أكثر أسهم كل منهما بـ 10% فأكثر من أرضه"],
  ["carved", "قام على جزء من كيان أوسع", "ربع أرضه فأكثر من كيان أكبر منه"],
  ["expanded", "قام على كيان سابق وتجاوزه", "أكثر من نصف أرض الكيان السابق فيه، وأكثر أرضه من خارجه"],
  ["assembled", "تجمّع من قطع صغيرة", "لم يُسهم أي كيان بربع أرضه"],
  ["new_land", "قام على أرض لم يسمّها المصدر", "أقل من ربع أرضه تحت كيانات مسمّاة في الخريطة الأولى"],
];
const trCache = new Map();
async function transitionData(a, b) {
  const k = `${a}__${b}`;
  if (!trCache.has(k)) trCache.set(k, getJson(`data/transitions/${k}.json`));
  return trCache.get(k);
}
function linkText(links, i, key) {
  // links: [الاسم، نصيبه من أرض الأول، نصيب الأول من أرضه]
  return links.filter((l) => l[i] >= 0.1).map((l) => `<span class="lk">${entBtn(l[0], key)} <span class="sub">${pct(l[i])}</span></span>`).join(" · ");
}
function fateLine(r, a, b) {
  const f = r.fate;
  const head = `${entBtn(r.name, a)}${r.precision === 1 ? ' <span class="sub" title="حدود تقريبية في المصدر">≈</span>' : ""}`;
  if (f.type === "kept" || f.type === "name_moved") {
    const ratio = f.area_ratio;
    const change = ratio >= 1.5 ? `اتسع ×${ratio.toFixed(1)}` : ratio <= 0.67 ? `تقلّص إلى ${pct(ratio)}` : "";
    return `<li>${head}${change ? ` <span class="sub">${change}</span>` : ""}<span class="sub research-only"> · بقي ${pct(f.retained)} من أرضه تحت الاسم</span></li>`;
  }
  if (f.type === "dispersed" || f.type === "vanished") return `<li>${head} <span class="sub research-only">تغطية الكيانات المسمّاة: ${pct(f.named_cover)}</span></li>`;
  return `<li>${head} ← ${linkText(r.links, 1, b)}</li>`;
}
function originLine(r, a, b) {
  const o = r.origin;
  const head = entBtn(r.name, b);
  if (o.type === "assembled" || o.type === "new_land") return `<li>${head} <span class="sub research-only">تغطية الكيانات المسمّاة: ${pct(o.named_cover)}</span></li>`;
  return `<li>${head} ← ${linkText(r.links, 2, a)}</li>`;
}
function group(label, help, items) {
  if (!items.length) return "";
  return `<details><summary>${escapeHtml(label)} <b>${items.length}</b></summary><p class="sub">${escapeHtml(help)}</p><ul class="tr-list">${items.join("")}</ul></details>`;
}
let trRequest = 0;
async function showTransition() {
  const req = ++trRequest;
  let a = trFrom.value;
  let b = trTo.value;
  if (a === b) { trResultEl.textContent = "اختر سنتين مختلفتين."; return; }
  const swapped = TRANSITION_KEYS.indexOf(a) > TRANSITION_KEYS.indexOf(b);
  if (swapped) [a, b] = [b, a];
  trResultEl.textContent = "جارٍ التحميل...";
  let d;
  try { d = await transitionData(a, b); } catch (err) { if (req === trRequest) trResultEl.textContent = `تعذّر تحميل المقارنة: ${err.message}`; return; }
  if (req !== trRequest) return; // تغيّر الاختيار أثناء التحميل
  trAr = { [a]: new Map(d.from.filter((r) => r.name_ar).map((r) => [r.name, r.name_ar])), [b]: new Map(d.to.filter((r) => r.name_ar).map((r) => [r.name, r.name_ar])) };
  trShown = { [a]: new Map(d.from.filter((r) => r.name_shown).map((r) => [r.name, r.name_shown])), [b]: new Map(d.to.filter((r) => r.name_shown).map((r) => [r.name, r.name_shown])) };
  const c = d.counts;
  const n = (side, t) => c[side][t] ?? 0;
  const fates = FATES.map(([t, label, help]) => group(label, help, d.from.filter((r) => r.fate.type === t).map((r) => fateLine(r, a, b))));
  const origins = ORIGINS.map(([t, label, help]) => group(label, help, d.to.filter((r) => r.origin.type === t).map((r) => originLine(r, a, b))));
  trResultEl.innerHTML =
    (swapped ? `<p class="sub">رُتّبت السنتان زمنياً.</p>` : "") +
    `<p>من ${escapeHtml(transitionLabel(a))} (${d.from.length} كياناً مسمّى) إلى ${escapeHtml(transitionLabel(b))} (${d.to.length}): ` +
    `بقي اسم <b>${n("from", "kept")}</b>، وحلّ اسم آخر على معظم أرض <b>${n("from", "succeeded")}</b>، وانقسم <b>${n("from", "split")}</b>، ودخل <b>${n("from", "absorbed")}</b> في كيان أوسع.</p>` +
    `<h4 class="tr-h">مصير كيانات ${escapeHtml(transitionLabel(a))}</h4>${fates.join("")}` +
    `<h4 class="tr-h">منشأ الكيانات الجديدة في ${escapeHtml(transitionLabel(b))}</h4>${origins.join("")}`;
}
// الضغط على اسم يعرض حدود سنته ويقرّب إليه ويبرزه
trResultEl.addEventListener("click", async (e) => {
  const btn = e.target.closest("button.ent");
  if (!btn) return;
  const key = btn.dataset.key === "modern" ? "modern" : Number(btn.dataset.key);
  const data = await loadBorders(key);
  if (!data) return;
  const name = btn.dataset.name;
  const feats = data.features.filter((f) => f.properties.NAME === name);
  if (!feats.length) return;
  const bb = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = (c) => { if (typeof c[0] === "number") { bb[0] = Math.min(bb[0], c[0]); bb[1] = Math.min(bb[1], c[1]); bb[2] = Math.max(bb[2], c[0]); bb[3] = Math.max(bb[3], c[1]); } else c.forEach(walk); };
  for (const f of feats) walk(f.geometry.coordinates);
  map.setFilter("borders-highlight", ["==", ["get", "NAME"], name]);
  map.fitBounds([[bb[0], bb[1]], [bb[2], bb[3]]], { padding: fitPadding(), maxZoom: 6 });
});
trFrom.addEventListener("change", showTransition);
trTo.addEventListener("change", showTransition);
showTransition();

// ---------- حَكَم النقر: أعلى ما تحت المؤشر أولوية يفتح بطاقته، وما تحته يُذكر فيها ----------
// الشاهد أولاً، ثم الموقع، ثم السكان، ثم الشعب، ثم الكيان؛ والأرض بلا كيان مسمّى لا تُعرض إلا إن لم يكن تحت المؤشر غيرها.
const CLICKABLE = [
  { layer: "claim-points", kind: "شواهد", label: (p) => p.name_ar, open: openClaimCard },
  { layer: "places", kind: "موقع", label: (p) => p.name_ar, open: openPlaceCard },
  { layer: "demography", kind: "سكان", label: demoTitle, open: openDemoCard },
  { layer: "peoples-fill", kind: "شعب", label: entityTitle, open: (f) => openEntityCard(f, "people") },
  { layer: "borders-fill", kind: "كيان", label: entityTitle, open: (f) => openEntityCard(f, "state") },
];
function showHit(hit) {
  cardCurrent = hit;
  hit.c.open(hit.f);
}
map.on("click", (e) => {
  const layers = CLICKABLE.map((c) => c.layer).filter((id) => map.getLayer(id));
  const feats = layers.length ? map.queryRenderedFeatures(e.point, { layers }) : [];
  const hits = [];
  for (const c of CLICKABLE) {
    const f = feats.find((x) => x.layer.id === c.layer && (c.layer !== "borders-fill" || x.properties.NAME)) ?? (c.layer === "demography" ? demoHitAt(e.point) : null);
    if (f) hits.push({ c, f });
  }
  if (!hits.length) {
    const blank = feats.find((x) => x.layer.id === "borders-fill");
    if (blank) hits.push({ c: CLICKABLE[CLICKABLE.length - 1], f: blank });
  }
  if (!hits.length) { if (!cardEl.hidden) closeCard(); return; }
  cardAlso = hits.slice(1);
  showHit(hits[0]);
  // على الجوال تغطي الورقة السفلية نصف الشاشة: يُنقل المختار إلى ما فوقها
  if (isNarrow()) easePadding(e.lngLat);
});
cardBody.addEventListener("click", (e) => {
  const t = e.target.closest("[data-also], [data-follow], [data-time], [data-pin]");
  if (!t) return;
  if (t.dataset.pin) {
    pinned = t.dataset.pin === "on" ? cardEntity?.facts ?? null : null;
    showHit(cardCurrent);
  } else if (t.dataset.also != null) {
    const i = Number(t.dataset.also);
    const next = cardAlso[i];
    cardAlso = [cardCurrent, ...cardAlso.filter((_, j) => j !== i)];
    showHit(next);
  } else if (t.dataset.follow) {
    followEntity(timeKey(t.dataset.follow));
  } else {
    loadBorders(t.dataset.time);
  }
});

// ---------- الزمن الحالي في اللوحة ----------
const nowYearEl = document.getElementById("now-year");
const nowEraEl = document.getElementById("now-era");
const nowDescEl = document.getElementById("now-desc");
const nowStatsEl = document.getElementById("now-stats");
let claimsIndex = null;
getJson("data/claims_index.json").then((idx) => { claimsIndex = idx; renderBands(); if (time.key != null) renderNow(); }).catch(() => {});
let nowParts = {};
function renderNow(parts) {
  if (parts) nowParts = parts;
  const { names, labels, places, era } = nowParts;
  if (!era) return;
  nowYearEl.textContent = yearText(time.key);
  nowEraEl.textContent = `الحقبة ${era.id}: ${era.label}`;
  nowDescEl.textContent = era.desc;
  const all = labels?.labels ?? [];
  const ar = all.filter((l) => l.ar).length;
  const claims = claimsIndex?.find((c) => c.era === era.id)?.count;
  nowStatsEl.innerHTML = vitalsHtml({ era, names, all, ar, places, claims });
  if (!popSeries) loadPopSeries().then(() => { if (nowParts.era) nowStatsEl.innerHTML = vitalsHtml({ ...vitalsArgs() }); });
  setLayerCount("labels", all.length ? `العربية: ${fmtInt(ar)} من ${fmtInt(all.length)}` : "");
  if (parts) document.dispatchEvent(new CustomEvent("atlas:time"));
}
// ---------- المؤشرات الحيوية للحقبة ----------
// كل رقم محسوب من ملفات البيانات المحمّلة، لا مكتوب باليد. وخط كل مؤشر عبر الحقب الثماني والنقطة الذهبية حقبة الخريطة.
// السكان: مجموع أقاليم HYDE (عبر OWID) في سنة تمثيلية لكل حقبة، ومجموع دول Gapminder للحقبة الثامنة.
let popSeries = null;
let popLoading = null;
function loadPopSeries() {
  popLoading ??= Promise.all(ERAS.map((e) => getJson(e.id === 8 ? "data/demography_era8.geojson" : `data/demography_regional_era${e.id}.geojson`)
    .then((d) => ({ era: e.id, year: d._meta?.year, src: e.id === 8 ? "Gapminder" : "HYDE", n: d.features.reduce((s, f) => s + (Number(f.properties.population) || 0), 0) }))
    .catch(() => null)))
    .then((list) => { popSeries = list; });
  return popLoading;
}
function vitalsArgs() {
  const { names, labels, places, era } = nowParts;
  const all = labels?.labels ?? [];
  return { era, names, all, ar: all.filter((l) => l.ar).length, places, claims: claimsIndex?.find((c) => c.era === era.id)?.count };
}
// خط صغير عبر الحقب: الحقبة الأولى يميناً كشريط الزمن. log للسكان لأن الفرق بين أوله وآخره مئة ضعف
function sparkSvg(vals, cur, { log = false, bars = false } = {}) {
  const v = vals.map((x) => (x == null ? null : log ? Math.log10(Math.max(1, x)) : x));
  const ok = v.filter((x) => x != null);
  if (ok.length < 2) return "";
  const lo = bars ? 0 : Math.min(...ok), hi = Math.max(...ok), W = 120, H = 26, n = v.length;
  const X = (i) => W - 4 - (i * (W - 8)) / (n - 1);
  const Y = (x) => H - 3 - ((x - lo) / (hi - lo || 1)) * (H - 6);
  if (bars) {
    return `<svg class="vt-sp" viewBox="0 0 ${W} ${H}" aria-hidden="true">${v.map((x, i) => x == null ? "" :
      `<rect x="${(X(i) - 4).toFixed(1)}" y="${Y(x).toFixed(1)}" width="8" height="${(H - 3 - Y(x)).toFixed(1)}" rx="1.5" class="${i === cur ? "cur" : ""}"/>`).join("")}</svg>`;
  }
  const pts = v.map((x, i) => (x == null ? null : `${X(i).toFixed(1)},${Y(x).toFixed(1)}`)).filter(Boolean).join(" ");
  const c = v[cur] != null ? `<circle cx="${X(cur).toFixed(1)}" cy="${Y(v[cur]).toFixed(1)}" r="3.2" class="cur"/>` : "";
  return `<svg class="vt-sp" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline points="${pts}"/>${c}</svg>`;
}
function vitalsHtml({ era, names, all, ar, places, claims }) {
  const i = ERAS.findIndex((e) => e.id === era.id);
  const tile = (k, v, sub, extra = "", title = "") =>
    `<div class="vt"${title ? ` title="${escapeHtml(title)}"` : ""}><span class="vt-k">${escapeHtml(k)}</span><b class="vt-v">${escapeHtml(v)}</b>${sub ? `<span class="vt-s">${escapeHtml(sub)}</span>` : ""}${extra}</div>`;
  const pop = popSeries?.[i];
  const tiles = [
    pop ? tile("سكان العالم", fmtBig(pop.n), `تقدير ${yearText(pop.year)} · ${pop.src}`,
      sparkSvg(popSeries.map((p) => p?.n ?? null), i, { log: true }),
      "مجموع أرقام المصدر في سنة تمثيلية للحقبة، بالتقسيم الحديث للأقاليم لا بحدود الحقبة. الخط بمقياس لوغاريتمي عبر الحقب الثماني.") : "",
    claims != null ? tile("ادعاءات موثّقة", fmtInt(claims), "كل ادعاء باقتباسه",
      sparkSvg(ERAS.map((e) => claimsIndex?.find((c) => c.era === e.id)?.count ?? null), i, { bars: true }), "عدد الادعاءات المطابقة اقتباساتها في هذه الحقبة، والأعمدة لكل الحقب") : "",
    names != null ? tile("كيانات مسمّاة", fmtInt(names), places ? `ومواقع الحقبة: ${fmtInt(places.features.length)}` : "") : "",
    all.length ? tile("الأسماء بالعربية", `${Math.round((100 * ar) / all.length)}٪`, `${fmtInt(ar)} من ${fmtInt(all.length)}`,
      `<i class="vt-meter"><i style="width:${((100 * ar) / all.length).toFixed(1)}%"></i></i>`) : "",
  ].filter(Boolean);
  return tiles.length ? `<div class="vitals">${tiles.join("")}</div>` : "";
}
labelData("modern").then((d) => { if (d) modernAr = new Map(d.labels.filter((l) => l.ar).map((l) => [l.en, l.ar])); });

// ---------- شريط الزمن ----------
// لكل حقبة شريحة متساوية العرض، والسنة داخلها بنسبة موقعها من مدتها، فلا تبتلع الحقب الطويلة الشريط.
// الماضي على اليمين والحاضر على اليسار، كاتجاه الكتابة. المحطات سنوات الحدود المتاحة فقط.
const tbTrack = document.getElementById("tb-track");
const tbBands = document.getElementById("tb-bands");
const tbStops = document.getElementById("tb-stops");
const tbThumb = document.getElementById("tb-thumb");
const tbYear = document.getElementById("tb-year");
const tbEra = document.getElementById("tb-era");
const tbPlay = document.getElementById("tb-play");
function tbPos(k) {
  const y = yearOf(k);
  let i = ERAS.findIndex((e) => y >= e.from && y < e.to);
  if (i < 0) i = ERAS.length - 1;
  const e = ERAS[i];
  return (i + Math.min(1, Math.max(0, (y - e.from) / (e.to - e.from)))) / ERAS.length;
}
// ارتفاع عمود الكثافة في كل حقبة من عدد ادعاءاتها (claims_index.json)
function renderBands() {
  const max = Math.max(1, ...(claimsIndex ?? []).map((c) => c.count));
  tbBands.innerHTML = ERAS.map((e) => {
    const n = claimsIndex?.find((c) => c.era === e.id)?.count ?? 0;
    return `<div class="tb-band" data-era="${e.id}" title="الحقبة ${e.id}: ${escapeHtml(e.label)}${claimsIndex ? ` · ادعاءاتها: ${n}` : ""}"><span class="tb-band-label">${escapeHtml(e.label)}</span>` +
      (n ? `<i class="tb-density" style="height:${Math.round(3 + 14 * n / max)}px"></i>` : "") + `</div>`;
  }).join("");
  renderTime();
}
const stopLabel = (k) => (String(k) === "modern" ? "اليوم" : Number(k) < 0 ? `${-k} ق.م` : String(k));
tbStops.innerHTML = TIME_STOPS.map((k, i) => {
  const edge = i === 0 ? " first" : i === TIME_STOPS.length - 1 ? " last" : "";
  return `<div class="tb-stop${edge}" data-k="${k}" style="inset-inline-start:${(tbPos(k) * 100).toFixed(2)}%"><i></i><span>${escapeHtml(stopLabel(k))}</span></div>`;
}).join("");
let tbPreview = null; // المحطة أثناء السحب، قبل الإفلات
// فراغات مقصودة على الخريطة: لا تُسمّى أرضٌ لا نعرف كيانها، وسببها في scripts/config/historical_corrections.json
const GAP_NOTES = {
  "700": "أرض العراق وإيران بلا كيان مسمّى: الساسانيون زالوا سنة 651 ولا نعرض الدولة التي خلفتهم بلا مصدر.",
  "1200": "فراغات مقصودة: البويهيون والفاطميون زالوا قبل هذه السنة، والعباسيون والأيوبيون لا مضلعات لهم في المصدر بعد.",
  "1600": "الإمبراطورية الإنكاوية زالت سنة 1572، فلا تُرسم في 1600.",
};
function renderTime() {
  const k = tbPreview ?? time.key;
  if (k == null) return;
  const era = eraOf(k);
  const gap = document.getElementById("tb-gap");
  if (gap) { gap.textContent = GAP_NOTES[String(k)] ?? ""; gap.hidden = !GAP_NOTES[String(k)]; }
  tbEra.title = GAP_NOTES[String(k)] ?? "";
  tbThumb.style.insetInlineStart = `${(tbPos(k) * 100).toFixed(2)}%`;
  tbYear.textContent = yearText(k);
  tbEra.textContent = `الحقبة ${era.id}: ${era.label}`;
  for (const el of tbStops.children) el.classList.toggle("cur", el.dataset.k === String(k));
  for (const el of tbBands.children) el.classList.toggle("cur", Number(el.dataset.era) === era.id);
  declutterStops();
  const i = TIME_STOPS.findIndex((s) => String(s) === String(k));
  tbTrack.setAttribute("aria-valuenow", String(i));
  tbTrack.setAttribute("aria-valuemax", String(TIME_STOPS.length - 1));
  tbTrack.setAttribute("aria-valuetext", `${yearText(k)}، الحقبة ${era.id}: ${era.label}`);
}
// تسميات المحطات المتقاربة (1914 و1945 و2010 واليوم) قد تتراكب: تبقى تسمية المحطة الحالية، ثم كل تسمية لا تتراكب مع ما بقي
function declutterStops() {
  const els = [...tbStops.children].sort((a, b) => b.classList.contains("cur") - a.classList.contains("cur"));
  const kept = [];
  for (const el of els) {
    const span = el.querySelector("span");
    span.style.visibility = "";
    const r = span.getBoundingClientRect();
    if (!r.width) continue;
    if (kept.some((k) => r.left < k.right + 4 && r.right > k.left - 4)) span.style.visibility = "hidden";
    else kept.push(r);
  }
}
window.addEventListener("resize", declutterStops);
renderBands();
function stopAt(clientX) {
  const r = tbTrack.getBoundingClientRect();
  const frac = (r.right - clientX) / r.width;
  let best = TIME_STOPS[0];
  for (const k of TIME_STOPS) if (Math.abs(tbPos(k) - frac) < Math.abs(tbPos(best) - frac)) best = k;
  return best;
}
tbTrack.addEventListener("pointerdown", (e) => {
  stopPlay();
  tbTrack.setPointerCapture(e.pointerId);
  tbTrack.classList.add("dragging");
  tbPreview = stopAt(e.clientX);
  renderTime();
});
tbTrack.addEventListener("pointermove", (e) => {
  if (tbPreview == null) return;
  const k = stopAt(e.clientX);
  if (k !== tbPreview) { tbPreview = k; renderTime(); }
});
function endDrag() {
  if (tbPreview == null) return;
  const k = tbPreview;
  tbPreview = null;
  tbTrack.classList.remove("dragging");
  if (String(k) !== String(time.key)) loadBorders(k); else renderTime();
}
tbTrack.addEventListener("pointerup", endDrag);
tbTrack.addEventListener("pointercancel", endDrag);
function stepTime(d) {
  const i = TIME_STOPS.findIndex((s) => String(s) === String(time.key));
  const j = Math.max(0, Math.min(TIME_STOPS.length - 1, i + d));
  if (j !== i) loadBorders(TIME_STOPS[j]);
  return j !== i;
}
tbTrack.addEventListener("keydown", (e) => {
  // اتجاه الصفحة عربي: السهم الأيسر يتقدّم في الزمن
  const d = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: 1, ArrowDown: -1 }[e.key];
  if (d) { e.preventDefault(); stopPlay(); stepTime(d); }
  else if (e.key === "Home") { e.preventDefault(); stopPlay(); loadBorders(TIME_STOPS[0]); }
  else if (e.key === "End") { e.preventDefault(); stopPlay(); loadBorders(TIME_STOPS[TIME_STOPS.length - 1]); }
});
// التشغيل: يعبر المحطات واحدة واحدة حتى اليوم
let playTimer = null;
// سرعة التشغيل الزمني: نصف، وعادية، ومضاعفة. الفاصل بين المحطات 2800 م.ث عند السرعة العادية
const PLAY_SPEEDS = [0.5, 1, 2];
const PLAY_BASE_MS = 2800;
let playSpeed = 1;
const tbSpeed = document.getElementById("tb-speed");
function setPlaySpeed(x) {
  playSpeed = PLAY_SPEEDS.includes(x) ? x : 1;
  tbSpeed.textContent = `×${playSpeed}`;
  tbSpeed.setAttribute("aria-label", `سرعة التشغيل ×${playSpeed}`);
  if (playTimer) { clearInterval(playTimer); playTimer = setInterval(() => { if (!stepTime(1)) stopPlay(); }, PLAY_BASE_MS / playSpeed); }
}
tbSpeed.addEventListener("click", () => setPlaySpeed(PLAY_SPEEDS[(PLAY_SPEEDS.indexOf(playSpeed) + 1) % PLAY_SPEEDS.length]));
function stopPlay() {
  clearInterval(playTimer);
  playTimer = null;
  document.dispatchEvent(new CustomEvent("atlas:play", { detail: false }));
  tbPlay.setAttribute("aria-pressed", "false");
  tbPlay.textContent = "▶";
}
tbPlay.addEventListener("click", () => {
  if (playTimer) return stopPlay();
  if (String(time.key) === String(TIME_STOPS[TIME_STOPS.length - 1])) loadBorders(TIME_STOPS[0]);
  tbPlay.setAttribute("aria-pressed", "true");
  tbPlay.textContent = "❚❚";
  playTimer = setInterval(() => { if (!stepTime(1)) stopPlay(); }, PLAY_BASE_MS / playSpeed);
});

// البداية: سنة 1200م، حقبة التبادل العابر للقارات، فيرى الزائر الكيانات بألوانها والشواهد في مكانها
// منظر قابل للمشاركة في عنوان الصفحة: #t1200-rmena-strade = السنة، والمنطقة، والسُّنّة (بلا sn_ ولا شرطات سفلية).
// قبل الميلاد بحرف b (tb4000)، واليوم tnow. ولا يقبل العنوان إلا حروفاً لاتينية وأرقاماً وشرطات.
const sunnaSlug = (id) => id.replace(/^sn_/, "").replace(/_/g, "");
function viewFromHash() {
  const out = {};
  let raw = "";
  try { raw = decodeURIComponent(location.hash.slice(1)); } catch {}
  for (const part of raw.split("-")) {
    if (/^t(b\d+|\d+|now)$/.test(part)) {
      const k = part === "tnow" ? "modern" : part[1] === "b" ? -Number(part.slice(2)) : Number(part.slice(1));
      if (TIME_STOPS.some((x) => String(x) === String(k))) out.t = k;
    } else if (/^r[a-z]+$/.test(part)) out.r = part.slice(1);
    else if (/^s[a-z]+$/.test(part)) out.s = part.slice(1);
    else if (/^g[a-z]+$/.test(part)) out.g = part.slice(1);
    else if (/^c\d{1,9}$/.test(part)) out.c = `cl_${part.slice(1).padStart(9, "0")}`; // رابط شاهد ثابت
    else if (/^[hk][a-z]+$/.test(part)) (out.l ??= {})[part.slice(1)] = part[0] === "k"; // k: أُظهرت طبقة مطفأة افتراضياً، وh: أُخفيت طبقة ظاهرة
    else if (/^p\d{1,5}_\d{1,5}_\d{1,3}$/.test(part)) { const [a, b, c] = part.slice(1).split("_").map(Number); if (a <= 36000 && b <= 18000 && c <= 220) out.p = [a / 100 - 180, b / 100 - 90, c / 10]; }
  }
  return out;
}
// الأطلس يكتب منظره في الرابط مع كل حركة، فيبقى آخر منظر في رابط الصفحة. فإن عاد القارئ إلى رابط كتبه الأطلس نفسه
// في هذا المتصفح بعد غياب (إشارة مرجعية، أو تحديث بعد نصف ساعة) فهي زيارة جديدة تبدأ من المدخل الهادئ لا من آخر منظر.
// والتحديث خلال نصف ساعة يعيد المنظر كما كان، والرابط المشارَك من غيره (لا سجل له هنا) يفتح منظره.
const OWN_HASH_KEY = "atlas-own-hash";
const OWN_HASH_STALE_MS = 30 * 60 * 1000;
try {
  const own = JSON.parse(localStorage.getItem(OWN_HASH_KEY) || "null");
  if (own && own.h === location.hash && Date.now() - own.at > OWN_HASH_STALE_MS) history.replaceState(null, "", location.pathname + location.search);
} catch {}
const initialView = viewFromHash();
function writeHash() {
  if (time.key == null) return;
  const t = String(time.key) === "modern" ? "tnow" : Number(time.key) < 0 ? `tb${-Number(time.key)}` : `t${time.key}`;
  const parts = [t];
  if (typeof activeRegion !== "undefined" && activeRegion) parts.push(`r${activeRegion.id}`);
  if (activeSunna) parts.push(`s${sunnaSlug(activeSunna.id)}`);
  if (activeLens) parts.push(`g${activeLens}`);
  // الطبقات التي غيّرها القارئ عن افتراضها، ثم الكاميرا (خط الطول وخط العرض بمئات الدرجة، والتقريب بعشراتها)
  const defaultOff = new Set(["demography", "lights"]);
  for (const g of Object.keys(LAYER_GROUPS)) {
    if (userOff.has(g) && !defaultOff.has(g)) parts.push(`h${g}`);
    else if (!userOff.has(g) && defaultOff.has(g)) parts.push(`k${g}`);
  }
  const c = map.getCenter();
  parts.push(`p${Math.round((((c.lng + 180) % 360) + 360) % 360 * 100)}_${Math.round((c.lat + 90) * 100)}_${Math.round(map.getZoom() * 10)}`);
  try { history.replaceState(null, "", `#${parts.join("-")}`); } catch {}
  try { localStorage.setItem(OWN_HASH_KEY, JSON.stringify({ h: location.hash, at: Date.now() })); } catch {}
}
const START_TIME = initialView.t ?? 1200;
map.on("load", async () => {
  const lens = initialView.g ? await lensReady.then(() => lensById(initialView.g)) : null;
  // الزمن من الرابط أولاً، ثم زمن العدسة، ثم الافتراضي
  await loadBorders(initialView.t ?? lens?.time ?? START_TIME);
  if (lens) await applyLens(lens.id, { moveTime: initialView.t == null });
  // المنظر المشارَك بمنطقة أو كاميرا أو عدسة يضبط الكاميرا بنفسه، فلا افتتاحية
  if (!reduceMotion && !initialView.r && !initialView.p && !lens && !document.body.classList.contains("showcasing")) map.flyTo({ ...firstView(), duration: 5200, curve: 1.3, essential: false });
});

// ---------- الافتتاحية: العنوان وثلاثة أبواب، في الزيارة الأولى فقط ----------
const introEl = document.getElementById("intro");
let introSeen = false;
try { introSeen = localStorage.getItem("atlas-intro-seen") === "1"; } catch {}
document.getElementById("intro-span").textContent = `من ${yearText(TIME_STOPS[0])} إلى اليوم: الدول والشعوب ومواقع الحقب والسكان، والشواهد الموثّقة في أماكنها، على كرة واحدة. والسنن فرضيات تُختبر بها.`;
function dismissIntro() {
  if (introEl.hidden) return;
  introEl.classList.remove("on");
  setTimeout(() => (introEl.hidden = true), 600);
  try { localStorage.setItem("atlas-intro-seen", "1"); } catch {}
}
function hint(el) {
  el.classList.remove("hint");
  void el.offsetWidth;
  el.classList.add("hint");
}
// الدخول الهادئ (web/shell.js) صار المدخل الوحيد لكل زائر، أوله وعائده: سؤال واحد وبابان.
// والمقدمة بأبوابها الثلاثة لا تُعرض، فلا يمر الزائر بشاشتي دخول متتاليتين؛ وعلامة «رآها» تُكتب عند الخروج من المدخل.
introEl.addEventListener("click", (e) => {
  const door = e.target.closest("[data-door]")?.dataset.door;
  if (!door) return;
  dismissIntro();
  if (door === "show") scStart("story");
  else if (door === "time") { tbTrack.focus(); hint(document.getElementById("timebar")); }
  else if (door === "sunan") {
    if (typeof openDrawer === "function") openDrawer("sunan"); else setPanelCollapsed(false);
    const sec = sunanListEl.closest("details");
    sec.open = true;
    sec.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    hint(sec);
  }
});
