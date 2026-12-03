// الهيكل الثالث: شريط المحطات يفتح درجاً بقسم واحد من اللوحة، والمسبار يكشف ما تحت المؤشر قبل النقر.
// اللوحة نفسها باقية بأقسامها وأحداثها؛ الدرج يُظهر منها ما وسمه data-drawer للمحطة المختارة ويُخفي ما سواه.
// يستعمل ما في app.js: setPanelCollapsed وpanelEl وcardEl وcloseCard وeasePadding وtime وlabelData وyearText وisNarrow.
const dockEl = document.getElementById("dock");
const drawerTitleEl = document.getElementById("drawer-title");
const DRAWERS = {
  now: "الحقبة المعروضة",
  tours: "الجولات",
  sunan: "السنن",
  layers: "الطبقات",
  research: "أدوات الباحث",
  sources: "المصادر والتراخيص",
  all: "كل الأقسام",
};
function openDrawer(id) {
  if (!DRAWERS[id]) return;
  document.body.dataset.drawer = id;
  document.body.classList.add("drawer-open");
  // أدوات الباحث في وضع الباحث وحده
  if (id === "research" && document.body.dataset.mode !== "research") document.querySelector('.mode button[data-mode="research"]')?.click();
  for (const s of panelEl.querySelectorAll("[data-drawer]")) {
    const on = id === "all" || s.dataset.drawer === id;
    s.hidden = !on;
    if (on && s.tagName === "DETAILS" && id !== "all") s.open = true;
  }
  drawerTitleEl.textContent = DRAWERS[id];
  for (const b of dockEl.querySelectorAll("[data-drawer]")) b.setAttribute("aria-pressed", String(b.dataset.drawer === id && !b.classList.contains("dock-brand")));
  if (!cardEl.hidden) closeCard();
  setPanelCollapsed(false);
  panelEl.scrollTop = 0;
  easePadding();
}
function closeDrawer() {
  delete document.body.dataset.drawer;
  document.body.classList.remove("drawer-open");
  for (const b of dockEl.querySelectorAll("[data-drawer]")) b.setAttribute("aria-pressed", "false");
  setPanelCollapsed(true);
  easePadding();
}
dockEl.addEventListener("click", (e) => {
  const b = e.target.closest("[data-drawer]");
  if (!b) return;
  if (document.body.dataset.drawer === b.dataset.drawer && !panelEl.classList.contains("collapsed")) closeDrawer();
  else openDrawer(b.dataset.drawer);
});
// زر «إغلاق» في رأس الدرج يطويه. وما يفتح اللوحة من غير الشريط يفتح درج «الآن»
new MutationObserver(() => {
  const collapsed = panelEl.classList.contains("collapsed");
  if (collapsed && document.body.dataset.drawer) {
    delete document.body.dataset.drawer;
    document.body.classList.remove("drawer-open");
    for (const b of dockEl.querySelectorAll("[data-drawer]")) b.setAttribute("aria-pressed", "false");
  } else if (!collapsed && !document.body.dataset.drawer) openDrawer("now");
}).observe(panelEl, { attributes: true, attributeFilter: ["class"] });
// اللوحة تبدأ مطوية: الخريطة أولاً
setPanelCollapsed(true);

