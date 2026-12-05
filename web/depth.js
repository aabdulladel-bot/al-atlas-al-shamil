// محرك العمق في البطاقات: «العمق» في بطاقة دولة اليوم، و«أثره اليوم» في بطاقة الكيان التاريخي.
// يعرض ما بناه scripts/build_depth.py (web/data/depth.json): الكيان الحاكم لأرض الدولة في كل خريطة، وطبقات الإرث،
// وأطول تواصل، ودوائر الإرث المشترك؛ وللكيان التاريخي دول اليوم التي غطّاها. لا يحسب ولا يكتب نصاً من عنده.
// الملف نحو 400 ك.ب، فيُحمَّل عند أول بطاقة تحتاجه لا عند فتح الأطلس، والقسم يُملأ حين يصل.
// يعتمد على ما في app.js: getJson، وescapeHtml، وyearText، وloadBorders، وopenEntityCard، وbordersShown.
(function () {
  let D = null, loading = null;
  const load = () => (loading ??= getJson("data/depth.json").then((d) => { D = d; fill(); return d; }).catch(() => null));
  const esc = (t) => escapeHtml(String(t ?? ""));
  const pct = (s) => `${Math.round(s * 100)}٪`;
  const nameOf = (k) => (D.entities[k]?.ar || D.entities[k]?.en || k);
  // لون ثابت لكل كيان من مفتاحه، فيبقى الكيان نفسه بلونه في كل خرائط الدولة
  const hue = (k) => { let h = 0; for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };

  function countryHtml(name) {
    const c = D.countries[name];
    if (!c) return `<p class="sub">لا سجل عمق لهذه الدولة.</p>`;
    const Y = D._meta.years;
    // شريطان: الحاكم بالمساحة، والحاكم بثقل العمران (سكان مدن اليوم في أرضه)، فيُرى أين تخدع المساحة
    const stripOf = (dom, layers, unit) => Y.map((y) => {
      const k = dom[y], layer = layers[y]?.[0];
      const pol = k && D.entities[k]?.political;
      const tip = k ? `${yearText(y)}: ${nameOf(k)} (${pct(layer[1])} ${unit})` : `${yearText(y)}: لا كيان يبلغ الربع ${unit}${layers[y]?.length ? ` · أكبرها ${nameOf(layers[y][0][0])} ${pct(layers[y][0][1])}` : ""}`;
      return `<button type="button" class="dp-cell${k ? (pol ? " pol" : " ppl") : " none"}" data-year="${esc(y)}" style="${k ? `--h:${hue(k)}` : ""}" title="${esc(tip)}" aria-label="${esc(tip)}"><i></i><span>${esc(String(y).startsWith("-") ? `${-y}ق` : y)}</span></button>`;
    }).join("");
    const strip = stripOf(c.dominant, c.layers, "من الأرض");
    const diff = c.pop ? Y.filter((y) => (c.pop.dominant[y] ?? null) !== (c.dominant[y] ?? null)).length : 0;
    const popStrip = c.pop ? `<p class="dp-lab">بثقل العمران <small>(سكان ${c.pop.cities} من مدنها اليوم${diff ? `؛ يختلف عن المساحة في ${diff} من ${Y.length} خريطة` : "؛ يطابق المساحة في كل الخرائط"})</small></p><div class="dp-strip" role="group" aria-label="الكيان الحاكم بثقل العمران في كل خريطة">${stripOf(c.pop.dominant, c.pop.layers, "من سكان مدنها")}</div>` : "";
    const her = c.heritage.slice(0, 7).map(([k, maps, max, a, b]) => {
      const pol = D.entities[k]?.political;
      return `<li><span class="dp-dot${pol ? " pol" : " ppl"}" style="--h:${hue(k)}"></span><b>${esc(nameOf(k))}</b> <small>${pol ? "كيان سياسي" : "شعب أو ثقافة"} · على ${maps} من ${Y.length} خريطة · أقصى نصيب ${pct(max)}${maps > 1 ? ` · ${esc(yearText(a))}–${esc(yearText(b))}` : ` · ${esc(yearText(a))}`}</small></li>`;
    }).join("");
    const run = c.run && c.run[1] > 1 ? `<p class="dp-run">أطول تواصل: <b>${esc(nameOf(c.run[0]))}</b> في ${c.run[1]} خرائط متتالية (${esc(yearText(c.run[2]))}–${esc(yearText(c.run[3]))}).</p>` : "";
    const circles = c.circles.length
      ? `<div class="chips">${c.circles.map(([o, n, ks]) => `<button type="button" class="chip dp-partner" data-country="${esc(o)}" title="${esc(ks.map(nameOf).join("، "))}">${esc(D.countries[o]?.ar ?? o)} <small>${n}</small></button>`).join("")}</div><p class="sub">العدد: خرائط حكم فيها الكيان السياسي نفسه أرض الدولتين معاً. مرّر على الاسم لترى الكيانات المشتركة.</p>`
      : `<p class="sub">لا كيان سياسي حكم أرضها وأرض دولة أخرى في خريطة واحدة بنصيب الربع فأكثر.</p>`;
    return `<p class="sub">الكيان الذي غطّى ربع أرضها فأكثر في كل خريطة من خرائط الأطلس. اضغط خريطة لتنتقل إليها.</p>
      ${c.pop ? `<p class="dp-lab">بالمساحة</p>` : ""}<div class="dp-strip" role="group" aria-label="الكيان الحاكم في كل خريطة">${strip}</div>${popStrip}
      <div class="dp-sum"><span><b>${c.distinct}</b> طبقة حاكمة</span><span><b>${c.states}</b> منها كيانات سياسية</span></div>
      ${run}
      <h4 class="dp-h">طبقات الإرث</h4><ul class="dp-her">${her}</ul>
      <h4 class="dp-h">دوائر الإرث المشترك</h4>${circles}
      <details class="dp-about"><summary>المنهج والافتراضات</summary><p class="sub">${esc(D._meta.why)}</p>${D._meta.pop_why ? `<p class="sub">${esc(D._meta.pop_why)}</p>` : ""}<ul>${D._meta.assumptions.map((a) => `<li>${esc(a)}</li>`).join("")}</ul></details>`;
  }

  function footprintHtml(src) {
    const k = D.index[src];
    const e = k && D.entities[k];
    if (!e || !e.footprint.length) return "";
    return `<p class="sub">دول اليوم التي غطّى ربع أرضها فأكثر في خريطة واحدة على الأقل: ${e.countries} دولة.</p><div class="chips">${e.footprint.map(([c, s]) => `<button type="button" class="chip dp-partner" data-country="${esc(c)}">${esc(D.countries[c]?.ar ?? c)} <small>${pct(s)}</small></button>`).join("")}</div>`;
  }

  // يملأ كل قسم عمق في الصفحة حين يصل الملف
  function fill() {
    if (!D) return;
    for (const el of document.querySelectorAll("[data-depth-country]")) { el.querySelector(".dp-body").innerHTML = countryHtml(el.dataset.depthCountry); el.removeAttribute("data-depth-country"); }
    for (const el of document.querySelectorAll("[data-depth-entity]")) {
      const h = footprintHtml(el.dataset.depthEntity);
      if (h) el.querySelector(".dp-body").innerHTML = h; else el.remove();
    }
  }
  window.depthCountryHtml = (name) => { setTimeout(() => (D ? fill() : load()), 0); return `<section class="card-sec dp-sec" data-depth-country="${esc(name)}"><h3>العمق: طبقات الإرث</h3><div class="dp-body"><p class="sub">جارٍ التحميل…</p></div></section>`; };
  window.depthEntityHtml = (name) => { setTimeout(() => (D ? fill() : load()), 0); return `<section class="card-sec dp-sec" data-depth-entity="${esc(name)}"><h3>أثره اليوم</h3><div class="dp-body"><p class="sub">جارٍ التحميل…</p></div></section>`; };

  document.addEventListener("click", (e) => {
    const cell = e.target.closest(".dp-cell[data-year]");
    if (cell && typeof loadBorders === "function") { loadBorders(cell.dataset.year === "modern" ? "modern" : Number(cell.dataset.year)); return; }
    const p = e.target.closest(".dp-partner[data-country]");
    if (p) {
      // دولة اليوم: تُفتح بطاقتها على خريطة اليوم
      const open = () => { const f = bordersShown?.features?.find((x) => x.properties.NAME === p.dataset.country); if (f && typeof openEntityCard === "function") openEntityCard(f, "state"); };
      if (String(time.key) !== "modern" && typeof loadBorders === "function") Promise.resolve(loadBorders("modern")).then(() => setTimeout(open, 400)); else open();
    }
  });
})();
