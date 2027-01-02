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
    const coll = cx.collapses ? `انهار ${cx.collapses} من الكيانات الكبرى التي حكمت أرضه، آخرها ${esc(lc.ar || lc.name)} (${esc(lc.from)}←${esc(lc.to)})${lc.refill ? "" : "، ولم يجمع كيانٌ واحد نصف أرضه في خريطة لاحقة"}.` : "";
    // ما يُراقَب: إشارات الطريق إلى القطب المقابل على كل محور، أي ما ينقل البلد إلى سيناريو آخر (من ورشة السيناريوهات)
    const sc = F._meta.scenarios.find((x) => x.id === c.scenario);
    const watch = sc ? F._meta.signposts.filter((sg) => sg.pole !== sc.poles[sg.uncertainty]).map((sg) => `<li>${esc(sg.observable)}${c.edge.includes(sg.uncertainty) ? " <small>(البلد قريب من الحد على هذا المحور)</small>" : ""}</li>`).join("") : "";
    const exp = F._meta.experimental?.on ? `<p class="fs-exp"><span class="chip fs-tag weak">تجريبية</span> ${esc(F._meta.experimental.why)}</p>${F._meta.experimental.backtest ? `<p class="fs-exp"><b>اختبارها على الماضي:</b> ${esc(F._meta.experimental.backtest)} <a href="index.html#/method">صفحة المنهج</a></p>` : ""}` : "";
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

  // الشريط الاستخباري أعلى بطاقة دولة اليوم: خلاصة الطبقات في سطر واحد، وكل خلية تفتح تبويبها
  const AXS = { u_state: "محور الدولة", u_exchange: "محور التبادل" };
  function strip(name) {
    const c = F.countries[name];
    if (!c) return "";
    const sc = F._meta.scenarios.find((x) => x.id === c.scenario);
    const cell = (k, v, sub, attrs) => `<button type="button" class="in-cell" ${attrs}><span class="in-k">${k}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ""}</button>`;
    const cx = c.context, out = [];
    out.push(cell("السيناريو الأقرب", sc ? esc(sc.name) : "غير محدد", sc ? (c.edge.length ? `قريب من الحد على ${c.edge.map((a) => AXS[a]).join(" و")}` : "رتبة بين دول اليوم") : "أحد المحورين بلا قياس", `data-ctab="foresight"`));
    if (c.move) out.push(cell("أقرب ما يغيّر موقعه", esc(AXS[c.move.axis]), `${esc(c.move.part_ar)} ${c.move.part_score.toFixed(2)} · الحد على بعد ${c.move.dist.toFixed(2)}`, `data-ctab="foresight"`));
    const ht = cx.heritage_top ?? [];
    if (ht.length) out.push(cell("أعمق طبقات الإرث", esc(ht[0].ar), ht[1] ? `ثم ${esc(ht[1].ar)}` : `${ht[0].maps} من خرائط الأطلس`, `data-ctab="depth"`));
    const lc = cx.last_collapse;
    if (lc) out.push(cell("آخر انهيار على أرضه", esc(lc.ar || lc.name), `${esc(lc.from)}←${esc(lc.to)}${lc.refill ? "" : " · لم يجمع أحد نصف أرضه"}`, `data-ctab="depth"`));
    if (cx.knots.length) out.push(cell("العُقد التي يحوزها", esc(cx.knots[0][1]), cx.knots.length > 1 ? `و${cx.knots.length - 1} غيرها` : "", `data-knot="${esc(cx.knots[0][0])}"`));
    const w = c.warnings.find((x) => x.distinct) ?? c.warnings[0];
    if (w) out.push(cell("إشارة إنذار", `${DIRN[w.dir]} ${esc(nodeAr(w.node))}`, w.distinct ? "مميّزة إحصائياً" : "عينة لا تكفي", `data-ctab="foresight"`));
    return `<div class="in-grid">${out.join("")}</div>`;
  }

  function fill() {
    if (!F) return;
    for (const el of document.querySelectorAll("[data-intel]")) { el.innerHTML = strip(el.dataset.intel); el.removeAttribute("data-intel"); }
    for (const el of document.querySelectorAll("[data-foresight]")) { el.querySelector(".dp-body").innerHTML = html(el.dataset.foresight); el.removeAttribute("data-foresight"); }
  }
  // بطاقة سيناريو (من البحث): وصفه، ودول اليوم الأقرب إليه مرتّبة ببعدها عن الحد، وكل دولة تفتح بطاقتها؛ و"all" للمصفوفة كلها
  window.openScenarioCard = async (id) => {
    await load();
    if (!F || typeof openCard !== "function") return;
    const S = F._meta.scenarios;
    const list = (sid) => Object.entries(F.countries).filter(([, c]) => c.scenario === sid)
      .sort((a, b) => Math.min(Math.abs(b[1].axes.u_state - F._meta.split), Math.abs(b[1].axes.u_exchange - F._meta.split)) - Math.min(Math.abs(a[1].axes.u_state - F._meta.split), Math.abs(a[1].axes.u_exchange - F._meta.split)));
    const chips = (sid) => list(sid).map(([n, c]) => `<button type="button" class="chip dp-partner" data-country="${esc(n)}"${c.edge.length ? ` title="قريب من الحد"` : ""}>${esc(c.ar)}${c.edge.length ? " ·" : ""}</button>`).join(" ");
    const exp = F._meta.experimental?.on ? `<p class="fs-exp"><span class="chip fs-tag weak">تجريبية</span> ${esc(F._meta.experimental.why)}</p>${F._meta.experimental.backtest ? `<p class="fs-exp"><b>اختبارها على الماضي:</b> ${esc(F._meta.experimental.backtest)} <a href="index.html#/method">صفحة المنهج</a></p>` : ""}` : "";
    const secs = (id === "all" ? S : S.filter((s) => s.id === id)).map((s) => `<section class="card-sec"><h3>${esc(s.name)} <small>(${list(s.id).length} دولة)</small></h3><p class="sub">${esc(s.narrative)}</p><div class="chips">${chips(s.id)}</div></section>`).join("");
    const one = S.find((s) => s.id === id);
    openCard(`<header class="card-head"><h2>${one ? `سيناريو «${esc(one.name)}»` : "مصفوفة السيناريوهات الأربعة"}</h2><div class="chips"><span class="chip">عدسة الاستشراف</span><span class="chip">${F._meta.counts.placed} دولة على المصفوفة</span></div></header>${exp}${secs}
      <section class="card-sec"><p class="sub">الدول مرتّبة من الأبعد عن الحد إلى الأقرب منه، والنقطة بعد الاسم تعني أنها قريبة من الحد على محور. الموقع رتبة بين دول اليوم لا مستوى مطلق. اضغط دولة لتفتح بطاقتها وعدستها.</p>
      <details class="dp-about"><summary>المنهج والافتراضات</summary><ul>${F._meta.assumptions.map((a) => `<li>${esc(a)}</li>`).join("")}</ul></details></section>`);
  };
  window.foresightIndex = async () => { await load(); return F ? { scenarios: F._meta.scenarios, counts: F._meta.counts } : null; };

  window.intelStripHtml = (name) => { setTimeout(() => (F ? fill() : load()), 0); return `<section class="card-sec in-sec" aria-label="الشريط الاستخباري"><div data-intel="${esc(name)}"><p class="sub">جارٍ التحميل…</p></div></section>`; };
  window.foresightHtml = (name) => { setTimeout(() => (F ? fill() : load()), 0); return `<section class="card-sec dp-sec fs-sec" data-foresight="${esc(name)}"><h3>عدسة الاستشراف</h3><div class="dp-body"><p class="sub">جارٍ التحميل…</p></div></section>`; };
})();