// ---------- المسبار ----------
// الوقوف بالمؤشر على الخريطة ربع ثانية يُظهر اسم الكيان أو الشعب تحته وسنة الخريطة، فيعرف القارئ ما سيفتحه قبل النقر
const probeEl = document.createElement("div");
probeEl.id = "probe";
probeEl.setAttribute("role", "status");
probeEl.setAttribute("aria-live", "off");
document.body.append(probeEl);
let probeTimer = 0;
const probeAr = new Map();
async function probeName(props) {
  if (props.NAME_AR) return props.NAME_AR;
  const key = String(time.key);
  if (!probeAr.has(key)) probeAr.set(key, labelData(key).then((d) => new Map((d?.labels ?? []).map((l) => [l.en, l.ar]))).catch(() => new Map()));
  return (await probeAr.get(key)).get(props.NAME) ?? props.NAME;
}
function probeHide() { clearTimeout(probeTimer); probeEl.classList.remove("on"); }
async function probeShow(pt, cx, cy) {
  const layers = ["peoples-fill", "borders-fill"].filter((id) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none");
  if (!layers.length) return;
  const fs = map.queryRenderedFeatures(pt, { layers });
  const f = fs.find((x) => x.layer.id === "borders-fill" && x.properties.NAME) ?? fs.find((x) => x.properties.NAME);
  if (!f) return probeHide();
  // الوقوف على الكيان يجلب جزء تعريفه مسبقاً، فتفتح بطاقته والتعريف حاضر
  loadDefs(f.properties.NAME);
  const name = await probeName(f.properties);
  const kind = f.layer.id === "peoples-fill" ? "شعب أو قبيلة: انتماء لا سيادة" : "كيان على خريطة هذه السنة";
  probeEl.innerHTML = `<b>${escapeHtml(name)}</b>${escapeHtml(yearText(time.key))} · ${escapeHtml(kind)}<small>انقر لبطاقته وتعريفه</small>`;
  const w = probeEl.offsetWidth, h = probeEl.offsetHeight;
  probeEl.style.left = `${Math.min(window.innerWidth - w - 8, cx + 16)}px`;
  probeEl.style.top = `${Math.max(8, cy - h - 14)}px`;
  probeEl.classList.add("on");
}
const canvas = map.getCanvas();
canvas.addEventListener("mousemove", (e) => {
  probeHide();
  if (isNarrow() || e.buttons || document.body.classList.contains("showcasing") || map.isMoving()) return;
  const r = canvas.getBoundingClientRect();
  const pt = [e.clientX - r.left, e.clientY - r.top];
  probeTimer = setTimeout(() => probeShow(pt, e.clientX, e.clientY), 260);
});
canvas.addEventListener("mouseleave", probeHide);
map.on("movestart", probeHide);
map.on("click", probeHide);

// ---------- الدخول الهادئ (الكشف التدريجي) ----------
// العائد إلى الأطلس يرى سؤالاً واحداً («اسأل التاريخ») وبابين، والكرة تحتهما. والمناطق والمفتاح وأزرار التقريب
// والأسماء الصغرى وأيقونات الشريط الثانوية تُخفى حتى أول تفاعل: سحب الخريطة أو النقر عليها، أو شريط الزمن،
// أو المحطات، أو اختيار نتيجة بحث، أو أحد البابين. الزائر الأول يرى المقدمة بأبوابها الثلاثة بدل هذا.
// ولا يظهر إن فُتح الأطلس برابط منظر مشارَك (#...)، فصاحب الرابط يريد منظره لا المدخل. ورابط كتبه الأطلس نفسه
// في هذا المتصفح قبل أكثر من نصف ساعة يُمحى قبل قراءته (OWN_HASH_KEY في app.js)، فتبدأ الزيارة الجديدة من هنا.
const calmEl = document.getElementById("calm");
const calmSlot = document.getElementById("calm-slot");
const searchBoxEl = document.getElementById("search-box");
const searchHome = { parent: searchBoxEl.parentNode, next: searchBoxEl.nextSibling };
document.getElementById("calm-sub").textContent = `من ${yearText(TIME_STOPS[0])} إلى اليوم: الدول والشعوب على كرة واحدة، وكل جواب شاهد موثّق باقتباسه.`;
const isCalm = () => document.body.classList.contains("calm");
function enterCalm() {
  if (isCalm()) return;
  document.body.classList.add("calm");
  calmEl.hidden = false;
  calmSlot.append(searchBoxEl);
  map.jumpTo({ padding: viewPadding(), zoom: globeFitZoom() });
}
function exitCalm({ keepCamera = false } = {}) {
  if (!isCalm()) return;
  document.body.classList.remove("calm");
  calmEl.hidden = true;
  searchHome.parent.insertBefore(searchBoxEl, searchHome.next);
  // الخروج بالباب «استكشف» يكبّر الكرة إلى مساحتها كلها. وما حرّك الكاميرا بنفسه (سحب، بطاقة، عرض) لا تُغيَّر كاميرته
  if (keepCamera) easePadding();
  else map.easeTo({ padding: viewPadding(), zoom: globeFitZoom(), duration: reduceMotion ? 0 : 900 });
}
calmEl.addEventListener("click", (e) => {
  const ask = e.target.closest("[data-ask]")?.dataset.ask;
  if (ask) {
    qEl.value = ask;
    qEl.focus();
    qEl.dispatchEvent(new Event("input"));
    return;
  }
  const door = e.target.closest("[data-calm]")?.dataset.calm;
  if (door === "explore") exitCalm();
  else if (door === "story") { exitCalm({ keepCamera: true }); scStart("story"); }
});
// أول تفاعل يكشف الأدوات
map.on("dragstart", () => exitCalm({ keepCamera: true }));
map.on("zoomstart", (e) => { if (e.originalEvent) exitCalm({ keepCamera: true }); });
map.on("click", () => exitCalm({ keepCamera: true }));
dockEl.addEventListener("click", () => exitCalm({ keepCamera: true }), true);
for (const ev of ["pointerdown", "keydown"]) document.getElementById("timebar").addEventListener(ev, () => exitCalm({ keepCamera: true }), true);
// اختيار نتيجة بحث ينقل الكاميرا إليها
document.getElementById("q-results").addEventListener("click", (e) => { if (e.target.closest(".qr")) exitCalm({ keepCamera: true }); }, true);
qEl.addEventListener("keydown", (e) => { if (e.key === "Enter" && !document.getElementById("q-results").hidden) exitCalm({ keepCamera: true }); });
// بطاقة تُفتح أو عرض يبدأ من أي طريق آخر (رابط، اختصار)
new MutationObserver(() => { if (!cardEl.hidden || document.body.classList.contains("showcasing") || document.body.classList.contains("cinema")) exitCalm({ keepCamera: true }); })
  .observe(document.body, { attributes: true, attributeFilter: ["class"] });
new MutationObserver(() => { if (!cardEl.hidden) exitCalm({ keepCamera: true }); }).observe(cardEl, { attributes: true, attributeFilter: ["hidden"] });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && isCalm() && !qEl.value) exitCalm(); });
// المقدمة للزائر الأول؛ و«ادخل مباشرة» منها يفتح المدخل الهادئ
document.getElementById("intro")?.addEventListener("click", (e) => { if (e.target.closest('[data-door="skip"]')) setTimeout(enterCalm, 650); });
if (document.getElementById("intro").hidden && location.hash.length < 3) enterCalm();
