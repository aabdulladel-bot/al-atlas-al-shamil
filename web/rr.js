// غرفة القراءة: واجهة الأطلس الجديدة. خمسة أبواب على بيانات web/data/rr/ (scripts/build_reading_room.py) وما حولها:
// الموجز (مصفوفة العالم وبطاقات الموجز)، والدول، وملف الدولة، ومدار العلاقات، وجدار الذاكرة؛ ومختبر العلاقات (relations.js) فوقها.
// العرض هنا رسم وترتيب لما في الملفات، والنصوص قوالب ثابتة. تحليل لا نبوءة.
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (t) => escapeHtml(String(t ?? ""));
  let D = null, SH = null;
  const ready = Promise.all([getJson("data/rr/countries.json"), getJson("data/rr/shapes.json")]).then(([d, s]) => { D = d; SH = s; });
  // تفاصيل ملف الدولة (الخلاصة، وأسباب الموقع، والنظام، والتكتلات، والسنن، والشواهد) في ملف صغير لكل دولة
  const detail = (id) => getJson(`data/rr/d/${id}.json`);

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
    return `<${tagName} class="${cls}" style="--h:${k ? hue(k) : 0}" title="${esc(tip)}" data-tip="${esc(tip)}"${link ? ` href="map.html#t${String(y) === "modern" ? "now" : String(y).startsWith("-") ? `b${-y}` : y}"` : ""}></${tagName}>`;
  }).join("");
  const scChip = (c) => { const s = scOf(c.sc); return s ? `<span class="sc-chip"><i style="background:${SC_COLOR[s.id]}"></i>${esc(s.name)}${c.edge?.length ? " · على الحد" : ""}</span>` : `<span class="sc-chip">بلا موقع على المصفوفة</span>`; };
  const shared = (a, b) => a.dna.reduce((n, k, i) => n + (k && k === b.dna[i] && ent(k)?.pol ? 1 : 0), 0);
  const tip = $("#tip");
  const showTip = (e, html) => { tip.innerHTML = html; tip.hidden = false; const x = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8); tip.style.left = `${x}px`; tip.style.top = `${e.clientY + 14}px`; };
  const hideTip = () => { tip.hidden = true; };
  const sortedNames = () => Object.entries(D.countries).sort((a, b) => a[1].ar.localeCompare(b[1].ar, "ar"));
  const norm = (s) => String(s).replace(/[إأآا]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[ًٌٍَُِّْ]/g, "").toLowerCase().trim();
  const isTouch = () => matchMedia("(hover: none)").matches;

  // منتقي الدولة: خانة تُكتب فيها العربية أو الإنجليزية، وقائمة مقترحات بالأسهم، بدل قوائم من 242 خياراً
  // pick(el, {placeholder, empty, value, onPick}) يملأ el ويعيد {get, set, focus}
  const POPULAR = ["Egypt", "Saudi Arabia", "Turkey", "Indonesia", "Iran", "United Arab Emirates", "United States of America", "China", "Russia", "India"];
  let pickSeq = 0;
  function pick(el, { placeholder = "اكتب اسم دولة…", empty = null, value = "", onPick = () => {}, label = "الدولة" } = {}) {
    const id = `pk${++pickSeq}`;
    el.classList.add("pk");
    el.innerHTML = `<input type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-l" aria-label="${esc(label)}" placeholder="${esc(placeholder)}" autocomplete="off"><button type="button" class="pk-x" aria-label="امسح" hidden>✕</button><div class="pk-l" id="${id}-l" role="listbox" hidden></div>`;
    const inp = el.querySelector("input"), list = el.querySelector(".pk-l"), clr = el.querySelector(".pk-x");
    let cur = value, items = [], idx = 0;
    const setVal = (n) => { cur = n || ""; inp.value = cur ? (D.countries[cur]?.ar ?? "") : ""; clr.hidden = !cur; el.classList.toggle("has", !!cur); };
    const draw = () => {
      list.innerHTML = items.map((it, i) => it === "__empty" ? `<button type="button" role="option" data-i="${i}" class="${i === idx ? "on" : ""}"><i></i>${esc(empty)}</button>` : `<button type="button" role="option" data-i="${i}" class="${i === idx ? "on" : ""}" aria-selected="${i === idx}"><i style="background:${rc(D.countries[it].region)}"></i>${esc(D.countries[it].ar)}<small>${esc(D._meta.regions[D.countries[it].region] ?? "")}</small></button>`).join("") || `<p class="pk-none">لا دولة بهذا الاسم</p>`;
      list.hidden = false; inp.setAttribute("aria-expanded", "true");
      list.querySelector(".on")?.scrollIntoView({ block: "nearest" });
    };
    const filter = () => {
      const v = norm(inp.value);
      const all = Object.entries(D.countries);
      const hits = v ? all.filter(([n, c]) => norm(c.ar).includes(v) || n.toLowerCase().includes(v)).sort((a, b) => (norm(a[1].ar).startsWith(v) ? 0 : 1) - (norm(b[1].ar).startsWith(v) ? 0 : 1) || (b[1].pop?.[0] ?? 0) - (a[1].pop?.[0] ?? 0)).map(([n]) => n)
        : POPULAR.filter((n) => D.countries[n]);
      items = (empty && !v ? ["__empty"] : []).concat(hits.slice(0, 12)); idx = 0; draw();
    };
    const choose = (it) => { list.hidden = true; inp.setAttribute("aria-expanded", "false"); if (it === "__empty") setVal(""); else setVal(it); onPick(cur); };
    inp.addEventListener("focus", () => { inp.select(); filter(); });
    inp.addEventListener("input", filter);
    inp.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { idx = Math.min(items.length - 1, idx + 1); draw(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { idx = Math.max(0, idx - 1); draw(); e.preventDefault(); }
      else if (e.key === "Enter") { if (!list.hidden && items[idx]) { choose(items[idx]); e.preventDefault(); } }
      else if (e.key === "Escape") { list.hidden = true; setVal(cur); }
    });
    inp.addEventListener("blur", () => setTimeout(() => { if (!el.contains(document.activeElement)) { list.hidden = true; inp.setAttribute("aria-expanded", "false"); setVal(cur); } }, 150));
    list.addEventListener("mousedown", (e) => e.preventDefault());
    list.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) choose(items[Number(b.dataset.i)]); });
    clr.addEventListener("click", () => { setVal(""); onPick(""); inp.focus(); });
    setVal(value);
    return { get: () => cur, set: setVal, focus: () => inp.focus() };
  }

  // شرح المصطلحات: زر «؟» صغير يفتح شرحاً بلغة سهلة
  const HELP = {
    scenario: ["السيناريوهات الأربعة", "صور ممكنة للمستقبل من ورشة الاستشراف في الأطلس، على سؤالين: هل تقدر الدولة على حفظ الأمن؟ وهل التبادل التجاري والمعرفي متصل؟ موقع الدولة رتبتها بين دول اليوم على السؤالين، لا حكم مطلق عليها ولا تنبؤ."],
    security: ["محور الأمن", "يُقرأ من العنف المسجّل: النزاع المسلح (قاعدة UCDP) والقتل العمد (UNODC). الأسوأ منهما يغلب. الرقم رتبة بين الدول من 0 (الأسوأ) إلى 1 (الأفضل)."],
    exchange: ["محور التبادل", "يُقرأ من قيمة التجارة السلعية (المطلقة وللفرد) ومن مستخدمي الإنترنت والإلمام بالقراءة. رتبة بين الدول من 0 إلى 1."],
    unga: ["التصويت في الجمعية العامة", "من آلاف التصويتات في الأمم المتحدة تُقدَّر لكل دولة «نقطة» على خط واحد: الأعلى أقرب إلى مواقف الولايات المتحدة والغرب، والأدنى أقرب إلى إجماع العالم النامي. تقارب دولتين في النقطة تقارب في نمط التصويت، لا تحالف."],
    dna: ["بصمة الإرث", "الكيان الذي حكم ربع أرض الدولة فأكثر في كل خريطة من خرائط الأطلس الأربع عشرة، من 4000 ق.م (يميناً) إلى اليوم. اللون الواحد كيان واحد في كل الدول؛ والمخطط شعب أو ثقافة لا دولة؛ والفارغ لا كيان يبلغ الربع."],
    popweight: ["ثقل العمران", "البصمة نفسها، لكن بنصيب كل كيان من سكان مدن الدولة اليوم بدل المساحة، فلا تغلب الصحراء الواسعة على الوادي المأهول."],
    orbit: ["مدار العلاقات", "الدولة المختارة في المركز. كل دولة أخرى في مدار: بُعدها عن المركز فرق التصويت بينهما في الجمعية العامة، وحجمها التجارة بينهما، ولونها الإرث المشترك، واتجاهها إقليمها."],
    pct: ["أعلى من كذا من الدول", "ترتيب الرقم بين كل الدول التي لها الرقم نفسه: «أعلى من 80٪» يعني أن 80٪ من الدول رقمها أقل."],
  };
  const help = (k) => `<button type="button" class="hlp" data-help="${k}" aria-label="ما معنى ${esc(HELP[k][0])}؟">؟</button>`;
  const pop = document.createElement("div");
  pop.className = "hlp-pop"; pop.hidden = true; pop.setAttribute("role", "dialog");
  document.body.append(pop);
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-help]");
    if (b) {
      const [t, d] = HELP[b.dataset.help];
      pop.innerHTML = `<b>${esc(t)}</b><p>${esc(d)}</p><button type="button" class="hlp-x" aria-label="أغلق">✕</button>`;
      pop.hidden = false;
      const r = b.getBoundingClientRect();
      pop.style.top = `${Math.min(innerHeight - pop.offsetHeight - 10, r.bottom + 8)}px`;
      pop.style.left = `${Math.max(10, Math.min(innerWidth - pop.offsetWidth - 10, r.left - pop.offsetWidth / 2))}px`;
      e.stopPropagation(); return;
    }
    if (!e.target.closest(".hlp-pop") || e.target.closest(".hlp-x")) pop.hidden = true;
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { pop.hidden = true; peek.hidden = true; } });

  // إشعار قصير (نُسخ، إلخ)
  const toast = (t) => { let el = $(".toast"); if (!el) { el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); document.body.append(el); } el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 2200); };

  // بطاقة سريعة على اللمس: الضغط على نقطة في المصفوفة أو المدار يعرض الدولة وأزرارها بدل الانتقال المباشر
  const peek = document.createElement("div");
  peek.className = "peek"; peek.hidden = true;
  document.body.append(peek);
  function showPeek(id, extra = "", actions = null) {
    const [n, c] = byId()[id];
    peek.innerHTML = `<button type="button" class="hlp-x" aria-label="أغلق">✕</button><div class="pk-h">${shapeSvg(c.id, c.region)}<div><b>${esc(c.ar)}</b>${scChip(c)}</div></div>${extra ? `<p class="note">${extra}</p>` : ""}<div class="pk-a">${actions ?? `<a class="btn" href="#/c/${id}">الملف</a><a class="btn ghost" href="#/orbit/${id}">المدار</a>`}</div>`;
    peek.hidden = false;
  }
  peek.addEventListener("click", (e) => { if (e.target.closest(".hlp-x, a, button.btn")) setTimeout(() => (peek.hidden = true), 0); });

  // ---------- الموجز ----------
  function brief() {
    const M = D._meta, cnt = M.scenario_counts;
    const regions = Object.entries(M.regions);
    $("#v-brief").innerHTML = `
      <div class="hero">
        <div class="kick">الأطلس الشامل</div>
        <h1>اقرأ العالم</h1>
        <p>ذاكرة الدول ومصالحها ومآلاتها: ستة آلاف سنة من الخرائط، والتجارة والتصويت والمواثيق اليوم، وكل رقم بمصدره.</p>
        <form class="ask" id="ask"><b>أريد أن أفهم</b>
          <div id="ask-a"></div><span class="ask-w">في علاقتها بـ</span><div id="ask-b"></div>
          <button type="submit">اقرأ</button></form>
        <div class="tries" aria-label="أمثلة جاهزة"><span>جرّب:</span>
          <a href="#/rel/EGY-TUR">مصر وتركيا</a><a href="#/rel/SAU-IDN">السعودية وإندونيسيا</a><a href="#/c/IRN">ملف إيران</a><a href="#/orbit/SAU">مدار السعودية</a><a href="#/wall">من حكم الشام عبر التاريخ؟</a></div>
        <div class="doors">
          <a href="#/countries"><b><i style="background:var(--accent)"></i>الدول</b><span>ملف لكل دولة: موقعها وإرثها وما يُراقَب</span></a>
          <a href="#/rel"><b><i style="background:var(--warm)"></i>العلاقات</b><span>دولتان: التجارة والتصويت والمواثيق والذاكرة</span></a>
          <a href="#/orbit"><b><i style="background:var(--violet)"></i>المدار</b><span>عالم دولة واحدة: من يقترب منها ومن يتاجر معها</span></a>
          <a href="#/wall"><b><i style="background:var(--sky)"></i>جدار الذاكرة</b><span>بصمة كل دولة عبر ستة آلاف سنة</span></a>
        </div>
      </div>
      <h2 class="sec">مصفوفة العالم</h2>
      <p class="lead"><span class="tag-exp">تجريبية</span>كل نقطة دولة من دول اليوم على سؤالين: هل تحفظ الدولة الأمن ${help("security")}، وهل التبادل متصل ${help("exchange")}. الحجم بالسكان، واللون بالإقليم. ${help("scenario")} اضغط دولة لتفتح ملفها.</p>
      <div class="mx-wrap"><div class="mx" id="mx"></div>
        <div><label class="sr" for="mx-q">ابحث عن دولة في المصفوفة</label><input id="mx-q" class="mx-q" type="search" placeholder="أين تقع…؟ اكتب دولة" autocomplete="off"><div class="legend" id="mx-legend">${regions.map(([id, ar]) => `<button type="button" data-r="${id}" aria-pressed="true"><i style="background:${rc(id)}"></i>${esc(ar)}</button>`).join("")}</div>
        <p class="note">${M.scenarios.map((s) => `${esc(s.name)}: ${cnt[s.id] ?? 0}`).join(" · ")}</p></div></div>
      <h2 class="sec">الموجز</h2>
      <p class="lead">قوائم مرتّبة من بيانات الأطلس نفسها، بين الدول التي يبلغ سكانها مليوناً فأكثر. كل اسم يفتح ملفه.</p>
      <div class="cards">${M.insights.map(card).join("")}</div>
      <h2 class="sec">جدار الذاكرة</h2>
      <p class="lead">من حكم أرض كل دولة في كل خريطة من خرائط الأطلس، من 4000 ق.م إلى اليوم: كل لون كيان، والمخطط شعب أو ثقافة لا دولة. <a href="#/wall">الجدار كاملاً</a></p>
      <div class="wall">${wallHead()}${["Egypt", "Turkey", "Iran", "Iraq", "Saudi Arabia", "Indonesia", "China", "India", "Russia", "Spain", "Greece", "Algeria"].filter((n) => D.countries[n]).map((n) => wallRow(n, D.countries[n], false)).join("")}</div>`;
    matrix();
    const A = pick($("#ask-a"), { placeholder: "دولةً… اكتب اسمها", label: "الدولة" });
    const B = pick($("#ask-b"), { placeholder: "دولة أخرى (اختياري)", empty: "وحدها", label: "في علاقتها بدولة أخرى (اختياري)" });
    $("#ask").addEventListener("submit", (e) => {
      e.preventDefault();
      const a = A.get(), b = B.get();
      if (!a) return A.focus();
      if (b && b !== a) openRelations(a, b); else location.hash = `#/c/${D.countries[a].id}`;
    });
    $("#mx-q").addEventListener("input", (e) => {
      const v = norm(e.target.value);
      const hit = v.length >= 2 ? Object.values(D.countries).find((c) => norm(c.ar).startsWith(v)) ?? Object.values(D.countries).find((c) => norm(c.ar).includes(v)) : null;
      for (const el of document.querySelectorAll("#mx circle.d")) el.classList.toggle("hi", !!hit && el.dataset.id === hit.id), el.classList.toggle("dim", !!hit && el.dataset.id !== hit.id);
      const t = $("#mx .find"); if (t) t.remove();
      if (hit) { const c = document.querySelector(`#mx circle.d[data-id="${hit.id}"]`); if (c) c.insertAdjacentHTML("afterend", `<text class="lb find" x="${c.getAttribute("cx")}" y="${Number(c.getAttribute("cy")) - Number(c.getAttribute("r")) - 5}" text-anchor="middle">${esc(hit.ar)}</text>`); }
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
    svg.addEventListener("click", (e) => {
      const t = e.target.closest("circle.d"); if (!t) return;
      hideTip();
      const c = byId()[t.dataset.id][1];
      if (isTouch()) showPeek(t.dataset.id, `${esc(scOf(c.sc)?.name ?? "")} · الأمن ${c.ax[0].toFixed(2)} · التبادل ${c.ax[1].toFixed(2)}`);
      else location.hash = `#/c/${t.dataset.id}`;
    });
  }

  // ---------- الدول ----------
  let regionFilter = "all", textFilter = "";
  function countries() {
    const M = D._meta;
    $("#v-countries").innerHTML = `<h1 class="sec">الدول</h1><p class="lead">ملف لكل دولة من دول اليوم: شكلها، وبصمة إرثها عبر خرائط الأطلس (من اليمين: 4000 ق.م ← اليوم)، وموقعها على مصفوفة السيناريوهات.</p>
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
    const f = await detail(id).catch(() => ({}));
    const M = D._meta, sc = scOf(c.sc), p = c.pop, g = c.gdppc;
    const P = c.pct || {};
    const ctx = (k) => (P[k] == null ? "" : `<span class="pct" title="ترتيب الرقم بين الدول"><i style="width:${Math.round(P[k] * 100)}%"></i></span><em>أعلى من ${Math.round(P[k] * 100)}٪ من الدول</em>`);
    const nums = [
      p && [`السكان`, big(p[0]), `${big(p[5])} في 2050 (الأمم المتحدة)`, "pop"],
      p && [`نمو السكان`, `${sgn(p[1])}٪`, `سنوياً في العقدين الماضيين، و${sgn(p[2])}٪ إلى 2050`, "growth"],
      p && [`العمر الوسيط`, `<bdi dir="rtl">${Math.round(p[3])} ← ${Math.round(p[4])}</bdi>`, `2024 ← 2050`, "age"],
      g && [`نمو دخل الفرد`, `${sgn(g[1])}٪`, `سنوياً ${g[2]}–${g[3]} (Maddison)`, "gdppc"],
      [`التجارة السلعية ${M.trade_year}`, money(c.trade), `صادرات وواردات (BACI)`, "trade"],
      c.unga != null && [`موقعه في الجمعية العامة ${help("unga")}`, `<bdi dir="ltr">${c.unga.toFixed(2)}</bdi>`, `الأعلى أقرب إلى مواقف الغرب`, "unga"],
    ].filter(Boolean).map(([k, v, s2, key]) => `<div class="num"><span>${k}</span><b>${v}</b><small>${s2}</small>${ctx(key)}</div>`).join("");
    const entsUsed = [...new Set([...(c.dna || []), ...(c.dna_pop || [])].filter(Boolean))];
    const why = f.why ? `<div class="why">${["u_state", "u_exchange"].map((a) => `<div><b>${a === "u_state" ? "الدولة تحفظ الأمن" : "التبادل متصل"}: ${c.ax[a === "u_state" ? 0 : 1] == null ? "—" : c.ax[a === "u_state" ? 0 : 1].toFixed(2)}</b>${f.why[a].map((part) => `<small>${esc(part.ar)} ${part.score == null ? "—" : part.score.toFixed(2)}: ${part.facts.map(([k, v]) => `${esc(k)} ${v == null ? "غير منشور" : Number(v).toLocaleString("en-US", { maximumFractionDigits: 1 })}`).join(" · ")}</small>`).join("")}</div>`).join("")}</div>` : "";
    const quadCls = (ps, pe) => (sc && sc.poles.u_state === ps && sc.poles.u_exchange === pe ? "cur" : "");
    const S = M.scenarios, qn = (ps, pe) => esc(S.find((s) => s.poles.u_state === ps && s.poles.u_exchange === pe)?.name ?? "");
    const mini = c.ax[0] != null ? `<div class="mini-mx"><div class="${quadCls("held", "fragmented")}">${qn("held", "fragmented")}</div><div class="${quadCls("held", "connected")}">${qn("held", "connected")}</div><div class="${quadCls("eroded", "fragmented")}">${qn("eroded", "fragmented")}</div><div class="${quadCls("eroded", "connected")}">${qn("eroded", "connected")}</div><i style="inset-inline-start:${(c.ax[1] * 100).toFixed(1)}%;bottom:${(c.ax[0] * 100).toFixed(1)}%"></i></div>` : `<p class="note">أحد المحورين بلا قياس لهذه الدولة.</p>`;
    const flags = [
      c.move && `<div class="flag t">أقرب ما يغيّر موقعه: ${c.move.axis === "u_state" ? "محور الدولة" : "محور التبادل"}، على بعد ${c.move.dist.toFixed(2)} من الحد، وأضعف مكوّناته ${esc(c.move.part_ar)} (${c.move.part_score.toFixed(2)}).</div>`,
      ...(f.warn || []).map((w) => `<div class="flag r">إشارة إنذار مميّزة إحصائياً: ${w.dir > 0 ? "ارتفاع" : "تراجع"} ${esc(w.node)} سبق ${Math.round(w.rate * 100)}٪ من الانهيارات الكبرى، مقابل ${Math.round(w.base * 100)}٪ من كل النوافذ.</div>`),
      c.knots.length && `<div class="flag">يحوز اليوم من العُقد: ${c.knots.map(([, ar]) => esc(ar)).join("، ")}.</div>`,
      f.last_collapse && `<div class="flag">آخر انهيار على أرضه: ${esc(f.last_collapse.ar || f.last_collapse.name)} (${esc(yearText(f.last_collapse.from))} ← ${esc(yearText(f.last_collapse.to))})${f.last_collapse.refill ? "" : "، ولم يمتلئ فراغه حتى 2010"}.</div>`,
    ].filter(Boolean).join("");
    const maxShare = Math.max(...c.partners.map((x) => x[1]), 0.01);
    const partners = c.partners.map(([pid, sh]) => `<div class="bar"><a href="#/rel/${c.id}-${pid}">${esc(arOf(pid))}</a><div><i style="width:${((sh / maxShare) * 100).toFixed(0)}%"></i></div><b>${(sh * 100).toFixed(1)}٪</b></div>`).join("");
    const near = c.near.map(([pid, d]) => `<a class="chip" href="#/rel/${c.id}-${pid}">${esc(arOf(pid))} <small>${d.toFixed(2)}</small></a>`).join("");
    const G = f.gov || {}, gl = (k) => (G[k] || []).join("، ");
    const gov = Object.keys(G).length ? `<dl class="gov">${[["شكل الحكم", "government"], ["رئيس الدولة", "head_of_state"], ["رئيس الحكومة", "head_of_government"], ["العاصمة", "capital"], ["اللغات الرسمية", "official_language"], ["العملة", "currency"]].filter(([, k]) => G[k]).map(([t, k]) => `<dt>${t}</dt><dd>${esc(gl(k))}</dd>`).join("")}</dl><p class="note">من ويكي بيانات كما في ${esc(M.profile_date)}، وقد يتأخر عن تغيّر المناصب.</p>` : `<p class="note">لا ملامح في ويكي بيانات لهذا الإقليم.</p>`;
    const orgs = (f.orgs || []).map(([q, ...o]) => [q, o]).sort((a, b) => a[1][2] - b[1][2]);
    const sel = orgs.filter(([, o]) => o[2] <= 60), wide = orgs.filter(([, o]) => o[2] > 60);
    const orgChip = ([q, o]) => `<span class="chip" title="${esc(o[1])} · ${o[2]} دولة عضواً في السجل">${esc(o[0])} <small>${o[2]}</small></span>`;
    const orgsHtml = orgs.length ? `${sel.length ? `<div class="dna-lab">تكتلات انتقائية (60 عضواً فأقل): الأدل على اصطفافها</div><div class="chips">${sel.map(orgChip).join("")}</div>` : ""}${wide.length ? `<details class="more"><summary>منظمات عامة (${wide.length})</summary><div class="chips">${wide.map(orgChip).join("")}</div></details>` : ""}<p class="note">العدد بجانب كل منظمة: أعضاؤها في سجل ويكي بيانات.</p>` : `<p class="note">لا عضويات مسجّلة.</p>`;
    const sunan = (f.sunan || []).map(([, nm, lk, hyp, slug]) => `<li><a href="map.html#s${slug}">${esc(nm)}</a>${lk ? ` <span class="sc-chip">${esc(lk)}</span>` : ""}<p class="note">${esc(hyp)}</p></li>`).join("");
    const claims = (f.claims || []).map(([cid, st, era, by, place]) => `<li><a href="map.html#c${cid}">${esc(st)}</a><p class="note">${esc(place)} · الحقبة ${era} · ${esc(by)}</p></li>`).join("");
    const circles = c.circles.map((n) => D.countries[n] ? `<a class="chip" href="#/c/${D.countries[n].id}">${esc(D.countries[n].ar)}</a>` : "").join("");
    $("#v-dossier").innerHTML = `
      <nav class="crumbs" aria-label="المسار"><a href="#/">الموجز</a><span>›</span><a href="#/countries">الدول</a><span>›</span><b>${esc(c.ar)}</b></nav>
      <div class="dz-hero">${shapeSvg(c.id, c.region)}<div>
        <h1>${esc(c.ar)}</h1>
        <div class="dz-meta"><span class="sc-chip"><i style="background:${rc(c.region)}"></i>${esc(M.regions[c.region] ?? "")}</span>${scChip(c)}<span class="sc-chip">${c.layers} طبقات حكم عبر الخرائط</span></div>
        <div class="dz-acts"><div id="dz-with" class="dz-with"></div>
          <a class="btn ghost" href="#/orbit/${c.id}">مدار علاقاتها</a><a class="btn ghost" href="map.html#c-${c.id}">على الخريطة</a>
          <button type="button" class="btn ghost" id="dz-copy">انسخ الخلاصة</button><button type="button" class="btn ghost" id="dz-print">اطبع الملف</button></div></div></div>
      <nav class="secnav" aria-label="أقسام الملف"><a href="#dz-bluf">الخلاصة</a><a href="#dz-nums">الأرقام</a><a href="#dz-gov">النظام</a><a href="#dz-orgs">التكتلات</a><a href="#dz-dna">الإرث</a><a href="#dz-pos">الموقع</a><a href="#dz-watch">ما يُراقَب</a><a href="#dz-part">الشركاء</a><a href="#dz-vote">التصويت</a><a href="#dz-sunan">الفرضيات والشواهد</a></nav>
      ${f.bluf ? `<div class="bluf" id="dz-bluf"><span class="k">الخلاصة أولاً</span>${f.bluf.map((l) => `<p>${esc(l)}</p>`).join("")}</div>` : ""}
      <div class="nums" id="dz-nums">${nums}</div>
      <div class="two"><div class="panel" id="dz-gov"><h2>النظام السياسي</h2>${gov}</div>
        <div class="panel" id="dz-orgs"><h2>التكتلات والمنظمات (${orgs.length})</h2>${orgsHtml}</div></div>
      <div class="panel" id="dz-dna"><h2>بصمة الإرث: من حكم أرضها عبر ستة آلاف سنة ${help("dna")}</h2>
        <div class="dna-lab">بالمساحة (من اليمين: 4000 ق.م ← اليوم). اضغط خريطة لتفتحها.</div><div class="dna-big">${dnaCells(c.dna, "a", true)}</div>
        ${c.dna_pop ? `<div class="dna-lab">بثقل العمران (سكان مدنها اليوم) ${help("popweight")}</div><div class="dna-big">${dnaCells(c.dna_pop, "a", true)}</div>` : ""}
        <div class="dna-yrs">${M.years.map((y) => `<span>${y === "modern" ? "اليوم" : String(y).startsWith("-") ? `${-y}ق` : y}</span>`).join("")}</div>
        <div class="ent-list">${entsUsed.map((k) => `<span><i style="--h:${hue(k)}"></i>${esc(ent(k)?.ar ?? k)}</span>`).join("")}</div>
        ${circles ? `<div class="dna-lab">دوائر إرثها المشترك: دول حكم أرضها الكيان نفسه</div><div class="chips">${circles}</div>` : ""}</div>
      <div class="two">
        <div class="panel" id="dz-pos"><h2>الموقع: مصفوفة السيناريوهات <span class="tag-exp">تجريبية</span> ${help("scenario")}</h2>${mini}${why}</div>
        <div class="panel" id="dz-watch"><h2>ما يُراقَب</h2><div class="flags">${flags || `<p class="note">لا إشارة لافتة في بيانات الأطلس.</p>`}</div></div>
        <div class="panel" id="dz-part"><h2>تجارتها منذ 1995</h2><div id="dz-hist"><p class="note">جارٍ التحميل…</p></div><h2 style="margin-top:12px">أكبر شركائها تجارةً (${M.trade_year})</h2><div class="bars">${partners || `<p class="note">لا تجارة مسجّلة.</p>`}</div><p class="note">النسبة من مجموع تجارتها السلعية. اضغط شريكاً لتفتح العلاقة.</p></div>
        <div class="panel" id="dz-vote"><h2>أقرب الدول إليها في تصويت الجمعية العامة ${help("unga")}</h2><div class="chips">${near || `<span class="note">لا تقديرات تصويت.</span>`}</div>
          <p class="note">قراراتُ مجلس الأمن التي تخصها: ${c.unsc} · معاهداتها في سجل ويكي بيانات (جزئي): ${c.treaties}</p></div>
      </div>
      <div class="two" id="dz-sunan">
        <div class="panel"><h2>الفرضيات التي تبني عليها قراءتها</h2>${sunan ? `<ul class="lst">${sunan}</ul><p class="note">سنن ابن خلدون فرضياتٍ تُختبر لا قوانين، وتقديرها العام من شواهدها المؤيدة والمقيِّدة. اضغط سُنّة لترى شواهدها على الخريطة.</p>` : `<p class="note">لا مسار مشروط لهذه الدولة في عقل الأطلس.</p>`}</div>
        <div class="panel"><h2>شواهد موثّقة على أرضها</h2>${claims ? `<ul class="lst">${claims}</ul><p class="note">كل شاهد مطابق لنص مصدره باقتباسه. اضغطه لتفتحه في الخريطة.</p>` : `<p class="note">لا شاهد موثّقاً بموضع على أرضها في مكتبة الأطلس بعد.</p>`}</div>
      </div>`;
    pick($("#dz-with"), { placeholder: "اقرأها مع دولة… اكتب اسمها", label: "اقرأها مع دولة أخرى", onPick: (n) => { if (n && n !== name) openRelations(name, n); } });
    $("#dz-copy").addEventListener("click", async () => {
      const txt = [`${c.ar}: الخلاصة أولاً (الأطلس الشامل)`, ...(f.bluf ?? []), "", `المصدر: ${location.href}`].join("\n");
      try { await navigator.clipboard.writeText(txt); toast("نُسخت الخلاصة مع رابطها"); } catch { toast("تعذّر النسخ: انسخ النص يدوياً"); }
    });
    $("#dz-print").addEventListener("click", () => window.print());
    for (const a of document.querySelectorAll(".secnav a")) a.addEventListener("click", (e) => { e.preventDefault(); document.querySelector(a.getAttribute("href"))?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); });
    window.scrollTo({ top: 0 });
    // تاريخ تجارتها 1995–2024 (صادرات وواردات) يُرسم حين يصل ملف علاقاتها
    getJson(`data/relations/c/${c.id}.json`).then((R) => {
      const h = R.hist, el = document.getElementById("dz-hist");
      if (!h || !el) return;
      const n = h.tx.length, vmax = Math.max(...h.tx, ...h.tm, 1), W = 520, H = 130, T = 10, B2 = 20;
      const X = (i) => W - 8 - (i / (n - 1)) * (W - 16), Y = (v) => T + (1 - v / vmax) * (H - T - B2);
      const path = (s2) => s2.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join("");
      const ticks = [0, Math.floor((n - 1) / 2), n - 1].map((i) => `<text x="${X(i).toFixed(0)}" y="${H - 5}" text-anchor="middle">${h.from + i}</text>`).join("");
      const g = (a, b) => (a > 0 ? `${(b / a).toFixed(1)}×` : "—");
      el.innerHTML = `<svg class="rl-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="تجارة ${esc(c.ar)} السلعية منذ ${h.from}"><path d="${path(h.tx)}" class="rl-la"/><path d="${path(h.tm)}" class="rl-lb"/>${ticks}</svg>
        <div class="rl-legend"><span class="rl-ka"></span>صادراتها<span class="rl-kb"></span>وارداتها<small> · منذ ${h.from}: الصادرات ${g(h.tx[0], h.tx[n - 1])}، والواردات ${g(h.tm[0], h.tm[n - 1])} (بالدولار الجاري، BACI)</small></div>`;
    }).catch(() => {});
  }

  // ---------- المدار ----------
  const ORDER = ["mena", "europe", "africa", "asia", "oceania", "samerica", "namerica"];
  async function orbit(id) {
    id = byId()[id] ? id : "EGY";
    const [name, c] = byId()[id];
    $("#v-orbit").innerHTML = `<h1 class="sec">مدار العلاقات ${help("orbit")}</h1><p class="lead">عالم دولة واحدة: الدولة في المركز، وكل دولة أخرى في مدار بُعدُه عنها بُعدُ تصويتها في الجمعية العامة (الأقرب أشبه بها تصويتاً)، وحجمها بتجارتها معها، ولونها بالإرث المشترك. الاتجاه بالإقليم.</p>
      <div class="orb-wrap"><div class="orb" id="orb"></div><div class="side">
        <div><span class="note">الدولة في المركز</span><div id="orb-c"></div></div>
        <div class="panel"><h2>كيف يُقرأ</h2><p class="note">البعد عن المركز: فرق النقطتين المثاليتين في آخر دورة للجمعية العامة. الحجم: التجارة السلعية بين الدولتين ${D._meta.trade_year}. اللون: عدد خرائط الأطلس التي حكم فيها الكيان نفسه أرضَيهما.</p>
          <div class="scale"><span>لا إرث مشترك</span><i></i><span>إرث عميق</span></div></div>
        <div class="panel" id="orb-top"></div></div></div>`;
    pick($("#orb-c"), { value: name, label: "الدولة في المركز", onPick: (n) => { if (n) location.hash = `#/orbit/${D.countries[n].id}`; } });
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
    svg.addEventListener("click", (e) => {
      const t = e.target.closest("circle.o"); if (!t) return;
      hideTip();
      const x = find(t.dataset.n);
      if (isTouch()) showPeek(x.o.id, `فرق التصويت ${x.d.toFixed(2)} · التجارة ${money(x.t)} · إرث مشترك في ${x.sh} خرائط`, `<button type="button" class="btn" data-rel-pair="${esc(name)}|${esc(x.n)}">العلاقة مع ${esc(c.ar)}</button><a class="btn ghost" href="#/c/${x.o.id}">الملف</a>`);
      else openRelations(name, t.dataset.n);
    });
    const li = (arr, f) => arr.map((x) => `<li><a href="#/rel/${id}-${x.o.id}">${esc(x.o.ar)}<b>${f(x)}</b></a></li>`).join("");
    $("#orb-top").innerHTML = `<div class="card" style="padding:0;border:0;background:none"><h2>الأقرب تصويتاً</h2><ol>${li([...others].sort((a, b) => a.d - b.d).slice(0, 5), (x) => x.d.toFixed(2))}</ol>
      <h2 style="margin-top:12px">الأكبر تجارةً</h2><ol>${li([...others].sort((a, b) => b.t - a.t).slice(0, 5), (x) => money(x.t))}</ol>
      <h2 style="margin-top:12px">الأعمق إرثاً مشتركاً</h2><ol>${li([...others].filter((x) => x.sh).sort((a, b) => b.sh - a.sh).slice(0, 5), (x) => `${x.sh} خرائط`)}</ol></div>`;
  }

  // ---------- جدار الذاكرة ----------
  let wallMode = "area";
  const wallHead = () => `<div class="wy"><span></span><div>${D._meta.years.map((y) => `<span>${y === "modern" ? "اليوم" : String(y).startsWith("-") ? `${-y}ق` : y}</span>`).join("")}</div></div>`;
  const wallRow = (n, c, usePop) => `<div class="wr" data-name="${esc(c.ar)}"><a href="#/c/${c.id}">${esc(c.ar)}</a><div class="dna">${dnaCells(usePop && c.dna_pop ? c.dna_pop : c.dna)}</div></div>`;
  function wall() {
    const M = D._meta;
    const body = Object.entries(M.regions).map(([r, ar]) => {
      const rows = Object.entries(D.countries).filter(([, c]) => c.region === r && (c.pop?.[0] ?? 0) >= 5e5).sort((a, b) => b[1].layers - a[1].layers || a[1].ar.localeCompare(b[1].ar, "ar"));
      return rows.length ? `<h2 class="wh"><i style="background:${rc(r)}"></i>${esc(ar)} <span class="note">(${rows.length})</span></h2>${rows.map(([n, c]) => wallRow(n, c, wallMode === "pop")).join("")}` : "";
    }).join("");
    $("#v-wall").innerHTML = `<h1 class="sec">جدار الذاكرة</h1><p class="lead">من حكم أرض كل دولة في كل خريطة من خرائط الأطلس الأربع عشرة، من 4000 ق.م (يميناً) إلى اليوم. كل لون كيان ثابت في كل الدول، فيرى القارئ امتداد الإمبراطوريات عبر الحدود الحديثة؛ والمخطط شعب أو ثقافة لا دولة، والفارغ لا كيان يبلغ ربع الأرض. الدول التي يبلغ سكانها نصف مليون فأكثر، مرتبة بعدد طبقاتها.</p>
      <div class="filters" id="wm"><button type="button" data-m="area" aria-pressed="${wallMode === "area"}">بالمساحة</button><button type="button" data-m="pop" aria-pressed="${wallMode === "pop"}">بثقل العمران</button></div>
      <div class="wall">${wallHead()}${body}</div>`;
    $("#wm").addEventListener("click", (e) => { const b = e.target.closest("[data-m]"); if (b) { wallMode = b.dataset.m; wall(); } });
  }

  // شريط المعلومة في جدار الذاكرة: من حكم هذه الأرض في هذه الخريطة، بالمرور أو باللمس
  const info = document.createElement("div");
  info.className = "infobar"; info.hidden = true; info.setAttribute("role", "status");
  document.body.append(info);
  const wallInfo = (e) => {
    const cell = e.target.closest(".wall .dna i[data-tip]");
    if (!cell) return;
    info.textContent = `${cell.closest(".wr")?.dataset.name ?? ""} · ${cell.dataset.tip}`;
    info.hidden = false;
    clearTimeout(wallInfo.t); wallInfo.t = setTimeout(() => (info.hidden = true), 3500);
  };
  document.addEventListener("pointerover", wallInfo);
  document.addEventListener("click", wallInfo);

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
      if (a && b) setTitle(`${D.countries[a].ar} و${D.countries[b].ar}: مختبر العلاقة`);
      if (!document.querySelector("#rel:not([hidden])") || document.querySelector("#rel-a")?.value !== a || document.querySelector("#rel-b")?.value !== b) { if (a && b) openRelations(a, b); }
      if (!rendered.size) show("brief");
      return;
    }
    if (h === "#/rel") { setTitle("مختبر العلاقات"); openRelations("Egypt", "Turkey"); if (!rendered.size) show("brief"); return; }
    if ((m = h.match(/^#\/c\/([A-Z0-9]{3})$/))) { show("dossier"); const n = byId()[m[1]]?.[0]; setTitle(n ? `${D.countries[n].ar}: ملف الدولة` : "ملف الدولة"); return dossier(m[1]); }
    if ((m = h.match(/^#\/orbit(?:\/([A-Z0-9]{3}))?$/))) { show("orbit"); const n = byId()[m[1] || "EGY"]?.[0]; setTitle(n ? `${D.countries[n].ar}: مدار العلاقات` : "مدار العلاقات"); return orbit(m[1] || "EGY"); }
    if (h === "#/countries") { show("countries"); setTitle("الدول"); if (!rendered.has("countries")) { countries(); rendered.add("countries"); } return; }
    if (h === "#/wall") { show("wall"); setTitle("جدار الذاكرة"); if (!rendered.has("wall")) { wall(); rendered.add("wall"); } return; }
    show("brief"); setTitle("");
  }
  // عنوان لكل عرض: يظهر في التبويب وفي السجل وعند المشاركة
  function setTitle(t) { document.title = t ? `${t} · الأطلس الشامل` : "الأطلس الشامل: اقرأ العالم"; }
  function show(v) {
    if (v === "brief" && !rendered.has("brief")) { brief(); rendered.add("brief"); }
    for (const s of document.querySelectorAll(".view")) s.hidden = s.id !== `v-${v}`;
    const navKey = v === "dossier" ? "countries" : v;
    for (const a of document.querySelectorAll(".nav [data-v], .tabs [data-v]")) { if (a.dataset.v === navKey) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
    peek.hidden = true;
    const rel = document.getElementById("rel");
    if (rel && !rel.hidden && !location.hash.match(/rel/)) rel.hidden = true, document.body.classList.remove("rel-open");
    hideTip();
  }
  window.addEventListener("hashchange", route);
  ready.then(() => { search(); route(); });
})();
