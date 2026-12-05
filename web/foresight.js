// عدسة الاستشراف في بطاقة دولة اليوم: موقعها على مصفوفة السيناريوهات الأربعة، واتجاهاتها، وإشارات الإنذار من تاريخ الأطلس،
// والمسارات المشروطة في عقله، والسياق من العمق والعُقد، وما يُراقَب. يعرض ما بناه scripts/build_foresight.py (web/data/foresight.json)
// ولا يحسب شيئاً ولا يكتب نصاً من عنده. يُحمَّل الملف عند أول بطاقة تحتاجه. تحليل لا نبوءة.
// يعتمد على ما في app.js: getJson، وescapeHtml.
(function () {
  let F = null, loading = null;
  const esc = (t) => escapeHtml(String(t ?? ""));
  const load = () => (loading ??= getJson("data/foresight.json").then((d) => { F = d; fill(); return d; }).catch(() => null));
  const NODE_AR = { umran: "العمران", state: "قوة الدولة", markets: "الأسواق والكسب", crafts: "الصنائع والمعرفة", epidemic: "الوباء", revenue: "جملة الجباية", culture: "تقليد الغالب", language: "لغة الأمصار" };
  const nodeAr = (id) => NODE_AR[id] ?? id;
  const DIRN = { 1: "ارتفاع", "-1": "تراجع" };

  function matrix(c) {
    const sc = F._meta.scenarios, q = (ps, pe) => sc.find((s) => s.poles.u_state === ps && s.poles.u_exchange === pe);
    const cell = (s, cls) => `<div class="fs-q ${cls}${c.scenario === s.id ? " cur" : ""}" title="${esc(s.narrative)}"><b>${esc(s.name)}</b></div>`;
    const dot = c.axes.u_state != null && c.axes.u_exchange != null
      ? `<i class="fs-dot" style="inset-inline-start:${(c.axes.u_exchange * 100).toFixed(1)}%;bottom:${(c.axes.u_state * 100).toFixed(1)}%" title="${esc(c.ar)}"></i>` : "";
    // الأعلى: الدولة تحفظ الأمن؛ والبداية (اليمين): التبادل متفكك، والنهاية (اليسار): متصل، فيقرأ القارئ العربي من اليمين
    return `<div class="fs-mx" role="img" aria-label="موقع ${esc(c.ar)} على مصفوفة السيناريوهات">
      <span class="fs-ax fs-ax-y">الدولة تحفظ الأمن ↑</span><span class="fs-ax fs-ax-x">التبادل متصل ←</span>
      <div class="fs-grid">${cell(q("held", "fragmented"), "q1")}${cell(q("held", "connected"), "q2")}${cell(q("eroded", "fragmented"), "q3")}${cell(q("eroded", "connected"), "q4")}${dot}</div></div>`;
  }

  function html(name) {
    const c = F.countries[name];
    if (!c) return `<p class="sub">لا قراءة استشرافية لهذه الدولة.</p>`;
    const s = c.signals, p = s.pop, g = s.gdppc;
    const cells = [];
    if (p) {
      cells.push(`<div class="rs-cell"><b>السكان</b><span class="rs-v">${p.annual_recent > 0 ? "+" : ""}${p.annual_recent.toFixed(2)}٪</span><small>سنوياً في العقدين الماضيين</small></div>`);
      cells.push(`<div class="rs-cell"><b>إسقاط 2050</b><span class="rs-v">${p.annual_projected > 0 ? "+" : ""}${p.annual_projected.toFixed(2)}٪</span><small>الأمم المتحدة، لا الأطلس</small></div>`);
      cells.push(`<div class="rs-cell"><b>العمر الوسيط</b><span class="rs-v" style="direction:rtl">${Math.round(p.median_age)} ← ${Math.round(p.median_age_2050)}</span><small>2024 ← 2050</small></div>`);
    }
    if (g) cells.push(`<div class="rs-cell"><b>دخل الفرد</b><span class="rs-v">${g.annual > 0 ? "+" : ""}${g.annual.toFixed(2)}٪</span><small>سنوياً ${g.from}–${g.to}</small></div>`);
    const pc = (v) => `${Math.round(v * 100)}٪`;
    const warn = c.warnings.length ? `<ul class="fs-list">${c.warnings.map((w) => `<li><b>${DIRN[w.dir]} ${esc(nodeAr(w.node))}</b> سبق ${pc(w.rate)} من الانهيارات الكبرى في تاريخ الأطلس <small>(${w.events} من ${w.of}، وفاصل الثقة ${pc(w.ci[0])}–${pc(w.ci[1])})، مقابل ${pc(w.base)} من كل النوافذ${w.base_of ? ` (${w.base_of} نافذة)` : ""}</small> ${w.distinct ? `<span class="chip fs-tag">مميّزة إحصائياً</span>` : `<span class="chip fs-tag weak" title="${esc(F._meta.warn.why)}">عينة لا تكفي: الفرق قد يكون صدفة</span>`}</li>`).join("")}</ul>` : `<p class="sub">لا إشارة حاضرة تزيد نسبتها قبل الانهيارات التاريخية على نسبتها في كل النوافذ.</p>`;
    // لماذا هذا الموقع: مكوّنات المحورين بدرجاتها وقيمها الخام، فيرى القارئ ما بُني منه الموقع ويحكم عليه
    const fmt = (v) => (v == null ? "غير منشور" : Number.isInteger(v) ? v.toLocaleString("en-US") : v.toLocaleString("en-US", { maximumFractionDigits: 1 }));
    const AXN = { u_state: "الدولة تحفظ الأمن", u_exchange: "التبادل متصل" };
    const why = c.why ? `<div class="fs-why">${["u_state", "u_exchange"].map((a) => `<div class="fs-ax-why"><b>${AXN[a]}: ${c.axes[a] == null ? "—" : c.axes[a].toFixed(2)}</b>${c.why[a].map((p) => `<div class="fs-part"><span>${esc(p.ar)} <i>${p.score == null ? "—" : p.score.toFixed(2)}</i></span><small>${p.facts.map(([k, v]) => `${esc(k)}: ${fmt(v)}`).join(" · ")}</small></div>`).join("")}</div>`).join("")}</div><p class="sub">الدرجة رتبة مئينية بين دول اليوم (0 الأسوأ، 1 الأفضل). الحد بين القطبين ${F._meta.split}. ${esc(F._meta.axes.u_state.why)} ${esc(F._meta.axes.u_exchange.why)}</p>` : "";
    const paths = c.paths.length ? `<ol class="fs-list">${c.paths.map((x) => `<li>إن استمر ${DIRN[x.start_dir]} ${esc(nodeAr(x.nodes[0]))}: ${x.nodes.length > 2 ? `${esc(x.nodes.map(nodeAr).join(" ← "))}، وينتهي إلى ` : ""}<b>${DIRN[x.end_dir]} ${esc(nodeAr(x.nodes[x.nodes.length - 1]))}</b> <small>· ${x.nodes.length > 2 ? "بأضعف حلقاته" : "تقدير السُّنّة"}: ${esc(x.strength)}</small></li>`).join("")}</ol>` : "";
    const cx = c.context;
    const circles = cx.circles.length ? `دوائر إرثه المشترك: ${cx.circles.map((o) => `<button type="button" class="chip dp-partner" data-country="${esc(o)}">${esc(F.countries[o]?.ar ?? o)}</button>`).join(" ")}` : "";
    const knots = cx.knots.length ? `يحوز اليوم من العُقد: ${cx.knots.map(([id, ar]) => `<button type="button" class="chip" data-knot="${esc(id)}">${esc(ar)}</button>`).join(" ")}` : "";
    const lc = cx.last_collapse;
    const coll = cx.collapses ? `انهار ${cx.collapses} من الكيانات الكبرى التي حكمت أرضه، آخرها ${esc(lc.ar || lc.name)} (${esc(lc.from)}←${esc(lc.to)})${lc.refill ? "" : "، ولم يمتلئ فراغه حتى 2010"}.` : "";
    // ما يُراقَب: إشارات الطريق إلى القطب المقابل على كل محور، أي ما ينقل البلد إلى سيناريو آخر (من ورشة السيناريوهات)
    const sc = F._meta.scenarios.find((x) => x.id === c.scenario);
    const watch = sc ? F._meta.signposts.filter((sg) => sg.pole !== sc.poles[sg.uncertainty]).map((sg) => `<li>${esc(sg.observable)}${c.edge.includes(sg.uncertainty) ? " <small>(البلد قريب من الحد على هذا المحور)</small>" : ""}</li>`).join("") : "";
    const exp = F._meta.experimental?.on ? `<p class="fs-exp"><span class="chip fs-tag weak">تجريبية</span> ${esc(F._meta.experimental.why)}</p>` : "";
    return `${exp}<div class="rd-bluf" role="note"><span class="rd-k">الخلاصة أولاً</span>${c.bluf.map((l) => `<p>${esc(l)}</p>`).join("")}</div>
      ${matrix(c)}
      ${why ? `<h4 class="dp-h">لماذا هذا الموقع</h4>${why}` : ""}
      ${cells.length ? `<div class="rs-grid">${cells.join("")}</div>` : ""}
      <h4 class="dp-h">إشارات الإنذار من تاريخ الأطلس</h4>${warn}
      ${paths ? `<h4 class="dp-h">مسارات مشروطة في عقل الأطلس</h4>${paths}` : ""}
      ${circles || knots || coll ? `<h4 class="dp-h">السياق الاستراتيجي</h4><p class="sub fs-cx">${[coll, circles, knots].filter(Boolean).join("<br>")}</p>` : ""}
      ${watch ? `<h4 class="dp-h">ما يُراقَب: إشارات الانتقال إلى سيناريو آخر</h4><ul class="fs-list">${watch}</ul>` : ""}
      <details class="dp-about"><summary>المنهج والافتراضات</summary><ul>${F._meta.assumptions.map((a) => `<li>${esc(a)}</li>`).join("")}</ul><p class="sub">${esc(F._meta.plausibility.why)} اجتاز البناء ${F._meta.plausibility.passed} حاجزاً.</p></details>
      <p class="rd-note">تحليل لا نبوءة: العدسة تعرض أين يقف البلد بين دول اليوم وما يستحق المراقبة، ولا تقول ما سيحدث.</p>`;
  }

  function fill() {
    if (!F) return;
    for (const el of document.querySelectorAll("[data-foresight]")) { el.querySelector(".dp-body").innerHTML = html(el.dataset.foresight); el.removeAttribute("data-foresight"); }
  }
  window.foresightHtml = (name) => { setTimeout(() => (F ? fill() : load()), 0); return `<section class="card-sec dp-sec fs-sec" data-foresight="${esc(name)}"><h3>عدسة الاستشراف</h3><div class="dp-body"><p class="sub">جارٍ التحميل…</p></div></section>`; };
})();
