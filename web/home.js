// روابط غرفة القراءة إلى الخريطة: #c-EGY يفتح بطاقة الدولة على خريطة اليوم بعدستها، وزر «علاقات» في الشريط يفتح المختبر.
// (قراءة الدولة والعلاقة صارت في غرفة القراءة index.html؛ ومدخل الخريطة «الخريطة والزمن» لا يكرر نموذجها.
//  وإن وُجد نموذج «أريد أن أفهم» [#ask-line] عمل كما كان.)
// يعتمد على ما في app.js وshell.js وrelations.js: loadBorders، وbordersShown، وopenEntityCard، وshowCardTab، وexitCalm، وmap، وopenRelations، وrelationsIndex.
(function () {
  const A = document.getElementById("al-a"), B = document.getElementById("al-b");
  let names = null;
  if (A && B) relationsIndex().then((I) => {
    names = Object.entries(I.countries).sort((x, y) => x[1].ar.localeCompare(y[1].ar, "ar"));
    const opts = names.map(([n, c]) => `<option value="${escapeHtml(n)}">${escapeHtml(c.ar)}</option>`).join("");
    A.insertAdjacentHTML("beforeend", opts);
    B.insertAdjacentHTML("beforeend", opts.replace(/<option value="/g, '<option value="'));
    // خيارات «في علاقتها بـ» تُقرأ جملةً واحدة
    for (const o of B.options) if (o.value) o.textContent = `وعلاقتها بـ${o.textContent}`;
  }).catch(() => {});

  // دولة: خريطة اليوم، ثم بطاقتها مفتوحة على عدسة الاستشراف، والكاميرا على حدودها
  async function openCountry(name) {
    exitCalm({ keepCamera: true });
    if (String(time.key) !== "modern") await loadBorders("modern");
    const f = bordersShown?.features?.find((x) => x.properties.NAME === name);
    if (!f) return;
    const pts = f.geometry.type === "Polygon" ? f.geometry.coordinates.flat() : f.geometry.coordinates.flat(2);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    if (!camLock?.on && xs.length) map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: typeof fitPadding === "function" ? fitPadding() : 60, maxZoom: 5, duration: reduceMotion ? 0 : 900 });
    if (typeof showCardTab === "function") cardTabSel = "foresight";
    openEntityCard(f, "state");
  }

  document.getElementById("ask-line")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const a = A.value, b = B.value;
    if (!a) { A.focus(); return; }
    if (b && b !== a) openRelations(a, b);
    else openCountry(a);
  });
  document.getElementById("calm").addEventListener("click", (e) => {
    const d = e.target.closest("[data-door]")?.dataset.door;
    if (!d) return;
    if (d === "time") exitCalm();
    else if (d === "country") { if (A?.value) openCountry(A.value); else location.href = "./#/countries"; }
    else if (d === "relation") openRelations(A?.value || "Egypt", B?.value && B.value !== (A?.value || "Egypt") ? B.value : (A?.value === "Turkey" ? "Indonesia" : "Turkey"));
  });
  // رابط من غرفة القراءة (index.html): #c-EGY يفتح بطاقة الدولة على خريطة اليوم
  const cm = location.hash.match(/^#c-([A-Z0-9]{3})$/);
  if (cm) relationsIndex().then((I) => { const n = Object.entries(I.countries).find(([, c]) => c.id === cm[1])?.[0]; if (n) openCountry(n); });
  document.getElementById("dock").addEventListener("click", (e) => {
    if (e.target.closest("[data-rel-open]")) openRelations(A?.value || "Egypt", B?.value || "Turkey");
  });
})();
