// القراءة التكاملية وعقل الأطلس: تبويب «قراءة» في لوحة «الآن».
// يعرض للإقليم المختار (أو العالم) والمحطة الزمنية الحالية ما بناه scripts/build_readings.py: الخلاصة أولاً، والإشارات بمصادرها،
// واختبار حواف عقل الأطلس (web/data/mind.json)، والشواهد، وما لا نقيسه بعد، والافتراضات. لا يحسب شيئاً ولا يكتب نصاً:
// كل رقم وجملة من الملف المولَّد، والرسم يُخطَّط من بنية العقل نفسها فيبقى صحيحاً إذا أضيف متغير أو حافة.
// يعتمد على ما في app.js وexplore.js: time، وactiveRegion، وgetJson، وescapeHtml، وyearText، وgoSunna.
(function () {
  const pane = document.getElementById("pane-read");
  if (!pane) return;
  let R = null, M = null, V = null, loading = null;
  const load = () => (loading ??= Promise.all([getJson("data/readings.json"), getJson("data/mind.json"), getJson("data/vacuum.json").catch(() => null)]).then(([r, m, v]) => { R = r; M = m; V = v; }));
  const VERDICT = {
    consistent: ["تتسق", "v-ok"], contradicts: ["تتعارض", "v-no"], loop: ["حلقة لا تُفصل", "v-loop"],
    inconclusive: ["غير حاسمة", "v-mid"], untestable: ["لا تُختبر", "v-none"],
  };
  const ARROW = { 1: "↑", "-1": "↓", 0: "→" };
  const esc = (t) => escapeHtml(String(t ?? ""));

  // تخطيط العقل: المتغيرات المقيسة في حلقة داخلية، وغير المقيسة في حلقة خارجية مرتبة بزاوية جيرانها، فتقرب كل فكرة من متغيرها
  function layout() {
    const C = 220, r1 = 78, r2 = 172;
    const inner = M.nodes.filter((n) => n.measure), outer = M.nodes.filter((n) => !n.measure);
    const pos = {};
    inner.forEach((n, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / inner.length; pos[n.id] = { a, x: C + r1 * Math.cos(a), y: C + r1 * Math.sin(a) }; });
    const nb = (id) => M.edges.flatMap((e) => (e.from === id ? [e.to] : e.to === id ? [e.from] : []));
    const pref = outer.map((n) => {
      const ks = nb(n.id).filter((k) => pos[k]);
      const sx = ks.reduce((s, k) => s + Math.cos(pos[k].a), 0), sy = ks.reduce((s, k) => s + Math.sin(pos[k].a), 0);
      return [n, ks.length ? Math.atan2(sy, sx) : 0];
    }).sort((a, b) => a[1] - b[1]);
    // توزيع متساوٍ يحفظ الترتيب، ويبدأ من زاوية أول متغير فلا تنزاح الحلقة كلها
    const start = pref.length ? pref[0][1] : 0;
    pref.forEach(([n], i) => { const a = start + (i * 2 * Math.PI) / pref.length; pos[n.id] = { a, x: C + r2 * Math.cos(a), y: C + r2 * Math.sin(a) }; });
    return pos;
  }

  function graph(rd) {
    const pos = layout();
    const V = Object.fromEntries((rd?.tests ?? []).map((t) => [t.edge, t.verdict]));
    const pair = new Set(M.edges.filter((e) => M.edges.some((x) => x.from === e.to && x.to === e.from)).map((e) => e.id));
    const lines = M.edges.map((e) => {
      const a = pos[e.from], b = pos[e.to];
      const v = V[e.id] ?? "unmeasured";
      // الحافتان المتعاكستان تنحنيان في جهتين فلا تتراكبان
      const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
      const k = pair.has(e.id) ? 18 : 0;
      const mx = (a.x + b.x) / 2 - (dy / L) * k, my = (a.y + b.y) / 2 + (dx / L) * k;
      // تقصير الطرفين بنصف قطر العقدة كي يظهر رأس السهم
      const sh = (p, q, d) => { const ux = q.x - p.x, uy = q.y - p.y, l = Math.hypot(ux, uy) || 1; return { x: p.x + (ux / l) * d, y: p.y + (uy / l) * d }; };
      const p0 = sh(a, { x: mx, y: my }, 13), p1 = sh(b, { x: mx, y: my }, 15);
      return `<path class="mg-e mg-${v}" d="M${p0.x.toFixed(1)},${p0.y.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}" marker-end="url(#mg-arrow-${v})"><title>${esc(e.label)} · ${esc(e.sunna_name)} · ${esc(VERDICT[v]?.[0] ?? "طرف غير مقيس")}</title></path>`;
    }).join("");
    const nodes = M.nodes.map((n) => {
      const p = pos[n.id], d = rd?.nodes?.[n.id];
      const cls = n.measure ? (d === undefined ? "mg-n mg-meas mg-nodata" : "mg-n mg-meas") : "mg-n";
      const badge = d !== undefined ? `<text class="mg-dir" x="${p.x.toFixed(1)}" y="${(p.y + 4).toFixed(1)}">${ARROW[d]}</text>` : "";
      const ly = p.y + (p.y < 220 ? -15 : 22);
      return `<g class="${cls}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${n.measure ? 11 : 6}"/>${badge}<text class="mg-l" x="${p.x.toFixed(1)}" y="${ly.toFixed(1)}">${esc(n.ar)}</text><title>${esc(n.ar)}${n.measure ? " · مقيس" : " · لا نقيسه بعد"}</title></g>`;
    }).join("");
    const markers = ["consistent", "contradicts", "loop", "inconclusive", "untestable", "unmeasured"].map((v) =>
      `<marker id="mg-arrow-${v}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path class="mg-head mg-${v}" d="M0,0 L10,5 L0,10 z"/></marker>`).join("");
    return `<svg class="mind-graph" viewBox="0 0 440 440" role="img" aria-label="عقل الأطلس: ${M.nodes.length} متغيراً و${M.edges.length} حافة، ملوّنة بحكم هذه القراءة"><defs>${markers}</defs>${lines}${nodes}</svg>
      <div class="mg-key"><span class="v-ok">تتسق</span><span class="v-no">تتعارض</span><span class="v-loop">حلقة لا تُفصل</span><span class="v-mid">غير حاسمة</span><span class="v-none">لا تُختبر أو غير مقيسة</span></div>`;
  }

  function cell(label, s, value, sub) {
    if (!s || !s.available) return `<div class="rs-cell na" title="${esc(s?.why ?? "لا قياس")}"><b>${esc(label)}</b><span class="rs-v">—</span><small>${esc(s?.why ?? "لا قياس")}</small></div>`;
    const d = s.dir;
    return `<div class="rs-cell" title="${esc(s.source ?? "")}"><b>${esc(label)}</b><span class="rs-v">${d !== undefined ? `<i class="rs-dir d${d}">${ARROW[d]}</i>` : ""}${esc(value)}</span><small>${esc(sub)}</small></div>`;
  }

  // رادار الفراغ في نافذة القراءة: نصيب أرض الإقليم الذي انهار كيانه، وكل انهيار كبير بنوعه وورثته ومتى امتلأ فراغه
  const TYPE_CLS = { fragmented: "v-no", split_heir: "v-mid", absorbed_neighbor: "v-loop", absorbed_new: "v-loop", vanished: "v-none" };
  const TYPE_SHORT = { fragmented: "تفكّك بلا وارث غالب", split_heir: "تفكّك بوارث غالب", absorbed_neighbor: "ابتلاع جار", absorbed_new: "ابتلاع قوة صاعدة", vanished: "زوال بلا وارث مسمّى" };
  // صف انهيار واحد: اسمه ومساحته ونوعه، وورثته، ومتى امتلأ فراغه
  function eventRow(e) {
    const heirs = e.heirs.map(([n, ar, sh, existed]) => `<span class="chip${existed ? "" : " vx-new"}" title="${existed ? "كان قائماً قبله" : "قوة صاعدة: لم يكن على الخريطة السابقة"}">${esc(ar || n)} ${Math.round(sh * 100)}٪</span>`).join("");
    const rf = e.refill ? (e.refill.at === e.to ? `امتلأ في الخريطة نفسها: ${esc(e.refill.ar || e.refill.by)} جمع ${Math.round(e.refill.share * 100)}٪ من أرضه.` : `امتلأ في ${esc(yearText(e.refill.at))}: ${esc(e.refill.ar || e.refill.by)} جمع ${Math.round(e.refill.share * 100)}٪ من أرضه.`) : "لم يجمع كيان واحد نصف أرضه حتى 2010.";
    return `<li><div class="vx-h"><b>${esc(e.ar || e.name)}</b> <small>${Math.round(e.area / 1000).toLocaleString("ar-u-nu-latn")} ألف كم²</small> <span class="rd-v ${TYPE_CLS[e.type]}" title="${esc(V._meta.types[e.type])}">${TYPE_SHORT[e.type]}</span></div>${heirs ? `<div class="chips vx-heirs">${heirs}</div>` : ""}<p class="sub">${rf}</p></li>`;
  }

  // بطاقة انهيار واحد (من البحث): النافذة، والنوع وتعريفه، والورثة، والامتلاء، وزرّا الخريطتين قبله وبعده
  window.openCollapseCard = async (id) => {
    await load();
    const e = V?.events.find((x) => x.id === id);
    if (!e || typeof openCard !== "function") return;
    const NN = Object.fromEntries(M.nodes.map((n) => [n.id, n.ar]));
    const sig = (o) => Object.entries(o ?? {}).filter(([, d]) => d).map(([k, d]) => `${esc(NN[k] ?? k)} ${d > 0 ? "↑" : "↓"}`).join("، ");
    openCard(`<header class="card-head"><h2>انهيار ${esc(e.ar || e.name)}</h2><div class="chips"><span class="chip">رادار الفراغ</span><span class="chip">${esc(yearText(e.from))} ← ${esc(yearText(e.to))}</span></div></header>
      <section class="card-sec"><ol class="vx-list">${eventRow(e)}</ol><p class="sub">${esc(V._meta.types[e.type])}</p>
      <div class="card-actions"><button type="button" class="chip dp-cell-btn" data-vyear="${esc(e.from)}">خريطة ${esc(yearText(e.from))}: قبله</button><button type="button" class="chip dp-cell-btn" data-vyear="${esc(e.to)}">خريطة ${esc(yearText(e.to))}: بعده</button></div></section>
      <section class="card-sec"><h3>الإشارات في إقليمه</h3><p class="sub">قبله: ${sig(e.pre) || "لا إشارة مقيسة"}<br>في نافذته: ${sig(e.during) || "لا إشارة مقيسة"}</p><p class="sub">من القراءة التكاملية لإقليمه. التزامن ليس سببية.</p></section>
      <section class="card-sec"><details class="dp-about"><summary>المنهج والافتراضات</summary><p class="sub">${esc(V._meta.why)}</p><ul>${V._meta.assumptions.map((a) => `<li>${esc(a)}</li>`).join("")}</ul></details></section>`);
  };
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-vyear]");
    if (b && typeof loadBorders === "function") loadBorders(/^-?\d+$/.test(b.dataset.vyear) ? Number(b.dataset.vyear) : b.dataset.vyear);
  });

  function vacuumHtml(rid, stop) {
    if (!V) return "";
    const w = V.windows[`${rid}|${stop}`];
    if (!w) return `<h4 class="rd-h">رادار الفراغ</h4><p class="sub">لا نافذة انهيار لهذه المحطة (البداية، أو خريطة اليوم من مصدر آخر).</p>`;
    const evs = w.events.map((id) => V.events.find((e) => e.id === id)).filter(Boolean);
    const rows = evs.map(eventRow).join("");
    const share = Math.round(w.collapsed_share * 100);
    const P = V.precursors.filter((p) => p.events >= 3).map((p) => ({ ...p, lift: p.base ? p.rate / p.base : 0 })).sort((a, b) => b.lift - a.lift).slice(0, 4);
    const NN = Object.fromEntries(M.nodes.map((n) => [n.id, n.ar]));
    const pre = P.length ? `<details class="rd-assume"><summary>ما سبق الانهيارات في تاريخ الأطلس كله</summary><table class="vx-pre"><thead><tr><th>الإشارة قبل الانهيار</th><th>في الانهيارات</th><th>في كل النوافذ</th></tr></thead><tbody>${P.map((p) => `<tr><td>${esc(NN[p.node] ?? p.node)} ${p.dir > 0 ? "↑" : "↓"}</td><td>${p.events} من ${p.of} (${Math.round(p.rate * 100)}٪)</td><td>${Math.round(p.base * 100)}٪</td></tr>`).join("")}</tbody></table><p class="sub">عينة صغيرة من انهيارات الكيانات السياسية الكبرى بين خرائط الأطلس: النسب للمقارنة لا للتنبؤ، والارتباط ليس سببية.</p></details>` : "";
    const where = rid === "world" ? "العالم" : (R.readings[`${rid}|${stop}`]?.region_ar ?? "");
    return `<h4 class="rd-h">رادار الفراغ</h4><p class="sub">من أرض الكيانات السياسية في ${esc(where)}، تفكّك كيانُها أو ابتُلع أو زال في هذه النافذة: <b>${share}٪</b>.${evs.length ? ` والانهيارات الكبرى (${V._meta.min_area_km2 / 1000} ألف كم² فأكثر):` : " ولا انهيار لكيان كبير."}</p>${rows ? `<ol class="vx-list">${rows}</ol>` : ""}${pre}`;
  }

  function render() {
    if (pane.hidden || time.key == null) return;
    if (!R) { pane.innerHTML = `<p class="sub">جارٍ تحميل القراءة…</p>`; load().then(render).catch(() => { pane.innerHTML = `<p class="sub">تعذّر تحميل القراءة.</p>`; }); return; }
    const rid = activeRegion?.id ?? "world";
    const rd = R.readings[`${rid}|${time.key}`];
    if (!rd) { pane.innerHTML = `<p class="sub">لا قراءة لهذه المحطة.</p>`; return; }
    const s = rd.signals;
    const E = Object.fromEntries(M.edges.map((e) => [e.id, e]));
    const N = Object.fromEntries(M.nodes.map((n) => [n.id, n]));
    const pct = (v, unit) => `${v > 0 ? "+" : ""}${v.toFixed(unit ?? 1)}٪`;
    const cells = [
      cell("العمران", s.pop, s.pop?.pc_century != null ? pct(s.pop.pc_century) : s.pop?.value ? `${(s.pop.value / 1e6).toFixed(1)} م` : "", s.pop?.pc_century != null ? "نمو السكان في القرن" : "السكان (HYDE)"),
      cell("قوة الدولة", s.stability, s.stability?.per_century != null ? `${Math.round(s.stability.per_century * 100)}٪` : "", "أرض بقيت كياناتها في القرن"),
      cell("الوباء", s.epidemics, s.epidemics ? String(s.epidemics.count ?? "") : "", s.epidemics?.prev_count != null ? `مسجّلة · قبلها ${s.epidemics.prev_count}` : "مسجّلة"),
      cell("المجاعة", s.famines, s.famines ? String(s.famines.count ?? "") : "", s.famines?.prev_count != null ? `مسجّلة · قبلها ${s.famines.prev_count}` : "مسجّلة"),
      cell("الأسواق", s.gdppc, s.gdppc?.pc_century != null ? pct(s.gdppc.pc_century, 0) : "", "دخل الفرد في القرن"),
    ].join("");
    const tested = rd.tests.filter((t) => t.verdict !== "untestable");
    const tests = tested.length ? `<ol class="rd-tests">${tested.map((t) => {
      const e = E[t.edge], [vl, vc] = VERDICT[t.verdict];
      const seen = `${N[e.from].ar} ${ARROW[rd.nodes[e.from]] ?? "?"}، ${N[e.to].ar} ${ARROW[rd.nodes[e.to]] ?? "?"}`;
      return `<li><span class="rd-v ${vc}">${vl}</span> <b>${esc(e.label)}</b> <small>(هنا: ${esc(seen)})</small><button type="button" class="rd-sn" data-sunna="${esc(e.sunna)}">${esc(e.sunna_name)} · ${esc(e.assessment.likelihood_ar)}${e.assessment.confidence_ar ? `، ${esc(e.assessment.confidence_ar)}` : ""}</button></li>`;
    }).join("")}</ol>` : `<p class="sub">لا علاقة قابلة للاختبار في هذه النافذة.</p>`;
    const ev = rd.evidence;
    const evHtml = ev.claims
      ? `<p class="sub">${ev.claims} شاهداً بموضع في الحقبة ${ev.era}${ev.domains.length ? ` · ${ev.domains.map((d) => `${esc(d[1])} ${d[2]}`).join("، ")}` : ""}</p>${ev.sunan.length ? `<div class="chips">${ev.sunan.map(([id, sup, lim]) => { const sn = sunanData?.sunan?.find((x) => x.id === id); return `<button type="button" class="chip rd-sn" data-sunna="${esc(id)}">${esc(sn?.name ?? id)} · مؤيد ${sup}${lim ? ` · مقيِّد ${lim}` : ""}</button>`; }).join("")}</div>` : ""}`
      : `<p class="sub">لا شاهد موثّقاً بموضع في هذا الإقليم من هذه الحقبة.</p>`;
    const unknown = rd.unmeasured.map((id) => `<span class="chip ghost">${esc(N[id].ar)}</span>`).join("");
    // ما يلزم للاختبار: ما حجب العلاقات في هذه النافذة (متغير بلا قيمة فيها وسببه، أو ساكن)، والمصادر المرشحة لما لا يُقاس بعد
    const B = rd.blocked ?? { missing: [], static: [] }, NEED = R._meta.needs ?? {};
    const needRows = [
      ...B.missing.map(([n, k, why]) => `<li><b>${esc(N[n].ar)}</b> بلا قيمة في هذه النافذة${why ? ` (${esc(why)})` : ""}: تنتظره ${k} ${k > 2 ? "علاقات" : k === 2 ? "علاقتان" : "علاقة"}.</li>`),
      ...B.static.map(([n, k]) => `<li><b>${esc(N[n].ar)}</b> ساكن في هذه النافذة: لا يُختبر أثره حتى يتحرك، وتنتظره ${k} ${k > 2 ? "علاقات" : k === 2 ? "علاقتان" : "علاقة"}.</li>`),
      ...rd.unmeasured.filter((id) => NEED[id]).map((id) => `<li><b>${esc(N[id].ar)}</b> لا يقيسه الأطلس بعد. مصدر مرشح: ${esc(NEED[id])}</li>`),
    ].join("");
    const needs = needRows ? `<h4 class="rd-h">ما يلزم للاختبار</h4><ul class="fs-list">${needRows}</ul><p class="sub">${esc(NEED._why ?? "")}</p>` : "";
    const win = rd.prev ? `${esc(yearText(rd.prev))} ← ${esc(yearText(rd.stop))}` : esc(yearText(rd.stop));
    pane.innerHTML = `
      <div class="rd-head"><span class="rd-k">القراءة التكاملية</span><b>${esc(rd.region_ar)}</b><span class="rd-win">${win}</span></div>
      <div class="rd-bluf" role="note"><span class="rd-k">الخلاصة أولاً</span>${rd.bluf.map((l) => `<p>${esc(l)}</p>`).join("")}</div>
      <div class="rs-grid">${cells}</div>
      <h4 class="rd-h">عقل الأطلس في هذه النافذة</h4>
      ${graph(rd)}
      <h4 class="rd-h">اختبار العلاقات</h4>${tests}
      ${vacuumHtml(rid, String(time.key))}
      <div class="rd-knots" data-rid="${esc(rid)}"></div>
      <h4 class="rd-h">الشواهد</h4>${evHtml}
      <h4 class="rd-h">لا نقيسه بعد</h4><div class="chips">${unknown}</div>
      ${needs}
      <details class="rd-assume"><summary>الافتراضات والمنهج</summary><ul>${R._meta.assumptions.map((a) => `<li>${esc(a)}</li>`).join("")}</ul><p class="sub">${esc(R._meta.thresholds.why)}</p></details>
      <p class="rd-note">قراءة آلية من بيانات الأطلس المرخّصة بقوالب ثابتة، لا نص مولَّد ولا تنبؤ. التزامن ليس سببية، وكل علاقة فرضية من سُنّة.</p>`;
    const kn = pane.querySelector(".rd-knots");
    if (kn && typeof knotsReadingHtml === "function") knotsReadingHtml(rid).then((h) => { if (kn.isConnected) kn.innerHTML = h; });
  }

  pane.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sunna]");
    if (b && typeof goSunna === "function") goSunna({ id: b.dataset.sunna });
  });
  // في بطاقة الإقليم: الخلاصة وحدها، وزرّ إلى القراءة كاملة في لوحة «الآن»
  window.regionReadingHtml = async (rid) => {
    await load();
    const rd = R.readings[`${rid}|${time.key}`];
    if (!rd) return "";
    const c = rd.tests.reduce((a, t) => ((a[t.verdict] = (a[t.verdict] ?? 0) + 1), a), {});
    const chips = [["consistent", "تتسق"], ["contradicts", "تتعارض"], ["loop", "حلقة"]].filter(([k]) => c[k]).map(([k, l]) => `<span class="rd-v ${VERDICT[k][1]}">${l} ${c[k]}</span>`).join(" ");
    return `<section class="card-sec rd-card"><h3>القراءة التكاملية</h3><div class="rd-bluf">${rd.bluf.slice(0, 2).map((l) => `<p>${esc(l)}</p>`).join("")}</div>${chips ? `<div class="rd-chips">${chips}</div>` : ""}<button type="button" class="chip" data-open-reading>القراءة كاملة: الإشارات وعقل الأطلس والافتراضات</button></section>`;
  };
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-open-reading]")) return;
    if (typeof closeCard === "function") closeCard();
    if (typeof openDrawer === "function") openDrawer("now"); else if (typeof setPanelCollapsed === "function") setPanelCollapsed(false);
    document.getElementById("tab-read")?.click();
  });
  document.addEventListener("atlas:time", render);
  document.addEventListener("atlas:region", render);
  window.renderReading = render;
})();
