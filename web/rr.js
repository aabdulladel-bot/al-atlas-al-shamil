// غرفة القراءة: واجهة الأطلس الجديدة. خمسة أبواب على بيانات web/data/rr/ (scripts/build_reading_room.py) وما حولها:
// الموجز (مصفوفة العالم وبطاقات الموجز)، والدول، وملف الدولة، ومدار العلاقات، وجدار الذاكرة؛ ومختبر العلاقات (relations.js) فوقها.
// العرض هنا رسم وترتيب لما في الملفات، والنصوص قوالب ثابتة. تحليل لا نبوءة.
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (t) => escapeHtml(String(t ?? ""));
  let D = null, SH = null, FOR = null;
  const ready = Promise.all([getJson("data/rr/countries.json"), getJson("data/rr/shapes.json")]).then(([d, s]) => { D = d; SH = s; });
  const forReady = () => getJson("data/foresight.json").then((f) => (FOR = f));

  // ---------- أدوات ----------
  const hue = (k) => { let h = 0; for (const ch of String(k)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
  const SC_COLOR = { sc_center_holds: "var(--accent)", sc_fortress: "var(--sky)", sc_market_without_state: "var(--warm)", sc_dispersal: "var(--rose)" };
  const rc = (r) => `var(--r-${r || "mena"})`;
  const byId = () => (byId.m ??= Object.fromEntries(Object.entries(D.countries).map(([n, c]) => [c.id, [n, c]])));
  const arOf = (id) => byId()[id]?.[1].ar ?? id;
  const scOf = (id) => D._meta.scenarios.find((s) => s.id === id);
  const ent = (k) => D._meta.entities[k];
  const big = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} مليار` : n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)} مليون` : n >= 1e3 ? `${Math.round(n / 1e3)} ألف` : String(Math.round(n)));
  const money = (k) => `${big(k * 1000)} دولار`;
  const sgn = (v, d = 2) => `${v > 0 ? "+" : ""}${v.toFixed(d)}`;
  const shapeSvg = (id, r) => SH[id] ? `<svg class="shape" viewBox="0 0 100 100" style="--rc:${rc(r)}" aria-hidden="true"><path d="${SH[id]}"/></svg>` : "";
  const dnaCells = (arr, tagName = "i", link) => D._meta.years.map((y, i) => {
    const k = arr?.[i], e = k && ent(k), cls = !k ? "none" : e?.pol ? "" : "ppl";
    const tip = `${yearText(y)}: ${k ? (e?.ar ?? k) : "لا كيان يبلغ الربع"}`;
    return `<${tagName} class="${cls}" style="--h:${k ? hue(k) : 0}" title="${esc(tip)}"${link ? ` href="map.html#t${y}"` : ""}></${tagName}>`;
  }).join("");
  const scChip = (c) => { const s = scOf(c.sc); return s ? `<span class="sc-chip"><i style="background:${SC_COLOR[s.id]}"></i>${esc(s.name)}${c.edge?.length ? " · على الحد" : ""}</span>` : `<span class="sc-chip">بلا موقع على المصفوفة</span>`; };
  const shared = (a, b) => a.dna.reduce((n, k, i) => n + (k && k === b.dna[i] && ent(k)?.pol ? 1 : 0), 0);
  const tip = $("#tip");
  const showTip = (e, html) => { tip.innerHTML = html; tip.hidden = false; const x = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8); tip.style.left = `${x}px`; tip.style.top = `${e.clientY + 14}px`; };
  const hideTip = () => { tip.hidden = true; };
  const sortedNames = () => Object.entries(D.countries).sort((a, b) => a[1].ar.localeCompare(b[1].ar, "ar"));

  // ---------- الموجز ----------
  function brief() {
    const opts = sortedNames().map(([n, c]) => `<option value="${esc(n)}">${esc(c.ar)}</option>`).join("");
    const M = D._meta, cnt = M.scenario_counts;
    const regions = Object.entries(M.regions);
    $("#v-brief").innerHTML = `
      <div class="hero">
        <div class="kick">الأطلس الشامل</div>
        <h1>اقرأ العالم</h1>
        <p>ذاكرة الدول ومصالحها ومآلاتها: ستة آلاف سنة من الخرائط، والتجارة والتصويت والمواثيق اليوم، وكل رقم بمصدره.</p>
        <form class="ask" id="ask"><b>أريد أن أفهم</b>
          <label><span class="sr">الدولة</span><select id="ask-a"><option value="">دولةً…</option>${opts}</select></label>
          <label><span class="sr">في علاقتها بدولة أخرى</span><select id="ask-b"><option value="">وحدها</option>${sortedNames().map(([n, c]) => `<option value="${esc(n)}">وعلاقتها بـ${esc(c.ar)}</option>`).join("")}</select></label>
          <button type="submit">اقرأ</button></form>
        <div class="doors">
          <a href="#/countries"><b><i style="background:var(--accent)"></i>الدول</b><span>ملف لكل دولة: موقعها وإرثها وما يُراقَب</span></a>
          <a href="#/rel"><b><i style="background:var(--warm)"></i>العلاقات</b><span>دولتان: التجارة والتصويت والمواثيق والذاكرة</span></a>
          <a href="#/orbit"><b><i style="background:var(--violet)"></i>المدار</b><span>عالم دولة واحدة: من يقترب منها ومن يتاجر معها</span></a>
          <a href="#/wall"><b><i style="background:var(--sky)"></i>جدار الذاكرة</b><span>بصمة كل دولة عبر ستة آلاف سنة</span></a>
        </div>
      </div>
      <h2 class="sec">مصفوفة العالم</h2>
      <p class="lead"><span class="tag-exp">تجريبية</span>كل نقطة دولة من دول اليوم، موضوعة على محوري ورشة السيناريوهات: هل تحفظ الدولة الأمن، وهل التبادل متصل. الحجم بالسكان، واللون بالإقليم. الموقع رتبة بين الدول لا مستوى مطلق. اضغط دولة لتفتح ملفها.</p>
      <div class="mx-wrap"><div class="mx" id="mx"></div>
        <div><div class="legend" id="mx-legend">${regions.map(([id, ar]) => `<button type="button" data-r="${id}" aria-pressed="true"><i style="background:${rc(id)}"></i>${esc(ar)}</button>`).join("")}</div>
        <p class="note">${M.scenarios.map((s) => `${esc(s.name)}: ${cnt[s.id] ?? 0}`).join(" · ")}</p></div></div>
      <h2 class="sec">الموجز</h2>
      <p class="lead">قوائم مرتّبة من بيانات الأطلس نفسها، بين الدول التي يبلغ سكانها مليوناً فأكثر. كل اسم يفتح ملفه.</p>
      <div class="cards">${M.insights.map(card).join("")}</div>
      <h2 class="sec">جدار الذاكرة</h2>
      <p class="lead">من حكم أرض كل دولة في كل خريطة من خرائط الأطلس، من 4000 ق.م إلى اليوم: كل لون كيان، والمخطط شعب أو ثقافة لا دولة. <a href="#/wall">الجدار كاملاً</a></p>
      <div class="wall">${wallHead()}${["Egypt", "Turkey", "Iran", "Iraq", "Saudi Arabia", "Indonesia", "China", "India", "Russia", "Spain", "Greece", "Algeria"].filter((n) => D.countries[n]).map((n) => wallRow(n, D.countries[n], false)).join("")}</div>`;
    matrix();
    $("#ask").addEventListener("submit", (e) => {
      e.preventDefault();
      const a = $("#ask-a").value, b = $("#ask-b").value;
      if (!a) return $("#ask-a").focus();
      if (b && b !== a) openRelations(a, b); else location.hash = `#/c/${D.countries[a].id}`;
    });
    $("#mx-legend").addEventListener("click", (e) => {
      const b = e.target.closest("[data-r]");
      if (!b) return;
      b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") === "true" ? "false" : "true");
      matrix();
    });
  }
  function card(ins) {
    const val = (v) => (v == null ? "" : ins.unit === "kusd" ? money(v) : `${typeof v === "number" ? (Number.isInteger(v) ? v : v.toFixed(v < 10 ? 2 : 1)) : v} ${ins.unit}`);
    const li = ins.items.map((it) => {
      if (ins.id === "trade") { const [a, b] = it[0].split("|"); return `<li><a href="#/rel/${a}-${b}">${esc(arOf(a))} و${esc(arOf(b))}<b>${val(it[1])}</b></a></li>`; }
      if (ins.id === "knots") return `<li><a href="map.html">${esc(it[2])}<b>${val(it[1])}</b></a></li>`;
      return `<li><a href="#/c/${it[0]}">${esc(arOf(it[0]))}${it[1] != null ? `<b>${val(it[1])}</b>` : ""}</a></li>`;
    }).join("");
    return `<article class="card"><h3>${esc(ins.title)}</h3><p>${esc(ins.sub)}</p><ol>${li}</ol></article>`;
  }
  function matrix() {
    const W = 1000, H = 645, on = new Set([...document.querySelectorAll("#mx-legend [aria-pressed=true]")].map((b) => b.dataset.r));
    const S = D._meta.scenarios, q = (ps, pe) => S.find((s) => s.poles.u_state === ps && s.poles.u_exchange === pe);
    const cnt = D._meta.scenario_counts;
    // البداية (اليمين) تبادل متفكك، والنهاية (اليسار) متصل؛ والأعلى دولة تحفظ الأمن
    const X = (ex) => W - ex * W, Y = (st) => (1 - st) * H;
    const quad = (x, y, s, ax, ay) => `<rect class="q" x="${x}" y="${y}" width="${W / 2 - 3}" height="${H / 2 - 3}" rx="14"/><text class="qn" x="${ax}" y="${ay}" text-anchor="middle">${esc(s.name)}</text><text class="qc" x="${ax}" y="${ay + 18}" text-anchor="middle">${cnt[s.id] ?? 0} دولة</text>`;
    const pts = Object.entries(D.countries).filter(([, c]) => c.ax[0] != null && c.ax[1] != null && on.has(c.region)).sort((a, b) => (b[1].pop?.[0] ?? 0) - (a[1].pop?.[0] ?? 0));
    const dots = pts.map(([n, c]) => { const r = Math.min(24, 3 + Math.sqrt((c.pop?.[0] ?? 1e5) / 1e6) * 0.75); return `<circle class="d" data-id="${c.id}" cx="${X(c.ax[1]).toFixed(1)}" cy="${Y(c.ax[0]).toFixed(1)}" r="${r.toFixed(1)}" fill="${rc(c.region)}"/>`; }).join("");
    const labels = pts.filter(([, c]) => (c.pop?.[0] ?? 0) >= 6e7).map(([, c]) => `<text class="lb" x="${X(c.ax[1]).toFixed(1)}" y="${(Y(c.ax[0]) - Math.min(24, 3 + Math.sqrt(c.pop[0] / 1e6) * 0.75) - 3).toFixed(1)}" text-anchor="middle">${esc(c.ar)}</text>`).join("");
    $("#mx").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="مصفوفة السيناريوهات الأربعة ودول اليوم عليها">
      ${quad(W / 2 + 3, 0, q("held", "fragmented"), W * 0.75, 30)}${quad(0, 0, q("held", "connected"), W * 0.25, 30)}
      ${quad(W / 2 + 3, H / 2 + 3, q("eroded", "fragmented"), W * 0.75, H - 34)}${quad(0, H / 2 + 3, q("eroded", "connected"), W * 0.25, H - 34)}
      <line class="ax" x1="${W / 2}" x2="${W / 2}" y1="0" y2="${H}"/><line class="ax" x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}"/>
      <text class="axl" x="${W - 8}" y="${H / 2 - 8}" text-anchor="start" direction="rtl">تبادل متفكك</text><text class="axl" x="8" y="${H / 2 - 8}" text-anchor="end" direction="rtl">تبادل متصل</text>
      ${dots}${labels}</svg>`;
    const svg = $("#mx svg");
    svg.addEventListener("mousemove", (e) => { const t = e.target.closest("circle.d"); if (!t) return hideTip(); const [n, c] = byId()[t.dataset.id]; showTip(e, `<b>${esc(c.ar)}</b><small>${esc(scOf(c.sc)?.name ?? "")} · الأمن ${c.ax[0].toFixed(2)} · التبادل ${c.ax[1].toFixed(2)}</small>`); });
    svg.addEventListener("mouseleave", hideTip);
    svg.addEventListener("click", (e) => { const t = e.target.closest("circle.d"); if (t) { hideTip(); location.hash = `#/c/${t.dataset.id}`; } });
  }

  // ---------- الدول ----------
  let regionFilter = "all", textFilter = "";
  function countries() {
    const M = D._meta;
    $("#v-countries").innerHTML = `<h2 class="sec">الدول</h2><p class="lead">ملف لكل دولة من دول اليوم: شكلها، وبصمة إرثها عبر خرائط الأطلس (من اليمين: 4000 ق.م ← اليوم)، وموقعها على مصفوفة السيناريوهات.</p>
      <div class="filters" id="cf"><button type="button" data-r="all" aria-pressed="${regionFilter === "all"}">الكل</button>${Object.entries(M.regions).map(([id, ar]) => `<button type="button" data-r="${id}" aria-pressed="${regionFilter === id}">${esc(ar)}</button>`).join("")}
      <input id="cf-q" type="search" placeholder="اسم الدولة" aria-label="صفِّ الدول بالاسم" value="${esc(textFilter)}"></div><div class="grid" id="cg"></div>`;
    const draw = () => {
      const t = textFilter.trim();
      const list = sortedNames().filter(([n, c]) => (regionFilter === "all" || c.region === regionFilter) && (!t || c.ar.includes(t) || n.toLowerCase().includes(t.toLowerCase())));
      $("#cg").innerHTML = list.map(([n, c]) => `<a class="tile" href="#/c/${c.id}">${shapeSvg(c.id, c.region)}<b>${esc(c.ar)}</b>${scChip(c)}<div class="dna">${dnaCells(c.dna)}</div><small>${c.pop ? `${big(c.pop[0])} نسمة` : ""}${c.layers ? ` · ${c.layers} طبقات` : ""}</small></a>`).join("") || `<p class="lead">لا دولة بهذا الاسم.</p>`;
    };
    draw();
    $("#cf").addEventListener("click", (e) => { const b = e.target.closest("[data-r]"); if (!b) return; regionFilter = b.dataset.r; for (const x of $("#cf").querySelectorAll("[data-r]")) x.setAttribute("aria-pressed", String(x === b)); draw(); });
    $("#cf-q").addEventListener("input", (e) => { textFilter = e.target.value; draw(); });
  }

  // ---------- ملف الدولة ----------
  async function dossier(id) {
    const hit = byId()[id];
    if (!hit) { $("#v-dossier").innerHTML = `<p class="lead">لا ملف لهذه الدولة.</p>`; return; }
    const [name, c] = hit;
    $("#v-dossier").innerHTML = `<p class="lead" style="margin-top:30px">جارٍ فتح الملف…</p>`;
    await forReady().catch(() => null);
    const f = FOR?.countries?.[name] ?? {};
    const M = D._meta, sc = scOf(c.sc), p = c.pop, g = c.gdppc;
    const opts = sortedNames().filter(([n]) => n !== name).map(([n, x]) => `<option value="${esc(n)}">${esc(x.ar)}</option>`).join("");
    const nums = [
      p && [`السكان`, big(p[0]), `${big(p[5])} في 2050 (الأمم المتحدة)`],
      p && [`نمو السكان`, `${sgn(p[1])}٪`, `سنوياً في العقدين الماضيين، و${sgn(p[2])}٪ إلى 2050`],
      p && [`العمر الوسيط`, `<bdi dir="rtl">${Math.round(p[3])} ← ${Math.round(p[4])}</bdi>`, `2024 ← 2050`],
      g && [`دخل الفرد`, `${sgn(g[1])}٪`, `سنوياً ${g[2]}–${g[3]} (Maddison)`],
      [`التجارة السلعية ${M.trade_year}`, money(c.trade), `صادرات وواردات (BACI)`],
      c.unga != null && [`موقعه في الجمعية العامة`, `<bdi dir="ltr">${c.unga.toFixed(2)}</bdi>`, `الأعلى أقرب إلى مواقف الغرب`],
    ].filter(Boolean).map(([k, v, s]) => `<div class="num"><span>${k}</span><b>${v}</b><small>${s}</small></div>`).join("");
    const entsUsed = [...new Set([...(c.dna || []), ...(c.dna_pop || [])].filter(Boolean))];
    const why = f.why ? `<div class="why">${["u_state", "u_exchange"].map((a) => `<div><b>${a === "u_state" ? "الدولة تحفظ الأمن" : "التبادل متصل"}: ${f.axes?.[a] == null ? "—" : f.axes[a].toFixed(2)}</b>${f.why[a].map((part) => `<small>${esc(part.ar)} ${part.score == null ? "—" : part.score.toFixed(2)}: ${part.facts.map(([k, v]) => `${esc(k)} ${v == null ? "غير منشور" : Number(v).toLocaleString("en-US", { maximumFractionDigits: 1 })}`).join(" · ")}</small>`).join("")}</div>`).join("")}</div>` : "";
    const quadCls = (ps, pe) => (sc && sc.poles.u_state === ps && sc.poles.u_exchange === pe ? "cur" : "");
    const S = M.scenarios, qn = (ps, pe) => esc(S.find((s) => s.poles.u_state === ps && s.poles.u_exchange === pe)?.name ?? "");
    const mini = c.ax[0] != null ? `<div class="mini-mx"><div class="${quadCls("held", "fragmented")}">${qn("held", "fragmented")}</div><div class="${quadCls("held", "connected")}">${qn("held", "connected")}</div><div class="${quadCls("eroded", "fragmented")}">${qn("eroded", "fragmented")}</div><div class="${quadCls("eroded", "connected")}">${qn("eroded", "connected")}</div><i style="inset-inline-start:${(c.ax[1] * 100).toFixed(1)}%;bottom:${(c.ax[0] * 100).toFixed(1)}%"></i></div>` : `<p class="note">أحد المحورين بلا قياس لهذه الدولة.</p>`;
    const flags = [
      c.move && `<div class="flag t">أقرب ما يغيّر موقعه: ${c.move.axis === "u_state" ? "محور الدولة" : "محور التبادل"}، على بعد ${c.move.dist.toFixed(2)} من الحد، وأضعف مكوّناته ${esc(c.move.part_ar)} (${c.move.part_score.toFixed(2)}).</div>`,
      ...(c.warn || []).map((w) => `<div class="flag r">إشارة إنذار مميّزة إحصائياً: ${w.dir > 0 ? "ارتفاع" : "تراجع"} ${esc(w.node)} سبق ${Math.round(w.rate * 100)}٪ من الانهيارات الكبرى، مقابل ${Math.round(w.base * 100)}٪ من كل النوافذ.</div>`),
      c.knots.length && `<div class="flag">يحوز اليوم من العُقد: ${c.knots.map(([, ar]) => esc(ar)).join("، ")}.</div>`,
      c.last_collapse && `<div class="flag">آخر انهيار على أرضه: ${esc(c.last_collapse.ar || c.last_collapse.name)} (${esc(yearText(c.last_collapse.from))} ← ${esc(yearText(c.last_collapse.to))})${c.last_collapse.refill ? "" : "، ولم يمتلئ فراغه حتى 2010"}.</div>`,
    ].filter(Boolean).join("");
    const maxShare = Math.max(...c.partners.map((x) => x[1]), 0.01);
    const partners = c.partners.map(([pid, sh]) => `<div class="bar"><a href="#/rel/${c.id}-${pid}">${esc(arOf(pid))}</a><div><i style="width:${((sh / maxShare) * 100).toFixed(0)}%"></i></div><b>${(sh * 100).toFixed(1)}٪</b></div>`).join("");
    const near = c.near.map(([pid, d]) => `<a class="chip" href="#/rel/${c.id}-${pid}">${esc(arOf(pid))} <small>${d.toFixed(2)}</small></a>`).join("");
    const circles = c.circles.map((n) => D.countries[n] ? `<a class="chip" href="#/c/${D.countries[n].id}">${esc(D.countries[n].ar)}</a>` : "").join("");
    $("#v-dossier").innerHTML = `
      <div class="dz-hero">${shapeSvg(c.id, c.region)}<div>
        <h1>${esc(c.ar)}</h1>
        <div class="dz-meta"><span class="sc-chip"><i style="background:${rc(c.region)}"></i>${esc(M.regions[c.region] ?? "")}</span>${scChip(c)}<span class="sc-chip">${c.layers} طبقات حكم عبر الخرائط</span></div>
        <div class="dz-acts"><label><span class="sr">اقرأها مع دولة أخرى</span><select id="dz-with"><option value="">اقرأها مع دولة…</option>${opts}</select></label>
          <a class="btn ghost" href="#/orbit/${c.id}">مدار علاقاتها</a><a class="btn ghost" href="map.html#c-${c.id}">على الخريطة</a></div></div></div>
      ${f.bluf ? `<div class="bluf"><span class="k">الخلاصة أولاً</span>${f.bluf.map((l) => `<p>${esc(l)}</p>`).join("")}</div>` : ""}
      <div class="nums">${nums}</div>
      <div class="panel"><h3>بصمة الإرث: من حكم أرضها عبر ستة آلاف سنة</h3>
        <div class="dna-lab">بالمساحة (من اليمين: 4000 ق.م ← اليوم)</div><div class="dna-big">${dnaCells(c.dna, "a", true)}</div>
        ${c.dna_pop ? `<div class="dna-lab">بثقل العمران (سكان مدنها اليوم)</div><div class="dna-big">${dnaCells(c.dna_pop, "a", true)}</div>` : ""}
        <div class="dna-yrs">${M.years.map((y) => `<span>${y === "modern" ? "اليوم" : String(y).startsWith("-") ? `${-y}ق` : y}</span>`).join("")}</div>
        <div class="ent-list">${entsUsed.map((k) => `<span><i style="--h:${hue(k)}"></i>${esc(ent(k)?.ar ?? k)}</span>`).join("")}</div>
        ${circles ? `<div class="dna-lab">دوائر إرثها المشترك: دول حكم أرضها الكيان نفسه</div><div class="chips">${circles}</div>` : ""}</div>
      <div class="two">
        <div class="panel"><h3>الموقع: مصفوفة السيناريوهات <span class="tag-exp">تجريبية</span></h3>${mini}${why}</div>
        <div class="panel"><h3>ما يُراقَب</h3><div class="flags">${flags || `<p class="note">لا إشارة لافتة في بيانات الأطلس.</p>`}</div></div>
        <div class="panel"><h3>أكبر شركائها تجارةً (${M.trade_year})</h3><div class="bars">${partners || `<p class="note">لا تجارة مسجّلة.</p>`}</div><p class="note">النسبة من مجموع تجارتها السلعية. اضغط شريكاً لتفتح العلاقة.</p></div>
        <div class="panel"><h3>أقرب الدول إليها في تصويت الجمعية العامة</h3><div class="chips">${near || `<span class="note">لا تقديرات تصويت.</span>`}</div>
          <p class="note">قراراتُ مجلس الأمن التي تخصها: ${c.unsc} · معاهداتها في سجل ويكي بيانات (جزئي): ${c.treaties}</p></div>
      </div>`;
    $("#dz-with").addEventListener("change", (e) => { if (e.target.value) openRelations(name, e.target.value); });
    window.scrollTo({ top: 0 });
  }

  // ---------- المدار ----------
  const ORDER = ["mena", "europe", "africa", "asia", "oceania", "samerica", "namerica"];
  async function orbit(id) {
    id = byId()[id] ? id : "EGY";
    const [name, c] = byId()[id];
    const opts = sortedNames().map(([n, x]) => `<option value="${x.id}"${x.id === id ? " selected" : ""}>${esc(x.ar)}</option>`).join("");
    $("#v-orbit").innerHTML = `<h2 class="sec">مدار العلاقات</h2><p class="lead">عالم دولة واحدة: الدولة في المركز، وكل دولة أخرى في مدار بُعدُه عنها بُعدُ تصويتها في الجمعية العامة (الأقرب أشبه بها تصويتاً)، وحجمها بتجارتها معها، ولونها بالإرث المشترك. الاتجاه بالإقليم.</p>
      <div class="orb-wrap"><div class="orb" id="orb"></div><aside class="side">
        <label><span class="note">الدولة في المركز</span><select id="orb-c">${opts}</select></label>
        <div class="panel"><h3>كيف يُقرأ</h3><p class="note">البعد عن المركز: فرق النقطتين المثاليتين في آخر دورة للجمعية العامة. الحجم: التجارة السلعية بين الدولتين ${D._meta.trade_year}. اللون: عدد خرائط الأطلس التي حكم فيها الكيان نفسه أرضَيهما.</p>
          <div class="scale"><span>لا إرث مشترك</span><i></i><span>إرث عميق</span></div></div>
        <div class="panel" id="orb-top"></div></aside></div>`;
    $("#orb-c").addEventListener("change", (e) => { location.hash = `#/orbit/${e.target.value}`; });
    if (c.unga == null) { $("#orb").innerHTML = `<p class="lead" style="padding:20px">لا تقديرات تصويت لهذه الدولة في الجمعية العامة.</p>`; return; }
    const C = await getJson(`data/relations/c/${id}.json`);
    const S = 1000, cx = S / 2, R0 = 70, R = S / 2 - 40;
    const others = Object.entries(D.countries).filter(([n, o]) => n !== name && o.unga != null).map(([n, o]) => {
      const t = C.trade.partners[o.id]; return { n, o, d: Math.abs(o.unga - c.unga), t: t ? t[1] + t[3] : 0, sh: shared(c, o) };
    });
    const dmax = [...others.map((x) => x.d)].sort((a, b) => a - b)[Math.floor(others.length * 0.98)] || 1;
    const tmax = Math.max(...others.map((x) => x.t), 1), shmax = Math.max(...others.map((x) => x.sh), 1);
    // قطاعات الأقاليم بعدد دولها، ودول كل قطاع موزعة بزوايا متساوية مرتبة بالتجارة (الكبار في الوسط)
    const groups = ORDER.map((r) => others.filter((x) => x.o.region === r));
    const total = others.length;
    let a0 = -Math.PI / 2;
    const sectors = [];
    for (const [gi, g] of groups.entries()) {
      const span = (g.length / total) * Math.PI * 2;
      const ord = [...g].sort((x, y) => y.t - x.t), arr = new Array(g.length);
      ord.forEach((x, i) => { const mid = Math.floor(g.length / 2), k = i % 2 ? mid + Math.ceil(i / 2) : mid - i / 2; arr[Math.max(0, Math.min(g.length - 1, k))] ??= x; });
      const placed = arr.filter(Boolean).concat(ord.filter((x) => !arr.includes(x)));
      placed.forEach((x, i) => { x.ang = a0 + ((i + 0.5) / placed.length) * span; });
      sectors.push([ORDER[gi], a0 + span / 2, g.length]);
      a0 += span;
    }
    const pos = (x) => { const r = R0 + Math.min(1, x.d / dmax) * (R - R0); return [cx + r * Math.cos(x.ang), cx + r * Math.sin(x.ang)]; };
    const col = (sh) => (sh ? `color-mix(in srgb, var(--warm) ${Math.round(35 + (sh / shmax) * 65)}%, #2a3446)` : "rgba(243,238,228,0.28)");
    const rings = [0.25, 0.5, 0.75, 1].map((k) => `<circle class="ring" cx="${cx}" cy="${cx}" r="${R0 + k * (R - R0)}"/><text class="ringl" x="${cx}" y="${cx - (R0 + k * (R - R0)) - 4}" text-anchor="middle">${(k * dmax).toFixed(1)}</text>`).join("");
    const sect = sectors.filter(([, , n]) => n).map(([r, ang]) => `<text class="sector" x="${cx + (R + 22) * Math.cos(ang)}" y="${cx + (R + 22) * Math.sin(ang)}" text-anchor="middle" dominant-baseline="middle">${esc(D._meta.regions[r])}</text>`).join("");
    const dots = others.sort((a, b) => a.t - b.t).map((x) => { const [px, py] = pos(x); const r = 3 + 17 * Math.sqrt(x.t / tmax); return `<circle class="o" data-n="${esc(x.n)}" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${r.toFixed(1)}" fill="${col(x.sh)}"/>`; }).join("");
    const lab = [...others].sort((a, b) => b.t - a.t).slice(0, 14).concat([...others].sort((a, b) => a.d - b.d).slice(0, 4)).map((x) => { const [px, py] = pos(x); return `<text class="ol" x="${px.toFixed(1)}" y="${(py - 6 - 17 * Math.sqrt(x.t / tmax)).toFixed(1)}" text-anchor="middle">${esc(x.o.ar)}</text>`; }).join("");
    $("#orb").innerHTML = `<svg viewBox="0 0 ${S} ${S}" role="img" aria-label="مدار علاقات ${esc(c.ar)}">${rings}${sect}${dots}${lab}<circle class="core" cx="${cx}" cy="${cx}" r="${R0 - 16}"/><text class="corel" x="${cx}" y="${cx + 5}" text-anchor="middle">${esc(c.ar)}</text></svg>`;
    const svg = $("#orb svg");
    const find = (n) => others.find((x) => x.n === n);
    svg.addEventListener("mousemove", (e) => { const t = e.target.closest("circle.o"); if (!t) return hideTip(); const x = find(t.dataset.n); showTip(e, `<b>${esc(x.o.ar)}</b><small>فرق التصويت ${x.d.toFixed(2)} · التجارة ${money(x.t)} · إرث مشترك في ${x.sh} خرائط</small>`); });
    svg.addEventListener("mouseleave", hideTip);
    svg.addEventListener("click", (e) => { const t = e.target.closest("circle.o"); if (t) { hideTip(); openRelations(name, t.dataset.n); } });
    const li = (arr, f) => arr.map((x) => `<li><a href="#/rel/${id}-${x.o.id}">${esc(x.o.ar)}<b>${f(x)}</b></a></li>`).join("");
    $("#orb-top").innerHTML = `<div class="card" style="padding:0;border:0;background:none"><h3>الأقرب تصويتاً</h3><ol>${li([...others].sort((a, b) => a.d - b.d).slice(0, 5), (x) => x.d.toFixed(2))}</ol>
      <h3 style="margin-top:12px">الأكبر تجارةً</h3><ol>${li([...others].sort((a, b) => b.t - a.t).slice(0, 5), (x) => money(x.t))}</ol>
      <h3 style="margin-top:12px">الأعمق إرثاً مشتركاً</h3><ol>${li([...others].filter((x) => x.sh).sort((a, b) => b.sh - a.sh).slice(0, 5), (x) => `${x.sh} خرائط`)}</ol></div>`;
  }

  // ---------- جدار الذاكرة ----------
  let wallMode = "area";
  const wallHead = () => `<div class="wy"><span></span><div>${D._meta.years.map((y) => `<span>${y === "modern" ? "اليوم" : String(y).startsWith("-") ? `${-y}ق` : y}</span>`).join("")}</div></div>`;
  const wallRow = (n, c, usePop) => `<a class="wr" href="#/c/${c.id}"><span>${esc(c.ar)}</span><div class="dna">${dnaCells(usePop && c.dna_pop ? c.dna_pop : c.dna)}</div></a>`;
  function wall() {
    const M = D._meta;
    const body = Object.entries(M.regions).map(([r, ar]) => {
      const rows = Object.entries(D.countries).filter(([, c]) => c.region === r && (c.pop?.[0] ?? 0) >= 5e5).sort((a, b) => b[1].layers - a[1].layers || a[1].ar.localeCompare(b[1].ar, "ar"));
      return rows.length ? `<h4><i style="background:${rc(r)}"></i>${esc(ar)} <span class="note">(${rows.length})</span></h4>${rows.map(([n, c]) => wallRow(n, c, wallMode === "pop")).join("")}` : "";
    }).join("");
    $("#v-wall").innerHTML = `<h2 class="sec">جدار الذاكرة</h2><p class="lead">من حكم أرض كل دولة في كل خريطة من خرائط الأطلس الأربع عشرة، من 4000 ق.م (يميناً) إلى اليوم. كل لون كيان ثابت في كل الدول، فيرى القارئ امتداد الإمبراطوريات عبر الحدود الحديثة؛ والمخطط شعب أو ثقافة لا دولة، والفارغ لا كيان يبلغ ربع الأرض. الدول التي يبلغ سكانها نصف مليون فأكثر، مرتبة بعدد طبقاتها.</p>
      <div class="filters" id="wm"><button type="button" data-m="area" aria-pressed="${wallMode === "area"}">بالمساحة</button><button type="button" data-m="pop" aria-pressed="${wallMode === "pop"}">بثقل العمران</button></div>
      <div class="wall">${wallHead()}${body}</div>`;
    $("#wm").addEventListener("click", (e) => { const b = e.target.closest("[data-m]"); if (b) { wallMode = b.dataset.m; wall(); } });
  }

  // ---------- البحث ----------
  function search() {
    const q = $("#q"), res = $("#qres");
    const norm = (s) => s.replace(/[إأآا]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").toLowerCase().trim();
    let items = [], idx = -1;
    const draw = () => { res.innerHTML = items.map((it, i) => `<button type="button" role="option" data-i="${i}" class="${i === idx ? "on" : ""}">${esc(it.t)}<small>${esc(it.s)}</small></button>`).join(""); res.hidden = !items.length; q.setAttribute("aria-expanded", String(!res.hidden)); };
    const go = (it) => { res.hidden = true; q.value = ""; q.blur(); if (it.rel) openRelations(it.rel[0], it.rel[1]); else location.hash = it.h; };
    q.addEventListener("input", () => {
      const v = norm(q.value);
      if (v.length < 2) { items = []; return draw(); }
      const all = Object.entries(D.countries);
      const hits = all.filter(([n, c]) => norm(c.ar).includes(v) || n.toLowerCase().includes(v)).slice(0, 8);
      const twin = all.map(([n, c]) => [n, c, ` ${v} `.indexOf(` ${norm(c.ar)} `)]).filter((x) => x[2] >= 0).sort((a, b) => a[2] - b[2]);
      items = [];
      if (twin.length >= 2) items.push({ t: `${twin[0][1].ar} و${twin[1][1].ar}`, s: "مختبر العلاقات", rel: [twin[0][0], twin[1][0]] });
      for (const [, c] of hits) items.push({ t: c.ar, s: "ملف الدولة", h: `#/c/${c.id}` }, { t: `مدار ${c.ar}`, s: "مدار العلاقات", h: `#/orbit/${c.id}` });
      items = items.slice(0, 9); idx = items.length ? 0 : -1; draw();
    });
    q.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { idx = Math.min(items.length - 1, idx + 1); draw(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { idx = Math.max(0, idx - 1); draw(); e.preventDefault(); }
      else if (e.key === "Enter" && items[idx]) { go(items[idx]); e.preventDefault(); }
      else if (e.key === "Escape") { res.hidden = true; }
    });
    res.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) go(items[Number(b.dataset.i)]); });
    document.addEventListener("click", (e) => { if (!e.target.closest(".qbox")) res.hidden = true; });
    document.addEventListener("keydown", (e) => { if (e.key === "/" && document.activeElement !== q && !e.target.closest("input,select,textarea")) { e.preventDefault(); q.focus(); } });
  }

  // ---------- التنقل ----------
  const rendered = new Set();
  async function route() {
    await ready;
    const h = location.hash;
    let m;
    // رابط العلاقة (#/rel/EGY-TUR أو #rel-EGY-TUR من المختبر نفسه): المختبر فوق الموجز
    if ((m = h.match(/^#\/?rel[-/]([A-Z0-9]{3})-([A-Z0-9]{3})$/))) {
      const a = byId()[m[1]]?.[0], b = byId()[m[2]]?.[0];
      if (!document.querySelector("#rel:not([hidden])") || document.querySelector("#rel-a")?.value !== a || document.querySelector("#rel-b")?.value !== b) { if (a && b) openRelations(a, b); }
      if (!rendered.size) show("brief");
      return;
    }
    if (h === "#/rel") { openRelations("Egypt", "Turkey"); if (!rendered.size) show("brief"); return; }
    if ((m = h.match(/^#\/c\/([A-Z0-9]{3})$/))) { show("dossier"); return dossier(m[1]); }
    if ((m = h.match(/^#\/orbit(?:\/([A-Z0-9]{3}))?$/))) { show("orbit"); return orbit(m[1] || "EGY"); }
    if (h === "#/countries") { show("countries"); if (!rendered.has("countries")) { countries(); rendered.add("countries"); } return; }
    if (h === "#/wall") { show("wall"); if (!rendered.has("wall")) { wall(); rendered.add("wall"); } return; }
    show("brief");
  }
  function show(v) {
    if (v === "brief" && !rendered.has("brief")) { brief(); rendered.add("brief"); }
    for (const s of document.querySelectorAll(".view")) s.hidden = s.id !== `v-${v}`;
    const navKey = v === "dossier" ? "countries" : v;
    for (const a of document.querySelectorAll(".nav [data-v]")) a.toggleAttribute("aria-current", a.dataset.v === navKey) || a.removeAttribute("aria-current");
    for (const a of document.querySelectorAll(".nav [data-v]")) if (a.dataset.v === navKey) a.setAttribute("aria-current", "page");
    const rel = document.getElementById("rel");
    if (rel && !rel.hidden && !location.hash.match(/rel/)) rel.hidden = true, document.body.classList.remove("rel-open");
    hideTip();
  }
  window.addEventListener("hashchange", route);
  ready.then(() => { search(); route(); });
})();
