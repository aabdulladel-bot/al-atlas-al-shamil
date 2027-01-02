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
  const extSpan = "2016–2025"; // مدى الانخراط الخارجي، المدى نفسه في مؤشر النزاع على الأرض
  const scOf = (id) => D._meta.scenarios.find((s) => s.id === id);
  const ent = (k) => D._meta.entities[k];
  const agree = (x, [one, two, few, many]) => (!Number.isInteger(+x) ? `${x} ${one}` : +x === 1 ? one : +x === 2 ? two : +x <= 10 ? `${x} ${few}` : +x % 100 >= 11 || +x % 100 === 0 ? `${x} ${many}` : `${x} ${one}`);
  const fx = (v, d) => v.toFixed(d).replace(/\.0$/, "");
  const big = (n) => (n >= 1e12 ? agree(fx(n / 1e12, 1), ["تريليون", "تريليونا", "تريليونات", "تريليون"]) : n >= 1e9 ? agree(fx(n / 1e9, 1), ["مليار", "مليارا", "مليارات", "مليار"]) : n >= 1e6 ? agree(fx(n / 1e6, n >= 1e7 ? 0 : 1), ["مليون", "مليونا", "ملايين", "مليون"]) : n >= 1e3 ? agree(String(Math.round(n / 1e3)), ["ألف", "ألفا", "آلاف", "ألف"]) : String(Math.round(n)));
  const money = (k) => `${big(k * 1000)} دولار`;
  const sgn = (v, d = 2) => `${v > 0 ? "+" : ""}${v.toFixed(d)}`;
  // عزل اتجاه رقم بإشارة داخل نص عربي (يعمل في الصفحة وفي النص المنسوخ)، فلا تنتقل الإشارة إلى آخره
  const ltr = (t) => `\u2066${t}\u2069`;
  const shapeSvg = (id, r) => SH[id] ? `<svg class="shape" viewBox="0 0 100 100" style="--rc:${rc(r)}" aria-hidden="true"><path d="${SH[id]}"/></svg>` : "";
  const dnaCells = (arr, tagName = "i", link) => D._meta.years.map((y, i) => {
    const k = arr?.[i], e = k && ent(k), cls = !k ? "none" : e?.pol ? "" : "ppl";
    const tip = `${yearText(y)}: ${k ? (e?.ar ?? k) : "لا كيان يبلغ الربع"}`;
    return `<${tagName} class="${cls}" style="--h:${k ? hue(k) : 0}" title="${esc(tip)}" data-tip="${esc(tip)}"${link ? ` href="map.html#t${String(y) === "modern" ? "now" : String(y).startsWith("-") ? `b${-y}` : y}"` : ""}></${tagName}>`;
  }).join("");
  // نتيجة الاختبار على الماضي (analysis/backtest/summary.json): تظهر بجانب المصفوفة أينما عُرضت
  const btNote = () => D._meta.backtest ? `<p class="note bt-note"><b>هل تتنبأ؟</b> ${esc(D._meta.backtest.head)} <a href="#/method">نتيجة اختبارها على الماضي</a></p>` : "";
  const scChip = (c) => { const s = scOf(c.sc); return s ? `<span class="sc-chip"><i style="background:${SC_COLOR[s.id]}"></i>${esc(s.name)}${c.edge?.length ? " · على الحد" : ""}${c.post ? ` <small title="بيانات النزاع في المصفوفة حتى ${D._meta.conflict_end}، ووصلت أعمال قتالية إلى أرضها أو أجوائها في ${c.post}">· بيانات ${D._meta.conflict_end}، قبل قتال ${c.post}</small>` : ""}</span>` : `<span class="sc-chip">بلا موقع على المصفوفة</span>`; };
  const shared = (a, b) => a.dna.reduce((n, k, i) => n + (k && k === b.dna[i] && ent(k)?.pol ? 1 : 0), 0);
  const tip = $("#tip");
  const showTip = (e, html) => { tip.innerHTML = html; tip.hidden = false; const x = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8); tip.style.left = `${x}px`; tip.style.top = `${e.clientY + 14}px`; };
  const hideTip = () => { tip.hidden = true; };
  const sortedNames = () => Object.entries(D.countries).sort((a, b) => a[1].ar.localeCompare(b[1].ar, "ar"));
  // تطبيع البحث: أشكال العرض (ﻣﺼﺮ) إلى حروفها، وحذف التطويل (مصـر) والتشكيل، وتوحيد الهمزات والتاء المربوطة والألف المقصورة
  const norm = (s) => String(s).normalize("NFKC").replace(/\u0640/g, "").replace(/[إأآا]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[ًٌٍَُِّْ]/g, "").toLowerCase().trim();
  const isTouch = () => matchMedia("(hover: none)").matches;

  // منتقي الدولة: خانة تُكتب فيها العربية أو الإنجليزية، وقائمة مقترحات بالأسهم، بدل قوائم من 242 خياراً
  // pick(el, {placeholder, empty, value, onPick}) يملأ el ويعيد {get, set, focus}
  const POPULAR = ["Egypt", "Saudi Arabia", "Turkey", "Indonesia", "Iran", "United Arab Emirates", "United States of America", "China", "Russia", "India"];
  let pickSeq = 0;
  // ترتيب نتائج الاسم: المطابق تماماً، ثم ما يبدأ بالمكتوب، ثم ما يحويه: «الهند» قبل «إقليم المحيط الهندي البريطاني»
  const nameRank = ([n, c], v) => { const a = norm(c.ar), e = n.toLowerCase(); return a === v || e === v ? 0 : a.startsWith(v) || e.startsWith(v) ? 1 : 2; };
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
      const hits = v ? all.filter(([n, c]) => norm(c.ar).includes(v) || n.toLowerCase().includes(v)).sort((a, b) => nameRank(a, v) - nameRank(b, v) || (b[1].pop?.[0] ?? 0) - (a[1].pop?.[0] ?? 0)).map(([n]) => n)
        : POPULAR.filter((n) => D.countries[n]);
      items = (empty && !v ? ["__empty"] : []).concat(hits.slice(0, 12)); idx = 0; draw();
    };
    // من كتب الاسم كاملاً وخرج دون أن يختار من القائمة فقد اختار؛ وما لم يُعرف يُقال ولا يُمحى صامتاً
    const leave = () => {
      const typed = inp.value.trim(), v = norm(typed), hit = v && Object.entries(D.countries).find(([n, c]) => nameRank([n, c], v) === 0)?.[0];
      if (hit && hit !== cur) return choose(hit);
      if (v && !hit) toast(`لم يُعرف «${typed}»: اختر الاسم من القائمة`);
      setVal(cur);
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
    inp.addEventListener("blur", () => setTimeout(() => { if (!el.contains(document.activeElement)) { list.hidden = true; inp.setAttribute("aria-expanded", "false"); leave(); } }, 150));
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
    grade: ["درجة الشاهد", "الحرف لموثوقية المصدر: من A (موثوق تماماً) إلى E (غير موثوق)، وF لما لا يمكن الحكم عليه. والرقم للمعلومة: من 1 (مؤكدة) إلى 5 (غير محتملة)، و6 لما لا يمكن الحكم عليه. «واقعة»: الدرجة لصحة ما يُروى. «نسبة»: الدرجة لصحة أن القول لصاحبه، لا لصحة القول. وضع الدرجات تقييمان مستقلان بالنموذج، لا مختص بشري."],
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
  // شريط «الجديد» في الموجز: أحدث تصحيح موثّق (data/rr/verified.json)، فلا يبقى أكبر تغيّر في السنة مدفوناً في صفحة لا يُعرف طريقها
  function newsStrip() {
    getJson("data/rr/verified.json").then((V) => {
      const x = (V.items || [])[0], el = document.getElementById("news-strip");
      if (!x || !el) return;
      el.innerHTML = `<a class="news-strip" href="#/changes"><b class="k">جديد ${esc(x.date)}</b><span><b>${esc(x.title)}</b>: ${esc(x.text)}</span><span class="more">كل ما تغيّر (${(V.items || []).length}) ←</span></a>`;
    }).catch(() => {});
  }
  function brief() {
    setTimeout(newsStrip, 0);
    const M = D._meta, cnt = M.scenario_counts;
    const regions = Object.entries(M.regions);
    const posts = Object.values(D.countries).filter((c) => c.post).sort((a, b) => a.ar.localeCompare(b.ar, "ar"));
    $("#v-brief").innerHTML = `
      <div class="hero">
        <div class="kick">الأطلس الشامل</div>
        <h1>اقرأ العالم</h1>
        <p>ذاكرة الدول ومصالحها ومآلاتها: ستة آلاف سنة من الخرائط، والتجارة والتصويت والمواثيق اليوم، وكل رقم بمصدره.</p>
        <form class="ask" id="ask"><b>أريد أن أفهم</b>
          <div id="ask-a"></div><span class="ask-w">في علاقتها بـ</span><div id="ask-b"></div>
          <button type="submit">اقرأ</button></form>
        <div class="tries" aria-label="أمثلة جاهزة"><span>جرّب:</span>
          <a href="#/rel/EGY-TUR">مصر وتركيا</a><a href="#/energy">مرصد الطاقة بعد هرمز</a><a href="#/rel/SAU-IDN">السعودية وإندونيسيا</a><a href="#/compare/SAU/EGY,TUR,IDN">قارن: مصر وتركيا وإندونيسيا للسعودية</a><a href="#/c/IRN">ملف إيران</a><a href="#/orbit/SAU">مدار السعودية</a><a href="#/wall">من حكم الشام عبر التاريخ؟</a></div>
        <div id="news-strip"></div>
        <div class="doors">
          <a href="#/countries"><b><i style="background:var(--accent)"></i>الدول</b><span>ملف لكل دولة: موقعها وإرثها وما يُراقَب</span></a>
          <a href="#/rel"><b><i style="background:var(--warm)"></i>العلاقات</b><span>دولتان: التجارة والتصويت والمواثيق والذاكرة</span></a>
          <a href="#/orbit"><b><i style="background:var(--violet)"></i>المدار</b><span>عالم دولة واحدة: من يقترب منها ومن يتاجر معها</span></a>
          <a href="#/wall"><b><i style="background:var(--sky)"></i>جدار الذاكرة</b><span>بصمة كل دولة عبر ستة آلاف سنة</span></a>
        </div>
      </div>
      <h2 class="sec">مصفوفة العالم</h2>
      <p class="lead"><span class="tag-exp">تجريبية</span>كل نقطة دولة من دول اليوم على سؤالين: هل تحفظ الدولة الأمن ${help("security")}، وهل التبادل متصل ${help("exchange")}. الحجم بالسكان، واللون بالإقليم. ${help("scenario")} اضغط دولة لتفتح ملفها.</p>
      ${btNote()}
      <div class="mx-wrap"><div class="mx" id="mx"></div>
        <div><label class="sr" for="mx-q">ابحث عن دولة في المصفوفة</label><input id="mx-q" class="mx-q" type="search" placeholder="أين تقع…؟ اكتب دولة" autocomplete="off"><div class="legend" id="mx-legend">${regions.map(([id, ar]) => `<button type="button" data-r="${id}" aria-pressed="true"><i style="background:${rc(id)}"></i>${esc(ar)}</button>`).join("")}</div>
        <p class="note">${M.scenarios.map((s) => `${esc(s.name)}: ${cnt[s.id] ?? 0}`).join(" · ")}</p>
        ${posts.length ? `<p class="note mx-post"><i></i>الحلقة البرتقالية: ${posts.length} دولة وصلت أعمال قتالية إلى أرضها أو أجوائها بعد ${M.conflict_end}، آخر سنة في بيانات النزاع. موقعها هنا يسبق ذلك القتال: ${posts.map((c) => `<a href="#/c/${c.id}">${esc(c.ar)}</a>`).join("، ")}.</p>` : ""}</div></div>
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
    const val = (v) => (v == null ? "" : ins.unit === "kusd" ? money(v) : Array.isArray(ins.unit) ? window.relationsHelpers.count(v, ["", ...ins.unit]) : `${typeof v === "number" ? (Number.isInteger(v) ? v : v.toFixed(v < 10 ? 2 : 1)) : v}${String(ins.unit).startsWith("٪") ? "" : " "}${ins.unit}`);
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
    const dots = pts.map(([n, c]) => { const r = Math.min(24, 3 + Math.sqrt((c.pop?.[0] ?? 1e5) / 1e6) * 0.75); return `<circle class="d${c.post ? " post" : ""}" data-id="${c.id}" cx="${X(c.ax[1]).toFixed(1)}" cy="${Y(c.ax[0]).toFixed(1)}" r="${r.toFixed(1)}" fill="${rc(c.region)}"/>`; }).join("");
    const labels = pts.filter(([, c]) => (c.pop?.[0] ?? 0) >= 6e7).map(([, c]) => `<text class="lb" x="${X(c.ax[1]).toFixed(1)}" y="${(Y(c.ax[0]) - Math.min(24, 3 + Math.sqrt(c.pop[0] / 1e6) * 0.75) - 3).toFixed(1)}" text-anchor="middle">${esc(c.ar)}</text>`).join("");
    $("#mx").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="مصفوفة السيناريوهات الأربعة ودول اليوم عليها">
      ${quad(W / 2 + 3, 0, q("held", "fragmented"), W * 0.75, 30)}${quad(0, 0, q("held", "connected"), W * 0.25, 30)}
      ${quad(W / 2 + 3, H / 2 + 3, q("eroded", "fragmented"), W * 0.75, H - 34)}${quad(0, H / 2 + 3, q("eroded", "connected"), W * 0.25, H - 34)}
      <line class="ax" x1="${W / 2}" x2="${W / 2}" y1="0" y2="${H}"/><line class="ax" x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}"/>
      <text class="axl" x="${W - 8}" y="${H / 2 - 8}" text-anchor="start" direction="rtl">تبادل متفكك</text><text class="axl" x="8" y="${H / 2 - 8}" text-anchor="end" direction="rtl">تبادل متصل</text>
      ${dots}${labels}</svg>`;
    const svg = $("#mx svg");
    svg.addEventListener("mousemove", (e) => { const t = e.target.closest("circle.d"); if (!t) return hideTip(); const [n, c] = byId()[t.dataset.id]; showTip(e, `<b>${esc(c.ar)}</b><small>${esc(scOf(c.sc)?.name ?? "")} · الأمن ${c.ax[0].toFixed(2)} · التبادل ${c.ax[1].toFixed(2)}${c.post ? `<br>الموقع ببيانات ${D._meta.conflict_end}: لا يرى قتال ${c.post}` : ""}</small>`); });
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
      $("#cg").innerHTML = list.map(([n, c]) => `<a class="tile" href="#/c/${c.id}">${shapeSvg(c.id, c.region)}<b>${esc(c.ar)}</b>${scChip(c)}<div class="dna">${dnaCells(c.dna)}</div><small>${c.pop ? `${big(c.pop[0])} نسمة` : ""}${c.layers ? ` · ${window.relationsHelpers.count(c.layers, ["بلا طبقات", "طبقة واحدة", "طبقتان", "طبقات", "طبقة"])}` : ""}</small></a>`).join("") || `<p class="lead">لا دولة بهذا الاسم.</p>`;
    };
    draw();
    $("#cf").addEventListener("click", (e) => { const b = e.target.closest("[data-r]"); if (!b) return; regionFilter = b.dataset.r; for (const x of $("#cf").querySelectorAll("[data-r]")) x.setAttribute("aria-pressed", String(x === b)); draw(); });
    $("#cf-q").addEventListener("input", (e) => { textFilter = e.target.value; draw(); });
  }

  // ---------- الاقتصاد الخارجي والجاليات (البنك الدولي WDI، ورصيد المهاجرين الدولي للأمم المتحدة) ----------
  const usd = (v) => (v == null ? "—" : `${v < 0 ? "−" : ""}${big(Math.abs(v))} دولار`);
const cnt = (n, f) => window.relationsHelpers.count(n, f);
    const ppl = (n) => { if (n >= 1e6) return `${(n / 1e6).toFixed(1)} مليون`; if (n < 1e3) return `${n}`; const k = Math.round(n / 1e3); return k === 1 ? "ألف" : k === 2 ? "ألفان" : k <= 10 ? `${k} آلاف` : `${k} ألفاً`; };
  const energyTxt = (v) => (v == null ? "—" : v < 0 ? `مصدّرة صافية: إنتاجها يفوق استهلاكها بـ${Math.round(-v)}٪` : `تستورد ${Math.round(v)}٪ من طاقتها`);
  function econPanel(c, f) {
    const E = f.econ || {}, P = c.pct || {};
    const yr = (k) => (E[k] ? (E[k].length === 3 ? `متوسط ${E[k][1]}–${E[k][2]}` : `${E[k][1]}`) : "");
    const ctx = (k) => (P[k] == null ? "" : `<em>أعلى من ${Math.round(P[k] * 100)}٪ من الدول</em>`);
    const cells = [
      E.fdi_in && ["الاستثمار الأجنبي الوارد", usd(E.fdi_in[0]), `صافي سنوي، ${yr("fdi_in")}`, ctx("fdi_in")],
      E.fdi_out && ["استثمارها في الخارج", usd(E.fdi_out[0]), `صافي سنوي، ${yr("fdi_out")}`, ""],
      E.remit_in && ["التحويلات المستلمة", usd(E.remit_in[0]), `${yr("remit_in")}${E.remit_gdp ? ` · ${E.remit_gdp[0]}٪ من الناتج` : ""}`, ""],
      E.remit_out && ["التحويلات المدفوعة", usd(E.remit_out[0]), yr("remit_out"), ""],
      E.svc_x && ["صادرات الخدمات", usd(E.svc_x[0]), `${yr("svc_x")}${E.svc_m ? ` · الواردات ${usd(E.svc_m[0])}` : ""}`, ctx("svc_x")],
      E.tourism && ["إيرادات السفر", usd(E.tourism[0]), `إنفاق الزوار فيها، بلا تذاكر النقل الدولي، ${yr("tourism")}`, ctx("tourism")],
      E.energy_imp && ["الطاقة", energyTxt(E.energy_imp[0]), `صافي الواردات من الاستهلاك، ${yr("energy_imp")}`, ""],
      E.fuel_x && ["الوقود من صادراتها السلعية", `${Math.round(E.fuel_x[0])}٪`, yr("fuel_x"), ""],
      (E.oil_rent || E.gas_rent) && ["ريع النفط والغاز", `${((E.oil_rent?.[0] || 0) + (E.gas_rent?.[0] || 0)).toFixed(1)}٪ من الناتج`, `${E.oil_rent ? `النفط ${E.oil_rent[0]}٪` : ""}${E.oil_rent && E.gas_rent ? " · " : ""}${E.gas_rent ? `الغاز ${E.gas_rent[0]}٪` : ""}، ${yr(E.oil_rent ? "oil_rent" : "gas_rent")}`, ""],
      E.elec && E.elec[0] < 99.5 && ["الحصول على الكهرباء", `${Math.round(E.elec[0])}٪ من السكان`, yr("elec"), ""],
      E.renew && ["الطاقة المتجددة", `${Math.round(E.renew[0])}٪ من الاستهلاك`, yr("renew"), ""],
      E.oda && E.oda[0] > 0 && ["المساعدات الإنمائية المستلمة", usd(E.oda[0]), `${yr("oda")}، بأسعار ${E.oda_ctx.base}${E.oda_ctx.prev?.[0] > 0 ? ` · كانت ${usd(E.oda_ctx.prev[0])} في ${E.oda_ctx.prev[1]}` : ""}`, ""],
      E.migrants && ["المهاجرون المقيمون فيها", ppl(E.migrants[0]), `${yr("migrants")}${c.pop ? ` · ${((E.migrants[0] / c.pop[0]) * 100).toFixed(1)}٪ من السكان` : ""}`, ""],
    ].filter(Boolean);
    const chipsOf = (m) => Object.entries(m || {}).slice(0, 8).map(([id, [, n]]) => byId()[id] ? `<a class="chip" href="#/rel/${c.id}-${id}">${esc(arOf(id))} <small>${ppl(n)}</small></a>` : "").join("");
    const inn = chipsOf(f.mig_in), out = chipsOf(f.mig_out);
    if (!cells.length && !inn && !out) return "";
    return `<div class="panel" id="dz-econ"><h2>الاقتصاد الخارجي والجاليات</h2>
      ${cells.length ? `<div class="ec-grid">${cells.map(([k, v, s2, cx]) => `<div class="ec"><span>${k}</span><b>${v}</b><small>${s2}</small>${cx}</div>`).join("")}</div>` : ""}
      <div class="two ec-mig"><div>${inn ? `<div class="dna-lab">أكبر الجاليات فيها (مواليد دول أخرى، 2024)</div><div class="chips">${inn}</div>` : `<p class="note">لا جاليات مسجّلة فوق 500 شخص.</p>`}</div>
        <div>${out ? `<div class="dna-lab">أين يقيم مواليدها في الخارج (2024)</div><div class="chips">${out}</div>` : `<p class="note">لا مواليد لها مسجّلين في الخارج فوق 500 شخص.</p>`}</div></div>
      <p class="note">البنك الدولي، مؤشرات التنمية العالمية (CC BY 4.0)، آخر سنة منشورة لكل مؤشر، والاستثمار المباشر متوسط خمس سنوات لتقلّبه. والمساعدات من منظمة التعاون الاقتصادي والتنمية (OECD، DAC2A) بمعالجة <a href="https://ourworldindata.org/grapher/foreign-aid-received-net" target="_blank" rel="noopener">Our World in Data</a>، بالدولار الثابت. والجاليات من رصيد المهاجرين الدولي 2024 (الأمم المتحدة، CC BY 3.0 IGO): المقيمون المولودون في بلد آخر، لا الجنسية. اضغط دولة لتفتح العلاقة.</p></div>`;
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
      g && [`نمو دخل الفرد`, `${sgn(g[1])}٪`, `حقيقي، سنوياً ${g[2]}–${g[3]} (Maddison)`, "gdppc"],
      [`التجارة السلعية ${M.trade_year}`, money(c.trade), `صادرات وواردات (BACI)`, "trade"],
      c.unga != null && [`موقعها في الجمعية العامة ${help("unga")}`, `<bdi dir="ltr">${c.unga.toFixed(2)}</bdi>`, `الأعلى أقرب إلى مواقف الغرب`, "unga"],
    ].filter(Boolean).map(([k, v, s2, key]) => `<div class="num"><span>${k}</span><b>${v}</b><small>${s2}</small>${ctx(key)}</div>`).join("");
    // أحداثها المفصلية مع كل الدول وفي داخلها، الأحدث أولاً (من scripts/config/pair_events.json باقتباس مطابق)
    const KIND = { war: "قتال", truce: "هدنة أو اتفاق", diplomacy: "علاقات", economy: "اقتصاد", politics: "سياسة", humanitarian: "أزمة إنسانية" };
    const evLi = ([d, withs, ar, src, kind, , more, note]) => `<li><b>${esc(d)}</b> <span class="ev-k ${esc(kind)}">${esc(KIND[kind] ?? "")}</span> ${esc(ar)} <small>${withs.map((o) => byId()[o] ? `<a href="#/rel/${c.id}-${o}">علاقتها ب${esc(arOf(o))}</a>` : "").filter(Boolean).map((x) => `${x} · `).join("")}${window.relationsHelpers.evRefs(src, more, note)}</small></li>`;
    const evs = f.events ?? [];
    // دولة فيها نزاع مسجّل بالأرقام وبلا أحداث مسجّلة: يُقال ما تقوله البيانات بدل الصمت
    const armedLine = (f) => {
      const p = f.why?.u_state?.find((x) => x.id === "armed"), facts = (p?.facts ?? []).filter(([, v]) => v);
      return p && p.score != null && p.score < 0.5 && facts.length ? ` وبيانات النزاع (UCDP) تسجّل على أرضها: ${facts.map(([k, v]) => `${esc(k)}: ${Number(v).toLocaleString("en-US")}`).join("، ")}.` : "";
    };
    const eventsHtml = evs.length ? `<div class="panel" id="dz-events"><h2>أحداث مفصلية</h2><ul class="rl-ev">${evs.slice(0, 5).map(evLi).join("")}</ul>${evs.length > 5 ? `<details class="more"><summary>الأقدم (${evs.length - 5})</summary><ul class="rl-ev">${evs.slice(5).map(evLi).join("")}</ul></details>` : ""}<p class="note">وقائع موثّقة باقتباس مطابق من مصدرها، وليست سجلاً شاملاً. ولكل واقعة مصدر أول، ومصدر ثانٍ مستقل حيث يُذكر بجانبه، وتحت الواقعة تحفظها إن نفاها طرف أو اختلفت فيها المصادر. وليس على الوقائع درجات كدرجات الشواهد.</p></div>`
      : `<div class="panel" id="dz-events"><h2>أحداث مفصلية</h2><p><b>لم نسجّل أحداثاً لهذه الدولة بعد.</b> سجل الأحداث يغطي دولاً قليلة، وغيابها هنا لا يعني أنه لم يحدث شيء.${armedLine(f)}</p></div>`;
    const entsUsed = [...new Set([...(c.dna || []), ...(c.dna_pop || [])].filter(Boolean))];
    const why = f.why ? `<div class="why">${["u_state", "u_exchange"].map((a) => `<div><b>${a === "u_state" ? "الدولة تحفظ الأمن" : "التبادل متصل"}: ${c.ax[a === "u_state" ? 0 : 1] == null ? "—" : c.ax[a === "u_state" ? 0 : 1].toFixed(2)}</b>${f.why[a].map((part) => `<small>${esc(part.ar)} ${part.score == null ? "—" : part.score.toFixed(2)}: ${part.facts.map(([k, v]) => `${esc(k)} ${v == null ? "غير منشور" : Number(v).toLocaleString("en-US", { maximumFractionDigits: 1 })}`).join(" · ")}</small>`).join("")}</div>`).join("")}</div>` : "";
    const quadCls = (ps, pe) => (sc && sc.poles.u_state === ps && sc.poles.u_exchange === pe ? "cur" : "");
    const S = M.scenarios, qn = (ps, pe) => esc(S.find((s) => s.poles.u_state === ps && s.poles.u_exchange === pe)?.name ?? "");
    const mini = c.ax[0] != null ? `<div class="mini-mx"><div class="${quadCls("held", "fragmented")}">${qn("held", "fragmented")}</div><div class="${quadCls("held", "connected")}">${qn("held", "connected")}</div><div class="${quadCls("eroded", "fragmented")}">${qn("eroded", "fragmented")}</div><div class="${quadCls("eroded", "connected")}">${qn("eroded", "connected")}</div><i style="inset-inline-start:${(c.ax[1] * 100).toFixed(1)}%;bottom:${(c.ax[0] * 100).toFixed(1)}%"></i></div>` : `<p class="note">أحد المحورين بلا قياس لهذه الدولة.</p>`;
    const ext = (f.ext ?? []).filter((x) => x[1] !== "m"), mis = (f.ext ?? []).filter((x) => x[1] === "m");
    const flags = [
      c.move && `<div class="flag t">أقرب ما يغيّر موقعها: ${c.move.axis === "u_state" ? "محور الدولة" : "محور التبادل"}، على بعد ${c.move.dist.toFixed(2)} من الحد، وأضعف مكوّناته ${esc(c.move.part_ar)} (${c.move.part_score.toFixed(2)}).</div>`,
      ...(f.warn || []).map((w) => `<div class="flag r">إشارة إنذار مميّزة إحصائياً: ${w.dir > 0 ? "ارتفاع" : "تراجع"} ${esc(w.node)} سبق ${Math.round(w.rate * 100)}٪ من الانهيارات الكبرى، مقابل ${Math.round(w.base * 100)}٪ من كل النوافذ.</div>`),
      ext.length && `<div class="flag r">منخرطة عسكرياً خارج أرضها (${extSpan}): ${[["p", "طرفٌ مباشر في"], ["s", "تقاتل قواتها مع أحد الطرفين في"]].map(([r, lab]) => { const g = ext.filter((e) => e[1] === r).slice(0, 4); return g.length ? `${lab} ${g.map(([id, , y0, y1]) => `${esc(arOf(id))} (${y0 === y1 ? y0 : `${y0}–${y1}`})`).join("، ")}` : ""; }).filter(Boolean).join("؛ و")}${ext.length > 8 ? `، وغيرها` : ""}. المصدر: برنامج أوبسالا لبيانات النزاعات (UCDP)، وقد يدخل فيه بعض قوات حفظ السلام. ومحور «الأمن» في المصفوفة يقيس النزاع على أرضها وحدها.</div>`,
      mis.length && `<div class="flag">ضمن قوة متعددة الجنسيات كبيرة، أغلبها بعثات حفظ سلام أممية: ${mis.map(([id, , y0, y1]) => `${esc(arOf(id))} (${y0 === y1 ? y0 : `${y0}–${y1}`})`).join("، ")}.</div>`,
      c.knots.length && `<div class="flag">تحوز اليوم من العُقد: ${c.knots.map(([, ar]) => esc(ar)).join("، ")}.</div>`,
      f.last_collapse && `<div class="flag">آخر انهيار على أرضها: ${esc(f.last_collapse.ar || f.last_collapse.name)} (${esc(yearText(f.last_collapse.from))} ← ${esc(yearText(f.last_collapse.to))})${f.last_collapse.refill ? "" : "، ولم يجمع كيانٌ واحد نصف أرضه في خريطة لاحقة"}.</div>`,
    ].filter(Boolean).join("");
    // سطر المفاتيح تحت الاسم: ثلاثة أرقام ملموسة قبل أي أداة، فيعرف القارئ في ثانية لماذا يقرأ
    const keyLine = `<p class="dz-key">${[c.pop && `<span><b>${big(c.pop[0])}</b> نسمة</span>`, c.trade && `<span>تجارتها <b>${money(c.trade)}</b></span>`, c.partners[0] && `<span>أكبر شركائها <b>${esc(arOf(c.partners[0][0]))}</b> (${(c.partners[0][1] * 100).toFixed(0)}٪)</span>`].filter(Boolean).join("")}</p>`;
    const maxShare = Math.max(...c.partners.map((x) => x[1]), 0.01);
    const partners = c.partners.map(([pid, sh]) => `<div class="bar"><a href="#/rel/${c.id}-${pid}">${esc(arOf(pid))}</a><div><i style="width:${((sh / maxShare) * 100).toFixed(0)}%"></i></div><b>${(sh * 100).toFixed(1)}٪</b></div>`).join("");
    const near = c.near.map(([pid, d]) => `<a class="chip" href="#/rel/${c.id}-${pid}">${esc(arOf(pid))} <small>${d.toFixed(2)}</small></a>`).join("");
    const G = f.gov || {}, gl = (k) => (G[k] || []).join("، ");
    // ختم الثقة على الأرقام السياسية الحساسة: القارئ يعرف أيّها تحقّقنا منه وأيّها من سجلٍّ قد يتأخر
    const seal = (k) => {
      if (k !== "head_of_state" && k !== "head_of_government") return "";
      const fx = f.gov_fix?.[k], sl = f.gov_seal;
      if (fx && !sl?.miss?.includes(k)) return ` <small class="seal fix" title="${esc(fx.why)}">✓ صحّحناه بمرجع${fx.since ? ` (منذ ${esc(fx.since)})` : fx.verified ? ` (${esc(fx.verified)})` : ""} · <a href="${esc(fx.ref)}" target="_blank" rel="noopener">المرجع</a></small>`;
      if (sl && sl.miss?.includes(k)) return ` <small class="seal bad">⚠ يخالف المصدر (${esc(sl.checked)}): سجل ويكي بيانات متأخر على الأرجح · <a href="${esc(sl.url)}" target="_blank" rel="noopener">المقالة</a></small>`;
      if (sl?.seen?.includes(k)) return ` <small class="seal ok">✓ تحقّقنا منه ${esc(sl.checked)} · <a href="${esc(sl.url)}" target="_blank" rel="noopener">المصدر</a></small>`;
      return ` <small class="seal none">بلا تحقق</small>`;
    };
    const gov = Object.keys(G).length ? `<dl class="gov">${[["شكل الحكم", "government"], ["رئيس الدولة", "head_of_state"], ["رئيس الحكومة", "head_of_government"], ["العاصمة", "capital"], ["اللغات الرسمية", "official_language"], ["العملة", "currency"]].filter(([, k]) => G[k]).map(([t, k]) => `<dt>${t}</dt><dd>${esc(gl(k))}${seal(k)}</dd>`).join("")}</dl><p class="note">من ويكي بيانات كما في ${esc(M.profile_date)}. وبجانب رأس الدولة ورأس الحكومة ختمُ ثقة: «تحقّقنا منه» إن طابق صاحبَ المنصب نفسه في صندوق معلومات مقالة الدولة في ويكيبيديا، و«صحّحناه» إن تأخر السجل فصُحّح بمرجع، و«يخالف المصدر» إن خالفها ولم يُصحَّح بعد، و«بلا تحقق» إن لم يُقارَن.</p>` : `<p class="note">لا ملامح في ويكي بيانات لهذا الإقليم.</p>`;
    const orgs = (f.orgs || []).map(([q, ...o]) => [q, o]).sort((a, b) => a[1][2] - b[1][2]);
    const sel = orgs.filter(([, o]) => o[2] <= 60 && !o[3] && !o[5]), wide = orgs.filter(([, o]) => (o[2] > 60 || o[3]) && !o[5]), open = orgs.filter(([, o]) => o[5]);
    const orgChip = ([q, o]) => `<${o[2] >= 3 ? `a href="#/bloc/${q}"` : "span"} class="chip" title="${esc(o[1])} · ${o[2]} دولة عضواً في السجل${o[3] ? "، والعضوية الفعلية أوسع" : ""}">${esc(o[0])} <small>${o[2]}${o[3] ? "+" : ""}</small>${o[5] ? ` <small class="open-m">غير محسومة</small>` : ""}${o[6] ? ` <small class="seal-tick" title="قائمة أعضائه مطابقة لمصدر موثّق (${esc(o[6])})">✓</small>` : ""}</${o[2] >= 3 ? "a" : "span"}>`;
    const orgsHtml = orgs.length ? `${sel.length ? `<div class="dna-lab">تكتلات انتقائية (60 عضواً فأقل): الأدل على اصطفافها</div><div class="chips">${sel.map(orgChip).join("")}</div>` : ""}${wide.length ? `<details class="more"><summary>منظمات عامة (${wide.length})</summary><div class="chips">${wide.map(orgChip).join("")}</div></details>` : ""}${open.length ? `<div class="dna-lab">عضوية غير محسومة رسمياً</div><div class="chips">${open.map(orgChip).join("")}</div><p class="note">${open.map(([q, o]) => `${esc(o[5])}${f.orgs_open?.[q]?.ref ? ` (<a href="${esc(f.orgs_open[q].ref)}" target="_blank" rel="noopener">المرجع</a>${f.orgs_open[q].verified ? `، تحقّقنا منه ${esc(f.orgs_open[q].verified)}` : ""})` : ""}.`).join(" ")}</p>` : ""}<p class="note">العدد بجانب كل منظمة: أعضاؤها في سجل ويكي بيانات. وعلامة «+»: منظمة عضويتها الفعلية أوسع من سجلها (منظومة الأمم المتحدة وأمثالها)، فلا تُعدّ انتقائية.</p>` : `<p class="note">لا عضويات مسجّلة.</p>`;
    const sunan = (f.sunan || []).map(([, nm, lk, hyp, slug]) => `<li><a href="map.html#s${slug}">${esc(nm)}</a>${lk ? ` <span class="sc-chip">${esc(lk)}</span>` : ""}<p class="note">${esc(hyp)}</p></li>`).join("");
    const claimLi = (f.claims || []).map(([cid, st, era, by, place, basis, g]) => `<li><a href="map.html#c${cid}">${esc(st)}</a><p class="note">${["", "إقليم: ", "موضوع النص: "][basis ?? 0]}${esc(place)} · الحقبة ${era} · ${esc(by)}</p>${window.claimGradeHtml(g, D._meta.grade_scale)}</li>`);
    // حتى ثمانية شواهد تظهر كلها، وما زاد فستة ظاهرة والبقية خلف سطر يذكر عددها: لا يُحجب شاهد بلا تنبيه
    const shown = claimLi.length > 8 ? 6 : claimLi.length;
    const claims = claimLi.slice(0, shown).join("");
    const weakHidden = (f.claims || []).slice(shown).filter((x) => /[45]$/.test(x[6]?.[0] ?? "")).length;
    const moreClaims = claimLi.length > shown ? `<details class="more"><summary>بقية الشواهد: ${claimLi.length - shown}${weakHidden ? `، ${weakHidden === 1 ? "منها واحد مشكوك فيه" : weakHidden === 2 ? "منها اثنان مشكوك فيهما" : `منها ${weakHidden} مشكوك فيها`}` : ""}</summary><ul class="lst">${claimLi.slice(shown).join("")}</ul></details>` : "";
    const circles = c.circles.map((n) => D.countries[n] ? `<a class="chip" href="#/c/${D.countries[n].id}">${esc(D.countries[n].ar)}</a>` : "").join("");
    $("#v-dossier").innerHTML = `
      <nav class="crumbs" aria-label="المسار"><a href="#/">الموجز</a><span>›</span><a href="#/countries">الدول</a><span>›</span><b>${esc(c.ar)}</b></nav>
      <div class="dz-hero">${shapeSvg(c.id, c.region)}<div>
        <h1>${esc(c.ar)}</h1>
        <div class="dz-meta"><span class="sc-chip"><i style="background:${rc(c.region)}"></i>${esc(M.regions[c.region] ?? "")}</span>${scChip(c)}${c.sc ? `<span class="tag-exp" title="رتبة بين دول اليوم على مصفوفة تجريبية، لا مستوى مطلق">تجريبية</span>` : ""}<span class="sc-chip">${cnt(c.layers, ["لا طبقات حكم", "طبقة حكم واحدة", "طبقتا حكم", "طبقات حكم", "طبقة حكم"])} عبر الخرائط</span></div>
        ${keyLine}
        <div class="dz-acts"><div id="dz-with" class="dz-with"></div>
          <a class="btn ghost" href="#/orbit/${c.id}">مدار علاقاتها</a><a class="btn ghost" href="#/compare/${c.id}/${c.partners.slice(0, 3).map(([pid]) => pid).join(",")}">قارن شركاءها</a><a class="btn ghost" href="map.html#c-${c.id}">على الخريطة</a>
          <button type="button" class="btn ghost" id="dz-copy">انسخ الخلاصة</button><button type="button" class="btn ghost" id="dz-print">اطبع الملف</button></div></div></div>
      <nav class="secnav" aria-label="أقسام الملف"><a href="#dz-bluf">الخلاصة</a><a href="#dz-events">الأحداث</a><a href="#dz-nums">الأرقام</a><a href="#dz-gov">النظام</a><a href="#dz-orgs">التكتلات</a><a href="#dz-dna">الإرث</a><a href="#dz-pos">الموقع</a><a href="#dz-watch">ما يُراقَب</a><a href="#dz-part">الشركاء</a><a href="#dz-vote">التصويت</a><a href="#dz-econ">الاقتصاد والطاقة والجاليات</a><a href="#dz-sunan">الفرضيات والشواهد</a></nav>
      ${f.bluf ? `<div class="bluf" id="dz-bluf"><span class="k">الخلاصة أولاً</span>${f.bluf.map((l) => `<p>${esc(l)}</p>`).join("")}</div>` : ""}
      ${eventsHtml}
      <div class="nums" id="dz-nums">${nums}</div>
      <div class="two"><div class="panel" id="dz-gov"><h2>النظام السياسي</h2>${gov}</div>
        <div class="panel" id="dz-orgs"><h2>التكتلات والمنظمات (${orgs.length})</h2>${orgsHtml}</div></div>
      <div class="panel" id="dz-dna"><h2>بصمة الإرث: من حكم أرضها عبر ستة آلاف سنة ${help("dna")}</h2>
        <div class="dna-lab">بالمساحة (من اليمين: 4000 ق.م ← اليوم). اضغط خريطة لتفتحها.</div><div class="dna-big">${dnaCells(c.dna, "a", true)}</div>
        ${c.dna_pop ? `<div class="dna-lab">بثقل العمران (سكان مدنها اليوم) ${help("popweight")}</div><div class="dna-big">${dnaCells(c.dna_pop, "a", true)}</div>` : ""}
        <div class="dna-yrs">${M.years.map((y) => `<span>${y === "modern" ? "اليوم" : String(y).startsWith("-") ? `${-y}ق` : y}</span>`).join("")}</div>
        ${c.dna.some((k) => !k) ? `<p class="note">الخانة الفارغة: لا كيان مسمّى في مصدر الحدود يغطي ربع أرضها (أو موضع عمرانها) في تلك السنة. قد يكون نقصاً في الخريطة، لا خلوّاً من الحكم.</p>` : ""}
        <div class="ent-list">${entsUsed.map((k) => `<span><i style="--h:${hue(k)}"></i>${esc(ent(k)?.ar ?? k)}</span>`).join("")}</div>
        ${circles ? `<div class="dna-lab">دوائر إرثها المشترك: دول حكم أرضها الكيان نفسه</div><div class="chips">${circles}</div>` : ""}</div>
      <div class="two">
        <div class="panel" id="dz-pos"><h2>الموقع: مصفوفة السيناريوهات <span class="tag-exp">تجريبية</span> ${help("scenario")}</h2>${c.post ? `<div class="flag r">موقعها هنا ببيانات نزاع تنتهي في ${M.conflict_end}، ووصلت أعمال قتالية إلى أرضها أو أجوائها في ${c.post}. فلا يُقرأ وصفاً لحالها اليوم.</div>` : ""}${mini}${why}${btNote()}</div>
        <div class="panel" id="dz-watch"><h2>ما يُراقَب</h2><div class="flags">${flags || `<p class="note">لا إشارة لافتة في بيانات الأطلس.</p>`}</div></div>
        <div class="panel" id="dz-part"><h2>تجارتها منذ 1995</h2><div id="dz-hist"><p class="note">جارٍ التحميل…</p></div><h2 style="margin-top:12px">أكبر شركائها تجارةً (${M.trade_year})</h2><div class="bars">${partners || `<p class="note">لا تجارة مسجّلة.</p>`}</div><p class="note">النسبة من مجموع تجارتها السلعية. اضغط شريكاً لتفتح العلاقة.</p></div>
        <div class="panel" id="dz-vote"><h2>أقرب الدول ذات الوزن إليها في تصويت الجمعية العامة ${help("unga")}</h2><div class="chips">${near || `<span class="note">لا تقديرات تصويت.</span>`}</div>
          <p class="note">قراراتُ مجلس الأمن التي تخصها: ${c.unsc} · معاهداتها في سجل ويكي بيانات (جزئي): ${c.treaties}</p></div>
      </div>
      ${econPanel(c, f)}
      <div class="two" id="dz-sunan">
        <div class="panel"><h2>الفرضيات التي تبني عليها قراءتها</h2>${sunan ? `<ul class="lst">${sunan}</ul><p class="note">سنن ابن خلدون فرضياتٍ تُختبر لا قوانين، وتقديرها العام من شواهدها المؤيدة والمقيِّدة. اضغط سُنّة لترى شواهدها على الخريطة.</p>` : `<p class="note">لا مسار مشروط لهذه الدولة في عقل الأطلس.</p>`}</div>
        <div class="panel"><h2>شواهد موثّقة على أرضها ${help("grade")}</h2>${claims ? `<ul class="lst">${claims}</ul>${moreClaims}<p class="note">كل شاهد مطابق لنص مصدره باقتباسه، والمطابقة لا تعني صحة الخبر، فانظر درجته. والدرجات وضعها نموذج ذكاء اصطناعي بتقييمين مستقلين، لا مؤرخ. اضغطه لتفتحه في الخريطة.${(f.claims || []).some((x) => x[5]) ? " «إقليم»: النص يسمّي بلداً أو ناحية لا موضعاً بعينه. «موضوع النص»: النص لا يسمّي المكان، ونعرفه من مصدره. ومطابقة الأقاليم القديمة لدول اليوم تقريبية." : ""}</p>${(f.claim_notes || []).length ? `<details class="more"><summary>كيف نسبنا هذه الشواهد إلى ${esc(c.ar)}؟</summary><ul class="lst">${f.claim_notes.map(([k, w]) => `<li><b>${esc(k)}</b><p class="note">${esc(w)}</p></li>`).join("")}</ul></details>` : ""}` : `<p class="note">لا شاهد موثّقاً عن أرضها في مكتبة الأطلس بعد.</p>`}</div>
      </div>`;
    changesReady().then((C) => {
      const mine = (C.runs || []).slice(0, 3).flatMap((r) => r.items.filter((it) => it.id === c.id).map((it) => [r.date, it]));
      const box = $("#dz-watch .flags");
      if (!mine.length || !box) return;
      box.insertAdjacentHTML("afterbegin", mine.map(([d, it]) => `<div class="flag t">${esc(it.text)} <a href="#/changes">(تحديث ${esc(d)})</a></div>`).join(""));
      box.querySelector(".note")?.remove();
    }).catch(() => {});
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
      if (!el) return;
      if (!h || !h.tx?.length) { el.innerHTML = `<p class="note">لا سلسلة تجارة مسجّلة لها في BACI.</p>`; return; }
      const n = h.tx.length, vmax = Math.max(...h.tx, ...h.tm, 1), W = 520, H = 130, T = 10, B2 = 20;
      const X = (i) => W - 8 - (i / (n - 1)) * (W - 16), Y = (v) => T + (1 - v / vmax) * (H - T - B2);
      const path = (s2) => s2.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join("");
      const ticks = [0, Math.floor((n - 1) / 2), n - 1].map((i) => `<text x="${X(i).toFixed(0)}" y="${H - 5}" text-anchor="middle">${h.from + i}</text>`).join("");
      const g = (a, b) => (a > 0 ? `${(b / a).toFixed(1)} مرة` : "—"); // «مرة» لا «×»: الرمز ينقلب اتجاهه في السطر العربي
      el.innerHTML = `<svg class="rl-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="تجارة ${esc(c.ar)} السلعية منذ ${h.from}"><path d="${path(h.tx)}" class="rl-la"/><path d="${path(h.tm)}" class="rl-lb"/>${ticks}</svg>
        <div class="rl-legend"><span class="rl-ka"></span>صادراتها<span class="rl-kb"></span>وارداتها<small> · منذ ${h.from}: الصادرات ${g(h.tx[0], h.tx[n - 1])}، والواردات ${g(h.tm[0], h.tm[n - 1])} (بالدولار الجاري، BACI)</small></div>`;
    }).catch(() => { const el = document.getElementById("dz-hist"); if (el) el.innerHTML = `<p class="note">تعذّر تحميل سلسلة تجارتها. أعد تحميل الصفحة.</p>`; });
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
    if (c.unga == null) {
      $("#orb").innerHTML = `<p class="lead" style="padding:20px">لا تقديرات تصويت لـ${esc(c.ar)} في الجمعية العامة، والمدار يرتّب الدول بفرق التصويت عنها.</p>`;
      $("#orb-top").innerHTML = `<p class="note">ليست عضواً مصوّتاً في الجمعية العامة. شركاؤها التجاريون وإرثها في <a href="#/c/${id}">ملفها</a>.</p>`;
      return;
    }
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
      if (isTouch()) showPeek(x.o.id, `فرق التصويت ${x.d.toFixed(2)} · التجارة ${money(x.t)} · إرث مشترك في ${cnt(x.sh, ["لا خريطة", "خريطة واحدة", "خريطتين", "خرائط", "خريطة"])}`, `<button type="button" class="btn" data-rel-pair="${esc(name)}|${esc(x.n)}">العلاقة مع ${esc(c.ar)}</button><a class="btn ghost" href="#/c/${x.o.id}">الملف</a>`);
      else openRelations(name, t.dataset.n);
    });
    const li = (arr, f) => arr.map((x) => `<li><a href="#/rel/${id}-${x.o.id}">${esc(x.o.ar)}<b>${f(x)}</b></a></li>`).join("");
    $("#orb-top").innerHTML = `<div class="card" style="padding:0;border:0;background:none"><h2>الأقرب تصويتاً</h2><ol>${li([...others].sort((a, b) => a.d - b.d).slice(0, 5), (x) => x.d.toFixed(2))}</ol>
      <h2 style="margin-top:12px">الأكبر تجارةً</h2><ol>${li([...others].sort((a, b) => b.t - a.t).slice(0, 5), (x) => money(x.t))}</ol>
      <h2 style="margin-top:12px">الأعمق إرثاً مشتركاً</h2><ol>${li([...others].filter((x) => x.sh).sort((a, b) => b.sh - a.sh).slice(0, 5), (x) => cnt(x.sh, ["", "خريطة واحدة", "خريطتان", "خرائط", "خريطة"]))}</ol></div>`;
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
    let items = [], idx = -1;
    const draw = () => { res.innerHTML = items.map((it, i) => `<button type="button" role="option" data-i="${i}" class="${i === idx ? "on" : ""}">${esc(it.t)}<small>${esc(it.s)}</small></button>`).join(""); res.hidden = !items.length; q.setAttribute("aria-expanded", String(!res.hidden)); };
    const go = (it) => { res.hidden = true; q.value = ""; q.blur(); if (it.rel) openRelations(it.rel[0], it.rel[1]); else if (it.h.startsWith("map.html")) location.href = it.h; else location.hash = it.h; };
    let BLS = null;
    q.addEventListener("focus", () => { blocsReady().then((b) => (BLS = b)).catch(() => {}); }, { once: true });
    q.addEventListener("input", () => {
      const v = norm(q.value);
      if (v.length < 2) { items = []; return draw(); }
      const all = Object.entries(D.countries);
      const hits = all.filter(([n, c]) => norm(c.ar).includes(v) || n.toLowerCase().includes(v))
        .sort((a, b) => nameRank(a, v) - nameRank(b, v) || (b[1].pop?.[0] ?? 0) - (a[1].pop?.[0] ?? 0)).slice(0, 8);
      // دولتان فأكثر في سطر واحد: «مصر وتركيا وإندونيسيا» أو «مصر، تركيا»: تُفصل واو العطف والفواصل (ويبقى الاسم الذي أوله واو كما هو)
      const findIn = (txt) => all.map(([n, c]) => [n, c, txt.indexOf(` ${norm(c.ar)} `)]).filter((x) => x[2] >= 0)
        // الاسم الذي يقع داخل اسم أطول مكتوب ليس دولة ثانية: «جنوب السودان» دولة واحدة لا «جنوب السودان» و«السودان»
        .filter((x, _, xs) => !xs.some((y) => y !== x && norm(y[1].ar).length > norm(x[1].ar).length && y[2] <= x[2] && y[2] + norm(y[1].ar).length >= x[2] + norm(x[1].ar).length))
        .sort((a, b) => a[2] - b[2]);
      const flat = ` ${v.replace(/[،,؛;]/g, " ").replace(/\s+/g, " ")} `, unwaw = flat.replace(/ و(?=\S)/g, " ");
      const t1 = findIn(flat), t2 = findIn(unwaw), twin = t2.length > t1.length ? t2 : t1;
      items = [];
      if (twin.length >= 3) items.push({ t: `${twin[0][1].ar}: قارن ${twin.slice(1, 5).map((x) => x[1].ar).join("، ")}`, s: "مقارنة المرشحين", h: `#/compare/${twin[0][1].id}/${twin.slice(1, 5).map((x) => x[1].id).join(",")}` });
      if (twin.length >= 2) items.push({ t: `${twin[0][1].ar} و${twin[1][1].ar}`, s: "مختبر العلاقات", rel: [twin[0][0], twin[1][0]] });
      for (const [, c] of hits) items.push({ t: c.ar, s: "ملف الدولة", h: `#/c/${c.id}` }, { t: `مدار ${c.ar}`, s: "مدار العلاقات", h: `#/orbit/${c.id}` });
      if (BLS) for (const [bq, b] of Object.entries(BLS.blocs)) if (items.length < 12 && (norm(b.ar).includes(v) || b.en.toLowerCase().includes(v))) items.push({ t: b.ar, s: `تكتل · ${nStates(b.members.length)}`, h: `#/bloc/${bq}` });
      // الصفحة تبحث في الدول والتكتلات؛ وما سواها («الطاعون»، «ابن خلدون») في بحث الأطلس على الخريطة
      items = items.slice(0, 9); items.push({ t: `«${q.value.trim()}» في الشواهد والسنن والخريطة`, s: "بحث الأطلس", h: `map.html?q=${encodeURIComponent(q.value.trim())}` });
      idx = items.length ? 0 : -1; draw();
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

  // ---------- مقارنة المرشحين ----------
  // دولتك ومرشحون من دولتين إلى أربع: كل بُعد مرتب وحده، بلا مؤشر مركّب ولا أوزان. الأرقام من pairStats في relations.js
  // (التجارة من BACI، والتصويت من تقديرات Voeten، والمعاهدات والتكتلات من ويكي بيانات، والإرث من محرك العمق، والسكان من الأمم المتحدة).
  const CMP_MAX = 4;
  let cmpState = null;
  async function compare(homeId, candIds) {
    const B = byId(), home = B[homeId]?.[0];
    const cands = [...new Set(candIds)].filter((x) => B[x] && x !== homeId).slice(0, CMP_MAX).map((x) => B[x][0]);
    const go = (h, cs) => { location.hash = `#/compare/${h ? D.countries[h].id : ""}/${cs.map((n) => D.countries[n].id).join(",")}`; };
    const v = $("#v-compare");
    v.innerHTML = `<nav class="crumbs" aria-label="المسار"><a href="#/">الموجز</a><span>›</span><b>مقارنة المرشحين</b></nav>
      <h1 class="sec">مقارنة المرشحين</h1>
      <p class="lead">من تختار شريكاً؟ ضع دولتك وحتى ${CMP_MAX} دول مرشحة، فتُقرأ العلاقة مع كل منها على الأبعاد نفسها جنباً إلى جنب: التجارة ووزنها في الاتجاهين، والتصويت، والأطر المشتركة، والإرث، والسكان، والموقع. كل بُعد مرتب وحده: لا مؤشر مركّب ولا أوزان، فالقرار قرارك.</p>
      <div class="cmp-ctl"><div class="cmp-home"><span class="dna-lab">دولتك</span><div id="cmp-h"></div></div>
        <div class="cmp-cands"><span class="dna-lab">المرشحون (${cands.length} من ${CMP_MAX})</span><div class="chips" id="cmp-list">${cands.map((n) => `<span class="chip cmp-c"><i style="background:${rc(D.countries[n].region)}"></i>${esc(D.countries[n].ar)}<button type="button" data-cmp-rm="${esc(n)}" aria-label="أزل ${esc(D.countries[n].ar)}">✕</button></span>`).join("")}</div>
          ${cands.length < CMP_MAX ? `<div id="cmp-add"></div>` : ""}</div></div>
      <div id="cmp-body"></div>`;
    pick($("#cmp-h"), { value: home ?? "", label: "دولتك", placeholder: "اكتب اسم دولتك…", onPick: (n) => go(n, cands.filter((x) => x !== n)) });
    if ($("#cmp-add")) pick($("#cmp-add"), { label: "أضف مرشحاً", placeholder: "أضف مرشحاً… اكتب اسمه", onPick: (n) => { if (n && n !== home && !cands.includes(n)) go(home, [...cands, n]); } });
    v.querySelectorAll("[data-cmp-rm]").forEach((b) => b.addEventListener("click", () => go(home, cands.filter((x) => x !== b.dataset.cmpRm))));
    const body = $("#cmp-body");
    if (!home) { body.innerHTML = `<p class="note">اختر دولتك أولاً.</p>`; return; }
    if (cands.length < 2) { body.innerHTML = `<p class="note">أضف ${cands.length ? "مرشحاً آخر على الأقل" : "مرشحَين على الأقل"} لتبدأ المقارنة.${cands.length === 1 ? ` أو افتح <a href="#/rel/${homeId}-${D.countries[cands[0]].id}">العلاقة الثنائية</a> مباشرة.` : ""}</p>`; return; }
    body.innerHTML = `<p class="note">جارٍ جمع الأرقام…</p>`;
    const S = (await Promise.all(cands.map((n) => relationsPairStats(home, n)))).filter(Boolean);
    const H = window.relationsHelpers, hn = D.countries[home].ar;
    // صفوف الأبعاد: [العنوان، الشرح، دالة القيمة، نص القيمة، الاتجاه الأفضل (1 أكبر، -1 أصغر)]
    const R = S.map((s) => {
      const c = D.countries[s.b];
      return { s, c, name: c.ar, id: c.id,
        trade: s.tot, shA: s.shA, shB: s.shB, rA: s.rA,
        trend: s.early > 0 && s.late > 0 ? s.late / s.early : null,
        dist: s.dist, conv: s.d0 != null && s.d1 != null ? s.d0 - s.d1 : null,
        orgs: s.selShared.length, orgsAll: s.sharedOrgs.length, treaties: s.both.length, bilat: s.bilat.length,
        heritage: s.sh.length, age50: c.pop?.[4] ?? null, pop: c.pop?.[0] ?? null, growth: c.gdppc?.[1] ?? null,
        knots: s.knotsB, sc: c.sc,
        migIn: s.migBA?.[1] ?? null, migOut: s.migAB?.[1] ?? null, fdi: s.XB?.econ?.fdi_in?.[0] ?? null, part: new Set(s.shP.map(([y]) => y).filter((y) => !s.sh.some(([z]) => z === y))).size, gdp: s.XB?.econ?.gdp?.[0] ?? null, world: c.trade || null, conc: c.partners?.[0]?.[1] ?? null };
    });
    const dims = [
      ["حجم التجارة", `التجارة السلعية مع ${hn} في ${D._meta.trade_year} (BACI)، الاتجاهان معاً`, "trade", (r) => (r.s.gap ? `بلا رقم، و${H.money(r.s.gap.v * 1000)} في ${r.s.gap.y}` : H.money(r.trade)), 1],
      [`وزنها في تجارة ${hn}`, `نصيبها من مجموع تجارة ${hn} السلعية، وترتيبها بين شركائها`, "shA", (r) => `${H.pct(r.shA)}${r.rA ? ` · رقم ${r.rA}` : ""}`, 1],
      [`وزن ${hn} في تجارتها`, `نصيب ${hn} من مجموع تجارتها: كلما علا كانت ${hn} أهمّ لها`, "shB", (r) => H.pct(r.shB), 1],
      ["اتجاه ثلاثين سنة", "متوسط التبادل في آخر خمس سنوات مقسوماً على متوسط 1995–1999", "trend", (r) => (r.trend == null ? "—" : `${r.trend.toFixed(1)} مرة`), 1],
      ["القرب في التصويت", `المسافة بين نقطتها ونقطة ${hn} في آخر دورة للجمعية العامة: الأقصر أقرب`, "dist", (r) => (r.dist == null ? "—" : `${r.dist.toFixed(2)}${r.conv == null ? "" : r.conv > 0 ? " · تضيق منذ التسعينيات" : " · تتسع منذ التسعينيات"}`), -1],
      ["أطر انتقائية مشتركة", "تكتلات ومنظمات عضويتها 60 دولة فأقل تجمعهما (ويكي بيانات)", "orgs", (r) => `${r.orgs} من ${r.orgsAll}`, 1],
      ["معاهدات مشتركة", "في سجل المعاهدات (ويكي بيانات، جزئي)", "treaties", (r) => `${r.treaties}${r.bilat ? ` · ${r.bilat} ثنائية` : ""}`, 1],
      [`مواليدها في ${hn}`, `المقيمون في ${hn} من مواليدها (الأمم المتحدة، 2024)`, "migIn", (r) => (r.migIn == null ? "أقل من 500" : ppl(r.migIn)), 1],
      [`مواليد ${hn} فيها`, `المقيمون فيها من مواليد ${hn} (الأمم المتحدة، 2024)`, "migOut", (r) => (r.migOut == null ? "أقل من 500" : ppl(r.migOut)), 1],
      ["الاستثمار الأجنبي الوارد إليها", "صافي سنوي، متوسط خمس سنوات (البنك الدولي): مؤشر على جاذبيتها لرأس المال، لا على الاستثمار بين الدولتين", "fdi", (r) => usd(r.fdi), 1],
      ["الإرث المشترك", "خرائط الأطلس التي غطّى فيها الكيان السياسي نفسه ربع أرض كلٍّ منهما فأكثر؛ والجزئي ما غلب فيه على موضع العمران لا على المساحة", "heritage", (r) => `${r.heritage} من ${D._meta.years.length}${r.part ? ` · وجزئي في ${r.part}` : ""}`, 1],
      ["السكان", "عدد السكان اليوم (الأمم المتحدة)", "pop", (r) => (r.pop == null ? "—" : big(r.pop)), 1],
      ["شباب السكان في 2050", "العمر الوسيط المتوقع في 2050: الأصغر سوق وعمالة أطول عمراً", "age50", (r) => (r.age50 == null ? "—" : `${Math.round(r.age50)} سنة`), -1],
      ["نمو دخل الفرد", "متوسط النمو السنوي الحقيقي (بأسعار ثابتة) في عشرين عاماً (Maddison)", "growth", (r) => (r.growth == null ? "—" : `${ltr(`${sgn(r.growth, 1)}٪`)} · ${r.c.gdppc[2]}–${r.c.gdppc[3]}`), 1],
      ["الناتج المحلي", "بالأسعار الجارية، آخر سنة منشورة (البنك الدولي): حجم السوق", "gdp", (r) => (r.gdp == null ? "—" : `${usd(r.gdp)} · ${r.s.XB.econ.gdp[1]}`), 1],
      ["تجارتها مع العالم كله", `صادراتها ووارداتها السلعية في ${D._meta.trade_year} (BACI)`, "world", (r) => money(r.world), 1],
      ["تركّز تجارتها", "نصيب أكبر شريك من تجارتها السلعية: كلما علا زاد انكشافها على شريك واحد", "conc", (r) => (r.conc == null ? "—" : `${H.pct(r.conc)} · ${arOf(r.c.partners[0][0])}`), -1],
    ];
    const best = (k, dir) => { const vs = R.map((r) => r[k]).filter((x) => x != null); if (!vs.length) return null; return dir > 0 ? Math.max(...vs) : Math.min(...vs); };
    const leaders = (k, dir) => { const b = best(k, dir); return b == null ? [] : R.filter((r) => r[k] === b); };
    const and = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join("، ")} و${xs[xs.length - 1]}`);
    // الخلاصة أولاً: من يتقدم في كل بُعد، وأين يميل الميزان
    const L = (k, dir) => and(leaders(k, dir).map((r) => r.name));
    const bluf = [
      `الأثقل تجارةً مع ${hn}: ${L("trade", 1)} (${H.money(best("trade", 1))})، ${R.length > 1 ? `وأخفّها ${L("trade", -1)} (${H.money(best("trade", -1))})` : ""}.`,
      best("dist", -1) != null ? `الأقرب إلى ${hn} في تصويت الجمعية العامة: ${L("dist", -1)} (المسافة ${best("dist", -1).toFixed(2)}، ${H.distWord(best("dist", -1))})، والأبعد ${L("dist", 1)} (${best("dist", 1).toFixed(2)}).` : "",
      `الأكثر أطراً انتقائية مشتركة: ${best("orgs", 1) ? `${L("orgs", 1)} (${H.count(best("orgs", 1), ["", "تكتل واحد", "تكتلان", "تكتلات", "تكتلاً"])})` : "لا أحد منهم يجمعه بها تكتل انتقائي"}؛ والأعمق إرثاً مشتركاً: ${best("heritage", 1) ? `${L("heritage", 1)} (${H.count(best("heritage", 1), ["", "خريطة واحدة", "خريطتان", "خرائط", "خريطة"])})` : R.some((r) => r.part) ? `إرث جزئي في موضع العمران مع ${and(R.filter((r) => r.part).map((r) => r.name))}` : "لا إرث سياسي مشترك مع أيٍّ منهم"}.`,
      best("migIn", 1) ? `أكبر جالية في ${hn} من المرشحين: مواليد ${L("migIn", 1)} (${ppl(best("migIn", 1))})${best("migOut", 1) ? `؛ وأكبر جالية لمواليد ${hn} في ${L("migOut", 1)} (${ppl(best("migOut", 1))})` : ""}.` : "",
      best("trend", 1) != null ? `الأسرع نمواً في التبادل على ثلاثين سنة: ${L("trend", 1)} (${best("trend", 1).toFixed(1)} مرة).` : "",
      ...R.filter((r) => r.shB > r.shA * 2 && r.shB >= 0.02).map((r) => `${hn} أهمّ ${H.li(r.name)} من أهمية ${r.name} ${H.li(hn)}: ${hn} ${H.pct(r.shB)} من تجارة ${r.name}، و${r.name} ${H.pct(r.shA)} من تجارة ${hn}: الاعتماد التجاري غير متكافئ، ويميل لصالح ${hn}.`),
      ...R.filter((r) => r.shA > r.shB * 2 && r.shA >= 0.02).map((r) => `${r.name} أهمّ ${H.li(hn)} من أهمية ${hn} ${H.li(r.name)}: ${r.name} ${H.pct(r.shA)} من تجارة ${hn}، و${hn} ${H.pct(r.shB)} من تجارة ${r.name}. الحاجة أكبر في جانب ${hn}.`),
      ...(() => { const G = S[0].G, small = R.filter((r) => r.s.totA > G.big_trader_kusd && r.s.totB > G.big_trader_kusd && r.shA < G.low_share && r.shB < G.low_share); return small.length ? [`تجارة دون الوزن مع ${and(small.map((r) => r.name))}: اقتصادان كبيران وتبادل صغير بينهما، وهذا متسع للنمو أو علامة على عائق.`] : []; })(),
    ].filter(Boolean);
    const maxOf = (k) => Math.max(...R.map((r) => Math.abs(r[k] ?? 0)), 1e-9);
    const card = ([t, sub, k, fmt, dir]) => {
      const b = best(k, dir), mx = maxOf(k);
      return `<div class="panel cmp-dim"><h2>${esc(t)}</h2><p class="note">${esc(sub)}</p>${R.map((r) => {
        const v0 = r[k], lead = v0 != null && v0 === b && R.length > 1;
        return `<div class="cmp-row${lead ? " lead" : ""}"><span>${esc(r.name)}</span><div><i style="width:${v0 == null ? 0 : Math.max(2, (Math.abs(v0) / mx) * 100).toFixed(0)}%"></i></div><b>${esc(fmt(r))}${lead ? `<span class="sr"> (الأفضل)</span>` : ""}</b></div>`;
      }).join("")}</div>`;
    };
    const scCard = `<div class="panel cmp-dim"><h2>الموقع على مصفوفة السيناريوهات <span class="tag-exp">تجريبية</span> ${help("scenario")}</h2><p class="note">صورة الدولة نفسها لا العلاقة: هل تحفظ الأمن؟ وهل تبادلها متصل؟</p>${R.map((r) => `<div class="cmp-row cat"><span>${esc(r.name)}</span>${scChip(r.c)}</div>`).join("")}${btNote()}</div>`;
    const knCard = `<div class="panel cmp-dim"><h2>الممرات التي تحوزها</h2><p class="note">عُقد الملاحة والتجارة التي تحوزها اليوم (سجل العُقد)</p>${R.map((r) => `<div class="cmp-row cat"><span>${esc(r.name)}</span><small>${r.knots.length ? esc(r.knots.join("، ")) : "لا شيء"}</small></div>`).join("")}</div>`;
    const tops = `<div class="panel cmp-dim"><h2>ما يتبادلانه</h2><p class="note">أكبر قسم سلعي في كل اتجاه (${D._meta.trade_year})</p>${R.map((r) => { const x = r.s.ab[4]?.[0], m = r.s.ab[5]?.[0]; return `<div class="cmp-row cat"><span>${esc(r.name)}</span><small>${x ? `${esc(hn)} تبيعه: ${esc(H.chAr(x[0]))}` : "لا صادرات مسجّلة"}<br>${m ? `يبيع ${esc(H.li(hn))}: ${esc(H.chAr(m[0]))}` : "لا واردات مسجّلة"}</small></div>`; }).join("")}</div>`;
    body.innerHTML = `
      <div class="bluf" id="cmp-bluf"><span class="k">الخلاصة أولاً</span>${bluf.map((l) => `<p>${esc(l)}</p>`).join("")}</div>
      <div class="cmp-acts"><button type="button" class="btn ghost" id="cmp-copy">انسخ الخلاصة</button><button type="button" class="btn ghost" id="cmp-print">اطبع المقارنة</button></div>
      <div class="cmp-grid">${dims.map(card).join("")}${scCard}${knCard}${tops}</div>
      <h2 class="sec">اقرأ كل علاقة كاملة</h2>
      <div class="cmp-open">${R.map((r) => `<div class="panel"><div class="pk-h">${shapeSvg(r.id, r.c.region)}<div><b>${esc(hn)} و${esc(r.name)}</b>${scChip(r.c)}</div></div><div class="pk-a"><a class="btn" href="#/rel/${homeId}-${r.id}">مختبر العلاقة</a><a class="btn ghost" href="#/paper/${homeId}-${r.id}">ورقة المبادرة</a><a class="btn ghost" href="#/paper-en/${homeId}-${r.id}" lang="en" dir="ltr">English</a></div></div>`).join("")}</div>
      <p class="note">مقارنة لا ترتيب: كل بُعد مرتب وحده، والنجمة على الأفضل فيه. التقارب في التصويت تقارب نمط لا تحالف، وسجل المعاهدات جزئي. المصادر والمنهج في مختبر كل علاقة.</p>`;
    cmpState = { hn, bluf };
    $("#cmp-copy").addEventListener("click", async () => {
      const txt = [`${hn}: مقارنة المرشحين (${and(R.map((r) => r.name))}) · الأطلس الشامل`, ...bluf, "", `المصدر: ${location.href}`].join("\n");
      try { await navigator.clipboard.writeText(txt); toast("نُسخت الخلاصة مع رابطها"); } catch { toast("تعذّر النسخ: انسخ النص يدوياً"); }
    });
    $("#cmp-print").addEventListener("click", () => window.print());
  }

  // ---------- ورقة المبادرة ----------
  // ورقة تُطبع أو تُنسخ عن العلاقة بين دولتين: الخلاصة، والطرفان، والقوة والقيود، والذاكرة، والراهن والقديم، والثغرات،
  // والامتيازات، والزوايا، وما يُراقَب، والمصادر. كل جملة قالب ثابت على أرقام pairStats، والعتبات معلنة في PAPER_RULES وفي قسم المنهج.
  const PAPER_RULES = {
    bigger: [2, "يُعدّ اقتصاد أحد الطرفين التجاري «أكبر» إذا بلغت تجارته السلعية ضعفي تجارة الآخر"],
    growth: [1, "يُعدّ دخل الفرد «أسرع نمواً» إذا زاد متوسط نموه السنوي نقطة مئوية على الآخر"],
    stagnant: [1, "ويُعدّ «شبه راكد» إذا قلّ متوسط نموه السنوي عن 1٪"],
    aging: [8, "«شيخوخة سريعة» إذا زاد العمر الوسيط 8 سنوات فأكثر بين 2024 و2050"],
    conc: [0.25, "«تركّز التجارة» إذا بلغ نصيب أكبر شريك 25٪ من تجارة الدولة"],
    imbalance: [3, "«الميزان مختل» إذا بلغ أحد الاتجاهين ثلاثة أضعاف الآخر"],
    basket: [0.6, "«السلة ضيقة» إذا بلغ أكبر قسم سلعي 60٪ من التجارة في اتجاه واحد"],
    high: [0.8, "«مرتفع بين الدول» إذا زاد الرقم على 80٪ من الدول"],
    asym: [2, "«عدم تكافؤ» إذا بلغ وزن أحد الطرفين في تجارة الآخر ضعفي العكس، وكان 2٪ فأكثر"],
    energyImp: [50, "«اعتماد على الطاقة المستوردة» إذا بلغ صافي واردات الطاقة 50٪ من استهلاكها"],
    energyExp: [-50, "«مصدّرة صافية للطاقة» إذا فاق إنتاجها استهلاكها بنصفه فأكثر (صافي الواردات −50٪ فأدنى)"],
    remit: [10, "«اعتماد على التحويلات» إذا بلغت التحويلات المستلمة 10٪ من الناتج المحلي"],
    fuelDep: [60, "«صادرات رهينة الوقود» إذا بلغ الوقود 60٪ من صادراتها السلعية"],
    diaspora: [100000, "«جسر بشري» إذا بلغت جالية أحد الطرفين في الآخر مئة ألف فأكثر"],
  };
  async function paper(ida, idb) {
    const B = byId(), a = B[ida]?.[0], b = B[idb]?.[0];
    const v = $("#v-paper");
    if (!a || !b || a === b) { v.innerHTML = `<p class="lead" style="margin-top:30px">اختر دولتين مختلفتين.</p>`; return; }
    v.innerHTML = `<p class="lead" style="margin-top:30px">جارٍ إعداد الورقة…</p>`;
    const S = await relationsPairStats(a, b);
    const H = window.relationsHelpers, PR = PAPER_RULES, G = S.G;
    const { la, lb, RA, RB, XA, XB, ab } = S;
    const side = (R, X, name) => ({ R, X, name, E: X?.econ ?? {}, pop: R?.pop, g: R?.gdppc, knots: (R?.knots ?? []).map(([, ar]) => ar), sel: (X?.orgs ?? []).filter((o) => o[3] <= 60 && !o[4] && !o[6]).length });
    const P = [side(RA, XA, la), side(RB, XB, lb)];
    const and = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join("، ")} و${xs[xs.length - 1]}`);
    const axisAr = (ax) => (ax === "u_state" ? "محور الدولة" : "محور التبادل");
    // القوة والقيود: لكل طرف بالقياس إلى الآخر وإلى دول العالم
    const strengths = (x, o) => [
      x.knots.length && `تحوز ممرات: ${x.knots.join("، ")}.`,
      x.R.pct?.trade >= PR.high[0] && `تجارتها السلعية أعلى من ${Math.round(x.R.pct.trade * 100)}٪ من الدول (${money(x.R.trade)}).`,
      o.R.trade && x.R.trade / o.R.trade >= PR.bigger[0] && `اقتصادها التجاري أكبر: ${(x.R.trade / o.R.trade).toFixed(1)} أضعاف تجارة ${o.name}.`,
      x.pop && o.pop && o.pop[4] - x.pop[4] >= G.age_gap && `سكان أشبّ: العمر الوسيط في 2050 ${Math.round(x.pop[4])} مقابل ${Math.round(o.pop[4])} في ${o.name}.`,
      x.g && o.g && x.g[1] - o.g[1] >= PR.growth[0] && `دخل الفرد ينمو أسرع: ${ltr(`${sgn(x.g[1], 1)}٪`)} سنوياً مقابل ${ltr(`${sgn(o.g[1], 1)}٪`)}.`,
      x.R.sc === "sc_center_holds" && `في «${scOf(x.R.sc).name}» على مصفوفة السيناريوهات: تحفظ الأمن وتبادلها متصل (تجريبية${x.R.post ? `، ببيانات نزاع حتى ${D._meta.conflict_end} لا ترى أعمال ${x.R.post} القتالية` : ""}).`,
      x.E.energy_imp && x.E.energy_imp[0] <= PR.energyExp[0] && `مصدّرة صافية للطاقة: إنتاجها يفوق استهلاكها بـ${Math.round(-x.E.energy_imp[0])}٪ (${x.E.energy_imp[1]}).`,
      x.R.pct?.fdi_in >= PR.high[0] && `جاذبة لرأس المال: الاستثمار الأجنبي الوارد ${usd(x.E.fdi_in[0])} سنوياً، أعلى من ${Math.round(x.R.pct.fdi_in * 100)}٪ من الدول.`,
      x.R.pct?.svc_x >= PR.high[0] && `اقتصاد خدمات قوي: صادرات خدماتها ${usd(x.E.svc_x[0])}، أعلى من ${Math.round(x.R.pct.svc_x * 100)}٪ من الدول.`,
      x.R.pct?.tourism >= PR.high[0] && `وجهة سفر: ينفق زوارها ${usd(x.E.tourism[0])} في السنة، أعلى من ${Math.round(x.R.pct.tourism * 100)}٪ من الدول.`,
      x.sel - o.sel >= 3 && `شبكة تكتلات انتقائية أوسع: ${x.sel} مقابل ${o.sel}.`,
    ].filter(Boolean);
    const limits = (x, o) => [
      x.R.post && `وصلت أعمال قتالية إلى أرضها أو أجوائها في ${x.R.post}، ولا تراها أرقام النزاع هنا (حتى ${D._meta.conflict_end}).`,
      x.X?.ext?.some((e) => e[1] !== "m") && `منخرطة عسكرياً خارج أرضها (${extSpan}، بيانات أوبسالا للنزاعات): ${x.X.ext.filter((e) => e[1] !== "m").slice(0, 3).map(([id, r, y0, y1]) => `${r === "p" ? "طرف مباشر" : "تقاتل قواتها مع أحد الطرفين"} في ${arOf(id)} (${y0 === y1 ? y0 : `${y0}–${y1}`})`).join("، ")}.`,
      x.R.edge?.length && x.R.move && `قريبة من الحد على ${axisAr(x.R.move.axis)}، وأضعف مكوّناتها ${x.R.move.part_ar} (${x.R.move.part_score.toFixed(2)}).`,
      x.R.sc === "sc_dispersal" && `في «${scOf(x.R.sc).name}» على مصفوفة السيناريوهات: الأمن والتبادل كلاهما دون الوسط بين الدول (تجريبية).`,
      x.R.sc === "sc_fortress" && `في «${scOf(x.R.sc).name}»: الأمن محفوظ والتبادل منغلق نسبياً (تجريبية).`,
      x.R.sc === "sc_market_without_state" && `في «${scOf(x.R.sc).name}»: التبادل متصل والأمن دون الوسط (تجريبية).`,
      ...(x.X?.warn ?? []).map((w) => `إشارة إنذار مميّزة إحصائياً: ${w.dir > 0 ? "ارتفاع" : "تراجع"} ${w.node}.`),
      x.pop && x.pop[4] - x.pop[3] >= PR.aging[0] && `شيخوخة سريعة: العمر الوسيط من ${Math.round(x.pop[3])} إلى ${Math.round(x.pop[4])} في 2050.`,
      x.R.partners?.[0] && x.R.partners[0][1] >= PR.conc[0] && `تركّز تجارتها: ${arOf(x.R.partners[0][0])} وحدها ${H.pct(x.R.partners[0][1])} منها.`,
      x.g && x.g[1] < PR.stagnant[0] && `دخل الفرد شبه راكد: ${ltr(`${sgn(x.g[1], 1)}٪`)} سنوياً.`,
      x.E.energy_imp && x.E.energy_imp[0] >= PR.energyImp[0] && `اعتماد على الطاقة المستوردة: ${Math.round(x.E.energy_imp[0])}٪ من استهلاكها (${x.E.energy_imp[1]}).`,
      x.E.remit_gdp && x.E.remit_gdp[0] >= PR.remit[0] && `اعتماد على التحويلات: ${x.E.remit_gdp[0]}٪ من الناتج (${x.E.remit_gdp[1]}).`,
      x.E.fuel_x && x.E.fuel_x[0] >= PR.fuelDep[0] && `صادرات رهينة الوقود: ${Math.round(x.E.fuel_x[0])}٪ من صادراتها السلعية (${x.E.fuel_x[1]}).`,
    ].filter(Boolean);
    // الثغرات والامتيازات في العلاقة نفسها
    const x1 = ab[1], x2 = ab[3], top = (lst, tot) => (lst?.[0] && tot ? lst[0][1] / tot : 0);
    const gaps = [
      !S.gap && S.totA > G.big_trader_kusd && S.totB > G.big_trader_kusd && S.shA < G.low_share && S.shB < G.low_share && `تجارة دون الوزن: اقتصادان تجاريان كبيران، والتبادل ${H.pct(S.shA)} من تجارة ${la} و${H.pct(S.shB)} من تجارة ${lb}.`,
      !S.tot && (S.gap ? `لا رقم لتجارتهما السلعية في ${S.Y[1]}، وغيابه لا يعني غياب التجارة: ${H.money(S.gap.v * 1000)} في ${S.gap.y}، آخر سنة مسجّلة.` : `لا تجارة سلعية مسجّلة بينهما في ${S.Y[1]}.`),
      x1 && x2 && Math.max(x1, x2) / Math.min(x1, x2) >= PR.imbalance[0] && `الميزان مختل: من ${la} إلى ${lb} ${H.money(x1)}، والعكس ${H.money(x2)}.`,
      top(ab[4], x1) >= PR.basket[0] && `سلة ${la} إلى ${lb} ضيقة: ${H.chAr(ab[4][0][0])} وحده ${H.pct(top(ab[4], x1))} منها.`,
      top(ab[5], x2) >= PR.basket[0] && `سلة ${lb} إلى ${la} ضيقة: ${H.chAr(ab[5][0][0])} وحده ${H.pct(top(ab[5], x2))} منها.`,
      S.tot0 && S.tot && S.tot < S.tot0 * 0.9 && `التجارة تراجعت ${H.chg(S.tot0, S.tot)} بين ${S.Y[0]} و${S.Y[1]}.`,
      S.early > 0 && S.late > 0 && S.late < S.early && `التبادل اليوم أقل مما كان في أواخر التسعينيات (${Math.round((S.late / S.early) * 100)}٪ منه).`,
      !S.bilat.length && `لا معاهدة ثنائية بينهما في سجل ويكي بيانات (السجل جزئي: الغياب منه لا يعني الغياب في الواقع).`,
      XA && XB && !S.selShared.length && `لا تكتّل انتقائياً يجمعهما.`,
      S.dist != null && S.dist >= G.far_unga && `التصويت في الجمعية العامة متباعد (${S.dist.toFixed(2)}).`,
    ].filter(Boolean);
    const lev = [
      S.shB > S.shA * PR.asym[0] && S.shB >= 0.02 && `${la} أهمّ ${H.li(lb)} من أهمية ${lb} ${H.li(la)}: ${la} ${H.pct(S.shB)} من تجارة ${lb}، و${lb} ${H.pct(S.shA)} من تجارة ${la}. ورقة في يد ${la}.`,
      S.shA > S.shB * PR.asym[0] && S.shA >= 0.02 && `${lb} أهمّ ${H.li(la)} من أهمية ${la} ${H.li(lb)}: ${lb} ${H.pct(S.shA)} من تجارة ${la}، و${la} ${H.pct(S.shB)} من تجارة ${lb}. ورقة في يد ${lb}.`,
      S.selShared.length && `أطر قائمة تجمعهما: ${S.selShared.slice(0, 5).map((q) => S.ORG[q][0]).join("، ")}.`,
      S.onlyB.length && `بوابات عبر ${lb}: هي عضو في ${S.onlyB.slice(0, 3).map((q) => S.ORG[q][0]).join("، ")}، و${la} ليست بين أعضائها المسجّلين.`,
      S.onlyA.length && `بوابات عبر ${la}: هي عضو في ${S.onlyA.slice(0, 3).map((q) => S.ORG[q][0]).join("، ")}، و${lb} ليست بين أعضائها المسجّلين.`,
      S.dist != null && S.dist <= G.close_unga && `تقارب في التصويت (${S.dist.toFixed(2)}): أرضية للتنسيق في المحافل.`,
      S.sh.length && `ذاكرة مشتركة: حكم الكيان نفسه أرضيهما في ${H.count(S.sh.length, ["", "خريطة واحدة", "خريطتين", "خرائط", "خريطة"])} (${S.shEnt.slice(0, 3).map((k) => ent(k)?.ar ?? k).join("، ")}).`,
      ...[[S.migAB, la, lb], [S.migBA, lb, la]].filter(([m]) => m && m[1] >= PR.diaspora[0]).map(([m, from, to]) => `جسر بشري: يقيم في ${to} ${ppl(m[1])} من مواليد ${from}، قناة للتحويلات والعمالة والقوة الناعمة.`),
      ...(() => { const [ea, eb] = [P[0].E.energy_imp?.[0], P[1].E.energy_imp?.[0]]; return ea != null && eb != null && ((ea <= PR.energyExp[0] && eb >= 30) || (eb <= PR.energyExp[0] && ea >= 30)) ? [`تكامل في الطاقة: ${ea < eb ? la : lb} مصدّرة صافية، و${ea < eb ? lb : la} تستورد ${Math.round(Math.max(ea, eb))}٪ من طاقتها.`] : []; })(),
      ab[4]?.[0] && ab[5]?.[0] && ab[4][0][0] !== ab[5][0][0] && `تكامل في السلع: أول ما تبيعه ${la}: ${H.chAr(ab[4][0][0])}؛ وأول ما تبيعه ${lb}: ${H.chAr(ab[5][0][0])}.`,
    ].filter(Boolean);
    const mem = (x) => { const e = [...new Set((x.R.dna ?? []).filter(Boolean))].filter((k) => ent(k)?.pol).map((k) => ent(k).ar); const lc = x.X?.last_collapse; return `${x.name}: ${cnt(x.R.layers, ["لا طبقات حكم", "طبقة حكم واحدة", "طبقتا حكم متمايزتان", "طبقات حكم متمايزة", "طبقة حكم متمايزة"])} عبر الخرائط${e.length ? `، منها ${e.slice(0, 5).join("، ")}` : ""}.${lc ? ` وآخر انهيار على أرضها ${lc.ar || lc.name} (${yearText(lc.from)} ← ${yearText(lc.to)})${lc.refill ? "" : "، ولم يجمع كيانٌ واحد نصف أرضه في خريطة لاحقة"}.` : ""}`; };
    const memory = [mem(P[0]), mem(P[1]), S.sh.length ? `المشترك: ${S.shEnt.map((k) => `${ent(k)?.ar ?? k} (${S.sh.filter(([, x]) => x === k).map(([y]) => yearText(y)).join("، ")})`).join("؛ ")}. والإرث المشترك واقعة تحليلية لا دعوى حق، وقد تحمل ذاكرة خلافية.` : S.shP.length ? H.partialTxt(S) : "لا إرث سياسي مشترك في خرائط الأطلس: لم يحكم كيانٌ واحد أرضَيهما في خريطة واحدة."];
    const now = [
      ...(S.ev ?? []).slice(0, 3).map((e) => `${e.date}: ${e.ar}`),
      S.stale && `تنبيه زمني: في ${S.stale} أعمال قتالية تمسّ هذه العلاقة، وهي أحدث من أرقام هذه الورقة: التجارة لسنة ${S.Y[1]}، والتصويت لدورة ${S.lA?.[0] ?? "—"}.`,
      !S.stale && S.posts.length && H.postTxt(S),
      S.tot ? `التجارة السلعية ${S.Y[1]}: ${H.money(S.tot)} (${H.chg(S.tot0, S.tot)} عن ${S.Y[0]}). ${lb} الشريك رقم ${S.rA} ${H.li(la)}، و${la} رقم ${S.rB} ${H.li(lb)}.` : "",
      S.early > 0 && S.late > 0 ? `على ثلاثين سنة: من متوسط ${Math.round(S.early)} مليون دولار سنوياً (1995–1999) إلى ${Math.round(S.late)} مليون (${S.gap ? `خمس سنوات تنتهي في ${S.gap.y}` : "آخر خمس سنوات"}).` : "",
      S.dist != null ? `التصويت: المسافة ${S.dist.toFixed(2)} (${H.distWord(S.dist)}) في ${S.lA[0]}${S.d0 != null && S.d1 != null ? `، بعد ${S.d0.toFixed(2)} في التسعينيات (${S.d1 < S.d0 ? "تقارب" : "تباعد"})` : ""}.` : "",
      `مجلس الأمن: ${la} ${H.count(S.A.unsc.length, H.RES)}، و${lb} ${H.count(S.B.unsc.length, H.RES)}${S.jointSC.length ? `، ومعاً ${H.count(S.jointSC.length, H.RES)}` : ""}. والمعاهدات المشتركة في السجل: ${H.count(S.both.length, H.TRT)}.`,
    ].filter(Boolean);
    const watch = [
      ...P.flatMap((x) => (x.X?.events ?? []).filter((e) => e[4] === "war" && Number(e[0].slice(0, 4)) > Number(S.Y[1])).slice(0, 2).map((e) => `${x.name} (${e[0]}): ${e[2]}. المصدر: ${H.srcName(e[3])}، ${e[3]}`)),
      ...P.filter((x) => x.R.edge?.length && x.R.move).map((x) => `${x.name} قريبة من الحد على ${axisAr(x.R.move.axis)}: تغيّر ${x.R.move.part_ar} يغيّر موقعها، والشراكة فيه تمسّها مباشرة.`),
      ...S.jointSC.slice(0, 3).map((r) => `قرار مجلس الأمن ${r[0]} (${r[1] ?? ""}) يخصهما معاً: ${r[2]}.`),
      ...P.flatMap((x) => (x.X?.warn ?? []).map((w) => `${x.name}: ${w.dir > 0 ? "ارتفاع" : "تراجع"} ${w.node} سبق ${Math.round(w.rate * 100)}٪ من الانهيارات الكبرى في سجل الأطلس.`)),
    ];
    const prof = (x) => [
      ["السكان", x.pop ? `${big(x.pop[0])} ← ${big(x.pop[5])} (2050)` : "—"],
      ["العمر الوسيط", x.pop ? `${Math.round(x.pop[3])} ← ${Math.round(x.pop[4])}` : "—"],
      ["نمو دخل الفرد الحقيقي", x.g ? `${ltr(`${sgn(x.g[1], 1)}٪`)} سنوياً (${x.g[2]}–${x.g[3]})` : "—"],
      ["الناتج المحلي", x.E.gdp ? `${usd(x.E.gdp[0])} (${x.E.gdp[1]})` : "—"],
      [`التجارة السلعية ${D._meta.trade_year}`, money(x.R.trade)],
      ["موقعها في الجمعية العامة", x.R.unga == null ? "—" : ltr(x.R.unga.toFixed(2))],
      ["شكل الحكم", (x.X?.gov?.government ?? []).join("، ") || "—"],
      ["العاصمة", (x.X?.gov?.capital ?? []).join("، ") || "—"],
      ["التكتلات الانتقائية", String(x.sel)],
      ["المصفوفة (تجريبية)", scOf(x.R.sc)?.name ?? "—"],
      ["الممرات", x.knots.join("، ") || "—"],
      ["الاستثمار الأجنبي الوارد", x.E.fdi_in ? `${usd(x.E.fdi_in[0])} سنوياً (${x.E.fdi_in[1]}–${x.E.fdi_in[2]})` : "—"],
      ["التحويلات المستلمة", x.E.remit_in ? `${usd(x.E.remit_in[0])} (${x.E.remit_in[1]}${x.E.remit_gdp ? `، ${x.E.remit_gdp[0]}٪ من الناتج` : ""})` : "—"],
      ["صادرات الخدمات", x.E.svc_x ? `${usd(x.E.svc_x[0])} (${x.E.svc_x[1]})` : "—"],
      ["إيرادات السفر", x.E.tourism ? `${usd(x.E.tourism[0])} (${x.E.tourism[1]})` : "—"],
      ["الطاقة", x.E.energy_imp ? `${energyTxt(x.E.energy_imp[0])} (${x.E.energy_imp[1]})` : "—"],
      ["المهاجرون المقيمون فيها", x.E.migrants ? ppl(x.E.migrants[0]) : "—"],
    ];
    const rows = prof(P[0]).map(([k, va], i) => [k, va, prof(P[1])[i][1]]);
    const secs = [
      ["الخلاصة أولاً", relationsBluf(S)],
      [`الطرفان`, null, `<table class="pp-t"><thead><tr><th><span class="sr">البند</span></th><th>${esc(la)}</th><th>${esc(lb)}</th></tr></thead><tbody>${rows.map(([k, x, y]) => `<tr><th>${esc(k)}</th><td>${esc(x)}</td><td>${esc(y)}</td></tr>`).join("")}</tbody></table>`, rows.map(([k, x, y]) => `${k}: ${la} ${x}؛ ${lb} ${y}`)],
      [`ما يملكه كل طرف`, null, P.map((x, i) => `<h3>${esc(x.name)}</h3>${(() => { const l = strengths(x, P[1 - i]); return l.length ? `<ul>${l.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : `<p class="note">لا ميزة تتجاوز العتبات المعلنة.</p>`; })()}`).join(""), P.flatMap((x, i) => strengths(x, P[1 - i]).map((t) => `${x.name}: ${t}`))],
      [`ما يقيّد كل طرف`, null, P.map((x, i) => `<h3>${esc(x.name)}</h3>${(() => { const l = limits(x, P[1 - i]); return l.length ? `<ul>${l.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : `<p class="note">لا قيد يتجاوز العتبات المعلنة.</p>`; })()}`).join(""), P.flatMap((x, i) => limits(x, P[1 - i]).map((t) => `${x.name}: ${t}`))],
      ["الذاكرة والإرث", memory],
      ["الراهن والقديم", now],
      ["الثغرات", gaps.length ? gaps : ["لا ثغرة تتجاوز العتبات المعلنة."]],
      ["الامتيازات وأوراق القوة (قراءة)", lev.length ? lev : ["لا امتياز يتجاوز العتبات المعلنة."]],
      ["زوايا المبادرة (قراءة)", relationsAngles(S).map(([t, d]) => `${t}: ${d}`)],
      ["ما يُراقَب", watch.length ? watch : ["لا إشارة لافتة في بيانات الأطلس."]],
    ];
    const srcs = [...Object.values(S.M.sources).map((x) => `${x.attribution} (${x.license})`), "السكان: الأمم المتحدة، التوقعات السكانية العالمية 2024، المتغير المتوسط", "دخل الفرد: قاعدة بيانات مشروع ماديسون", "الاقتصاد الخارجي: البنك الدولي، مؤشرات التنمية العالمية (CC BY 4.0)، آخر سنة منشورة لكل مؤشر", "الجاليات: الأمم المتحدة، شعبة السكان، رصيد المهاجرين الدولي 2024 (CC BY 3.0 IGO)", `ملامح الدول وعضوياتها: ويكي بيانات (CC0)، كما في ${D._meta.profile_date}`, "الإرث والعُقد والمصفوفة: محركات الأطلس الشامل (العمق، والعُقد، وعدسة الاستشراف التجريبية)"];
    const method = [...S.M.assumptions, ...Object.values(PR).map(([, t]) => t), `عتبات المختبر: فرق العمر الوسيط ${G.age_gap} سنوات، و«دون الوزن» نصيب أقل من ${H.pct(G.low_share)} مع تجارة تفوق ${H.money(G.big_trader_kusd)}، و«التقارب» مسافة ${G.close_unga} فأقل، و«التباعد» ${G.far_unga} فأكثر.`];
    const today = new Date().toISOString().slice(0, 10);
    v.innerHTML = `<nav class="crumbs" aria-label="المسار"><a href="#/">الموجز</a><span>›</span><a href="#/rel/${ida}-${idb}">${esc(la)} و${esc(lb)}</a><span>›</span><b>ورقة المبادرة</b></nav>
      <article class="pp">
        <header class="pp-h"><div class="pp-k">الأطلس الشامل · ورقة مبادرة</div><h1>${esc(la)} و${esc(lb)}</h1>
          <p class="pp-m">قراءة العلاقة من بيانات الأطلس: التجارة ${S.Y[1]}، والتصويت ${S.lA?.[0] ?? "—"}، والملامح ${esc(D._meta.profile_date)} · أُعدّت ${today}</p>
          <div class="pp-acts"><button type="button" class="btn" id="pp-print">اطبع أو احفظ PDF</button><button type="button" class="btn ghost" id="pp-copy">انسخ نصّها</button><button type="button" class="btn ghost" id="pp-dl">نزّلها نصاً</button><a class="btn ghost" href="#/rel/${ida}-${idb}">المختبر التفاعلي</a><a class="btn ghost" href="#/paper-en/${ida}-${idb}" lang="en" dir="ltr">English version</a></div></header>
        ${secs.map(([h, lines, html], i) => `<section class="pp-s"><h2><span>${i + 1}</span>${esc(h)}</h2>${html ?? `<ul>${lines.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`}</section>`).join("")}
        <section class="pp-s pp-src"><h2><span>${secs.length + 1}</span>المصادر والمنهج</h2><ul>${srcs.map((t) => `<li>${esc(t)}</li>`).join("")}</ul><h3>المنهج والعتبات</h3><ul>${method.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
          <p class="note">كل جملة في الورقة قالب ثابت على أرقام الملفات، لا نص مولَّد. الأقسام من الأول إلى السابع وصفٌ للأرقام؛ و«الامتيازات» و«زوايا المبادرة» قراءةٌ تأويلية بقواعد معلنة، لا توصية. «القوة» و«القيد» بالقياس إلى الطرف الآخر وإلى دول العالم بعتبات معلنة، لا تقييم شامل للدولة. الرابط: <bdi>${esc(location.href)}</bdi></p></section>
      </article>`;
    const text = () => [`ورقة مبادرة: ${la} و${lb} (الأطلس الشامل)`, `التجارة ${S.Y[1]} · التصويت ${S.lA?.[0] ?? "—"} · أُعدّت ${today}`, "",
      ...secs.flatMap(([h, lines, , tl], i) => [`${i + 1}. ${h}`, ...(lines ?? tl).map((t) => `- ${t}`), ""]),
      `${secs.length + 1}. المصادر والمنهج`, ...srcs.map((t) => `- ${t}`), ...method.map((t) => `- ${t}`), "", `المصدر: ${location.href}`].join("\n");
    $("#pp-print").addEventListener("click", () => window.print());
    $("#pp-copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText(text()); toast("نُسخت الورقة كاملة"); } catch { toast("تعذّر النسخ"); } });
    $("#pp-dl").addEventListener("click", () => { const u = URL.createObjectURL(new Blob(["﻿" + text()], { type: "text/plain;charset=utf-8" })); const l = document.createElement("a"); l.href = u; l.download = `ورقة-مبادرة-${ida}-${idb}.txt`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); });
    window.scrollTo({ top: 0 });
  }

  // ---------- Initiative paper (English) ----------
  // The same figures (relationsPairStats) and the same thresholds (PAPER_RULES and the lab's angles) as the Arabic paper,
  // with English templates. Names come from the data: Natural Earth for countries, the depth engine for polities,
  // Wikidata for organisations and government, and declared English names for HS sections and corridors.
  const SC_EN = { sc_center_holds: "Centre holds", sc_fortress: "Isolated fortress", sc_market_without_state: "Market without a keeper", sc_dispersal: "Dispersal" };
  const RULES_EN = {
    bigger: "One side's trading economy counts as “larger” if its goods trade is at least twice the other's.",
    growth: "Income per head grows “faster” if its average annual growth is at least one percentage point higher.",
    stagnant: "It is “nearly stagnant” if average annual growth is below 1%.",
    aging: "“Rapid ageing” means the median age rises by 8 years or more between 2024 and 2050.",
    conc: "“Concentrated trade” means the largest partner accounts for 25% or more of the country's trade.",
    imbalance: "“Imbalanced” means one direction of trade is at least three times the other.",
    basket: "A “narrow basket” means the largest HS section is 60% or more of trade in one direction.",
    high: "“High among states” means above 80% of countries.",
    asym: "“Asymmetry” means one side's weight in the other's trade is at least twice the reverse, and at least 2%.",
    energyImp: "“Import-dependent for energy” means net energy imports of 50% or more of use.",
    energyExp: "“Net energy exporter” means production exceeds use by half or more (net imports of −50% or less).",
    remit: "“Remittance-dependent” means remittances received equal 10% or more of GDP.",
    fuelDep: "“Fuel-dependent exports” means fuel is 60% or more of merchandise exports.",
    diaspora: "A “human bridge” means a diaspora of 100,000 or more of one side living in the other.",
  };
  async function paperEn(ida, idb) {
    const Bx = byId(), a = Bx[ida]?.[0], b = Bx[idb]?.[0], v = $("#v-paper");
    if (!a || !b || a === b) { v.innerHTML = `<p class="lead" style="margin-top:30px">اختر دولتين مختلفتين.</p>`; return; }
    v.innerHTML = `<p class="lead" style="margin-top:30px">Preparing the paper…</p>`;
    const S = await relationsPairStats(a, b), PR = PAPER_RULES, G = S.G, M = S.M;
    const la = D.countries[a].en, lb = D.countries[b].en, { RA, RB, XA, XB, ab } = S;
    const nf = (x, d = 1) => Number(x).toLocaleString("en-US", { maximumFractionDigits: d });
    const bigE = (n) => (n >= 1e12 ? `${nf(n / 1e12)} trillion` : n >= 1e9 ? `${nf(n / 1e9)} billion` : n >= 1e6 ? `${nf(n / 1e6, n >= 1e7 ? 0 : 1)} million` : nf(n, 0));
    const usdE = (v2) => (v2 == null ? "—" : `${v2 < 0 ? "−" : ""}$${bigE(Math.abs(v2))}`);
    const moneyE = (k) => usdE(k * 1000);
    const pctE = (x) => (x >= 0.1 ? `${Math.round(x * 100)}%` : x >= 0.01 ? `${(x * 100).toFixed(1)}%` : x > 0 ? "under 1%" : "0%");
    const chgE = (x0, x1) => (x0 > 0 && x1 > 0 ? (x1 / x0 >= 4 ? `×${Math.round(x1 / x0)}` : `${x1 >= x0 ? "+" : ""}${Math.max(-99, Math.round(((x1 - x0) / x0) * 100))}%`) : "—");
    const pplE = (n) => (n >= 1e6 ? `${nf(n / 1e6)} million` : nf(Math.round(n / 1e3) * 1e3, 0));
    const sgnE = (x) => `${x > 0 ? "+" : ""}${x.toFixed(1)}%`;
    const chE = (ch) => { if (M.chapter_en?.[ch]) return M.chapter_en[ch]; const n = Number(ch), i = M.sections.findIndex(([x, y]) => n >= x && n <= y); return i >= 0 ? M.sections_en[i] : `HS chapter ${ch}`; };
    const entE = (k) => ent(k)?.en ?? k;
    const HE = window.relationsHelpers, heirsE = () => HE.heirList(S.shP, entE, yearLabelEn).replace(/، /g, ", ").replace(/؛ /g, "; ");
    const partialE = `Partial shared heritage: no single polity covered a quarter of both territories on the same map, but one prevailed where people live (today's city populations): ${heirsE()}.`;
    const postE = !S.stale && S.posts.length ? `Timing: hostilities reached the territory or airspace of ${S.posts.map((p) => p.en).join(" and ")} in ${S.posts[0].y}, after the figures in this paper (trade ${S.Y[1]}, voting ${S.lA?.[0] ?? "—"}, conflict data to ${D._meta.conflict_end}).` : "";
    const knE = (R) => (R?.knots ?? []).map(([id]) => D._meta.knots_en?.[id] ?? id);
    const orgE = (q) => S.ORG[q]?.[1] ?? q;
    const and = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
    const axisE = (ax) => (ax === "u_state" ? "the state axis" : "the exchange axis");
    const partE = (p) => ({ crime: "homicide", armed: "armed conflict", trade: "trade", knowledge: "knowledge" }[p] ?? p);
    const side = (R, X, name) => ({ R, X, name, E: X?.econ ?? {}, pop: R?.pop, g: R?.gdppc, knots: knE(R), sel: (X?.orgs ?? []).filter((o) => o[3] <= 60 && !o[4] && !o[6]).length });
    const P = [side(RA, XA, la), side(RB, XB, lb)];
    const energyE = (x) => (x == null ? "—" : x < 0 ? `net exporter: production exceeds use by ${Math.round(-x)}%` : `imports ${Math.round(x)}% of its energy`);
    // 1. Bottom line up front
    const bluf = [
      postE,
      S.tot ? `Goods trade between ${la} and ${lb} in ${S.Y[1]} was about ${moneyE(S.tot)} (${chgE(S.tot0, S.tot)} on ${S.Y[0]}): ${moneyE(ab[1])} from ${la} to ${lb} and ${moneyE(ab[3])} from ${lb} to ${la}. ${lb} is ${la}'s no. ${S.rA} trading partner (${pctE(S.shA)} of its trade); ${la} is ${lb}'s no. ${S.rB} (${pctE(S.shB)}).` : S.gap ? `No figure for goods trade between ${la} and ${lb} in BACI for ${S.Y[1]}, which does not mean no trade: BACI is built from countries’ reports to the UN, and reports for the year may not have arrived. Last recorded year, ${S.gap.y}: about ${moneyE(S.gap.v * 1000)}.` : `No goods trade between ${la} and ${lb} is recorded in BACI for ${S.Y[1]}.`,
      S.early > 0 && S.late > 0 ? `Over thirty years, their average annual trade ${S.late >= S.early ? `grew ${(S.late / S.early).toFixed(1)}-fold` : `fell to ${Math.round((S.late / S.early) * 100)}% of its level`} between the late 1990s ($${nf(Math.round(S.early), 0)} million) and the ${S.gap ? `five years to ${S.gap.y}` : "last five years"} ($${nf(Math.round(S.late), 0)} million).` : "",
      XA && XB ? (S.migAB || S.migBA ? `People: ${S.migAB ? `${pplE(S.migAB[1])} people born in ${la} live in ${lb}${S.migAB[0] ? ` (${pplE(S.migAB[0])} in 2010)` : ""}` : `no community of ${la}-born people above 500 is recorded in ${lb}`}; ${S.migBA ? `${pplE(S.migBA[1])} born in ${lb} live in ${la}` : `no community of ${lb}-born people above 500 is recorded in ${la}`} (UN, 2024).` : "People: no community above 500 is recorded in either direction (UN International Migrant Stock 2024).") : "",
      S.dist != null ? `In the UN General Assembly (${S.lA[0]}), the distance between their ideal points is ${S.dist.toFixed(2)}; ${Math.round(S.closer * 100)}% of states vote closer to ${la} than ${lb} does${S.d0 != null && S.d1 != null ? `, and they have ${S.d1 < S.d0 ? "converged" : "diverged"} since the 1990s (from ${S.d0.toFixed(2)} to ${S.d1.toFixed(2)})` : ""}.` : "",
      `Treaty record (Wikidata, partial): ${S.both.length ? `${S.both.length} shared ${S.both.length === 1 ? "treaty" : "treaties"}${S.bilat.length ? `, ${S.bilat.length} bilateral` : S.both.length === 1 ? ", multilateral" : ", all multilateral"}${S.newPact ? `, the latest small-party one being “${S.newPact.en}” (${S.newPact.y}, ${S.newPact.n} parties)` : ""}` : "no shared treaty recorded"}. UN Security Council resolutions concerning ${la}: ${S.A.unsc.length}; ${lb}: ${S.B.unsc.length}${S.jointSC.length ? `; both: ${S.jointSC.length}` : ""}.`,
      XA && XB ? (S.sharedOrgs.length ? `They share ${S.sharedOrgs.length} organisation${S.sharedOrgs.length === 1 ? "" : "s"}${S.selShared.length ? `, ${S.selShared.length} of them selective (60 members or fewer): ${S.selShared.slice(0, 4).map(orgE).join(", ")}` : ", all broad-membership bodies"}.` : "No shared organisation appears in the membership record.") : "",
      S.sh.length ? `Shared heritage: the same polity ruled both territories in ${S.sh.length} of the atlas maps (${S.shEnt.slice(0, 3).map(entE).join(", ")}).` : S.shP.length ? partialE : "No shared political heritage in the atlas maps: no single polity ruled both territories in the same map.",
    ].filter(Boolean);
    // 2. The two sides
    const govE = (X, k) => (X?.gov_en?.[k] ?? []).join(", ") || "—";
    const prof = (x) => [
      ["Population", x.pop ? `${bigE(x.pop[0])} → ${bigE(x.pop[5])} (2050)` : "—"],
      ["Median age", x.pop ? `${Math.round(x.pop[3])} → ${Math.round(x.pop[4])}` : "—"],
      ["Real income per head growth", x.g ? `${sgnE(x.g[1])} a year (${x.g[2]}–${x.g[3]})` : "—"],
      ["GDP", x.E.gdp ? `${usdE(x.E.gdp[0])} (${x.E.gdp[1]})` : "—"],
      [`Goods trade ${D._meta.trade_year}`, moneyE(x.R.trade)],
      ["UNGA ideal point", x.R.unga == null ? "—" : x.R.unga.toFixed(2)],
      ["Form of government", govE(x.X, "government")],
      ["Capital", govE(x.X, "capital")],
      ["Selective blocs", String(x.sel)],
      ["Scenario matrix (experimental)", SC_EN[x.R.sc] ?? "—"],
      ["Corridors held", x.knots.join(", ") || "—"],
      ["Foreign direct investment in", x.E.fdi_in ? `${usdE(x.E.fdi_in[0])} a year (${x.E.fdi_in[1]}–${x.E.fdi_in[2]})` : "—"],
      ["Remittances received", x.E.remit_in ? `${usdE(x.E.remit_in[0])}${x.E.remit_gdp ? ` (${x.E.remit_gdp[0]}% of GDP)` : ""}` : "—"],
      ["Services exports", x.E.svc_x ? `${usdE(x.E.svc_x[0])} (${x.E.svc_x[1]})` : "—"],
      ["Travel receipts", x.E.tourism ? `${usdE(x.E.tourism[0])} (${x.E.tourism[1]})` : "—"],
      ["Energy", x.E.energy_imp ? `${energyE(x.E.energy_imp[0])} (${x.E.energy_imp[1]})` : "—"],
      ["Resident migrants", x.E.migrants ? pplE(x.E.migrants[0]) : "—"],
    ];
    const rows = prof(P[0]).map(([k, x], i) => [k, x, prof(P[1])[i][1]]);
    // 3–4. Strengths and limits, against the other side and the world
    const strengths = (x, o) => [
      x.knots.length && `Holds corridors: ${x.knots.join(", ")}.`,
      x.R.pct?.trade >= PR.high[0] && `Goods trade above ${Math.round(x.R.pct.trade * 100)}% of countries (${moneyE(x.R.trade)}).`,
      o.R.trade && x.R.trade / o.R.trade >= PR.bigger[0] && `Larger trading economy: ${(x.R.trade / o.R.trade).toFixed(1)} times ${o.name}'s goods trade.`,
      x.pop && o.pop && o.pop[4] - x.pop[4] >= G.age_gap && `Younger population: median age ${Math.round(x.pop[4])} in 2050 against ${Math.round(o.pop[4])} in ${o.name}.`,
      x.g && o.g && x.g[1] - o.g[1] >= PR.growth[0] && `Faster income growth: ${sgnE(x.g[1])} a year against ${sgnE(o.g[1])}.`,
      x.R.sc === "sc_center_holds" && `In “${SC_EN[x.R.sc]}” on the scenario matrix: security held and exchange connected (experimental${x.R.post ? `; conflict data to ${D._meta.conflict_end}, before the ${x.R.post} hostilities` : ""}).`,
      x.sel - o.sel >= 3 && `Wider network of selective blocs: ${x.sel} against ${o.sel}.`,
      x.E.energy_imp && x.E.energy_imp[0] <= PR.energyExp[0] && `Net energy exporter: production exceeds use by ${Math.round(-x.E.energy_imp[0])}% (${x.E.energy_imp[1]}).`,
      x.R.pct?.fdi_in >= PR.high[0] && `Attracts capital: foreign direct investment of ${usdE(x.E.fdi_in[0])} a year, above ${Math.round(x.R.pct.fdi_in * 100)}% of countries.`,
      x.R.pct?.svc_x >= PR.high[0] && `Strong services economy: services exports of ${usdE(x.E.svc_x[0])}, above ${Math.round(x.R.pct.svc_x * 100)}% of countries.`,
      x.R.pct?.tourism >= PR.high[0] && `Travel destination: visitors spend ${usdE(x.E.tourism[0])} a year, above ${Math.round(x.R.pct.tourism * 100)}% of countries.`,
    ].filter(Boolean);
    const limits = (x) => [
      x.R.post && `Hostilities reached its territory or airspace in ${x.R.post}, which the conflict figures here (to ${D._meta.conflict_end}) do not see.`,
      x.X?.ext?.some((e) => e[1] !== "m") && `Militarily involved outside its territory (UCDP/PRIO, 2016–2025): ${x.X.ext.filter((e) => e[1] !== "m").slice(0, 3).map(([id, r, y0, y1]) => `${r === "p" ? "primary party" : "supporting party"} in ${byId()[id]?.[1].en ?? id} (${y0 === y1 ? y0 : `${y0}–${y1}`})`).join(", ")}.`,
      x.R.edge?.length && x.R.move && `Near the edge on ${axisE(x.R.move.axis)}; its weakest component is ${partE(x.R.move.part)} (${x.R.move.part_score.toFixed(2)}).`,
      x.R.sc === "sc_dispersal" && `In “${SC_EN[x.R.sc]}” on the scenario matrix: security and exchange both below the middle of states (experimental).`,
      x.R.sc === "sc_fortress" && `In “${SC_EN[x.R.sc]}”: security held, exchange relatively closed (experimental).`,
      x.R.sc === "sc_market_without_state" && `In “${SC_EN[x.R.sc]}”: exchange connected, security below the middle (experimental).`,
      ...(x.X?.warn ?? []).map(() => "A statistically distinctive warning signal in the atlas's collapse record."),
      x.pop && x.pop[4] - x.pop[3] >= PR.aging[0] && `Rapid ageing: median age from ${Math.round(x.pop[3])} to ${Math.round(x.pop[4])} by 2050.`,
      x.R.partners?.[0] && x.R.partners[0][1] >= PR.conc[0] && `Concentrated trade: ${D.countries[Bx[x.R.partners[0][0]]?.[0]]?.en ?? x.R.partners[0][0]} alone is ${pctE(x.R.partners[0][1])} of it.`,
      x.g && x.g[1] < PR.stagnant[0] && `Income per head nearly stagnant: ${sgnE(x.g[1])} a year.`,
      x.E.energy_imp && x.E.energy_imp[0] >= PR.energyImp[0] && `Import-dependent for energy: ${Math.round(x.E.energy_imp[0])}% of use (${x.E.energy_imp[1]}).`,
      x.E.remit_gdp && x.E.remit_gdp[0] >= PR.remit[0] && `Remittance-dependent: ${x.E.remit_gdp[0]}% of GDP (${x.E.remit_gdp[1]}).`,
      x.E.fuel_x && x.E.fuel_x[0] >= PR.fuelDep[0] && `Fuel-dependent exports: ${Math.round(x.E.fuel_x[0])}% of merchandise exports (${x.E.fuel_x[1]}).`,
    ].filter(Boolean);
    // 5. Memory and heritage
    const mem = (x) => { const e = [...new Set((x.R.dna ?? []).filter(Boolean))].filter((k) => ent(k)?.pol).map(entE); const lc = x.X?.last_collapse; return `${x.name}: ${x.R.layers} distinct layers of rule across the atlas maps${e.length ? `, including ${e.slice(0, 5).join(", ")}` : ""}.${lc ? ` The last collapse on its territory: ${lc.name || lc.ar} (${yearLabelEn(lc.from)} → ${yearLabelEn(lc.to)})${lc.refill ? "" : ", and no single polity gathered half of its land on a later map"}.` : ""}`; };
    const memory = [mem(P[0]), mem(P[1]), S.sh.length ? `Shared: ${S.shEnt.map((k) => `${entE(k)} (${S.sh.filter(([, x]) => x === k).map(([y]) => yearLabelEn(y)).join(", ")})`).join("; ")}. Shared heritage is an analytical fact, not a claim of right, and may carry contested memory.` : S.shP.length ? partialE : "No shared political heritage in the atlas maps: the stronger entry point is interests, not political history."];
    // 6. Present and past
    const now = [
      ...(S.ev ?? []).filter((e) => e.en).slice(0, 3).map((e) => `${e.date}: ${e.en}`),
      S.stale && `Timing: hostilities affecting this relationship in ${S.stale} are more recent than the figures in this paper (trade ${S.Y[1]}, voting ${S.lA?.[0] ?? "—"}).`,
      S.tot ? `Goods trade ${S.Y[1]}: ${moneyE(S.tot)} (${chgE(S.tot0, S.tot)} on ${S.Y[0]}). ${lb} is ${la}'s no. ${S.rA} partner; ${la} is ${lb}'s no. ${S.rB}.` : "",
      S.early > 0 && S.late > 0 ? `Over thirty years: from an average of $${nf(Math.round(S.early), 0)} million a year (1995–1999) to $${nf(Math.round(S.late), 0)} million (${S.gap ? `five years to ${S.gap.y}` : "last five years"}).` : "",
      S.dist != null ? `Voting: distance ${S.dist.toFixed(2)} (${window.relationsHelpers.distWord(S.dist, true)}) in ${S.lA[0]}${S.d0 != null && S.d1 != null ? `, after ${S.d0.toFixed(2)} in the 1990s (${S.d1 < S.d0 ? "convergence" : "divergence"})` : ""}.` : "",
      `Security Council: ${S.A.unsc.length} resolutions concern ${la} and ${S.B.unsc.length} concern ${lb}${S.jointSC.length ? `; ${S.jointSC.length} concern both` : ""}. Shared treaties in the record: ${S.both.length}.`,
    ].filter(Boolean);
    // 7. Gaps, 8. leverage
    const x1 = ab[1], x2 = ab[3], top = (lst, t) => (lst?.[0] && t ? lst[0][1] / t : 0);
    const gaps = [
      !S.gap && S.totA > G.big_trader_kusd && S.totB > G.big_trader_kusd && S.shA < G.low_share && S.shB < G.low_share && `Trade below weight: two large trading economies, with mutual trade at ${pctE(S.shA)} of ${la}'s trade and ${pctE(S.shB)} of ${lb}'s.`,
      !S.tot && (S.gap ? `No figure for their goods trade in ${S.Y[1]}, which does not mean no trade: ${moneyE(S.gap.v * 1000)} in ${S.gap.y}, the last recorded year.` : `No goods trade recorded between them in ${S.Y[1]}.`),
      x1 && x2 && Math.max(x1, x2) / Math.min(x1, x2) >= PR.imbalance[0] && `Imbalanced: ${moneyE(x1)} from ${la} to ${lb} against ${moneyE(x2)} the other way.`,
      top(ab[4], x1) >= PR.basket[0] && `Narrow basket from ${la} to ${lb}: ${chE(ab[4][0][0])} alone is ${pctE(top(ab[4], x1))} of it.`,
      top(ab[5], x2) >= PR.basket[0] && `Narrow basket from ${lb} to ${la}: ${chE(ab[5][0][0])} alone is ${pctE(top(ab[5], x2))} of it.`,
      S.tot0 && S.tot && S.tot < S.tot0 * 0.9 && `Trade fell ${chgE(S.tot0, S.tot)} between ${S.Y[0]} and ${S.Y[1]}.`,
      S.early > 0 && S.late > 0 && S.late < S.early && `Trade today is below its late-1990s level (${Math.round((S.late / S.early) * 100)}% of it).`,
      !S.bilat.length && "No bilateral treaty between them in the Wikidata record (the record is partial: absence there is not absence in fact).",
      XA && XB && !S.selShared.length && "No selective bloc brings them together.",
      S.dist != null && S.dist >= G.far_unga && `Divergent voting in the General Assembly (${S.dist.toFixed(2)}).`,
    ].filter(Boolean);
    const lev = [
      S.shB > S.shA * PR.asym[0] && S.shB >= 0.02 && `${la} matters more to ${lb} than the reverse: ${la} is ${pctE(S.shB)} of ${lb}'s trade, ${lb} is ${pctE(S.shA)} of ${la}'s. Leverage for ${la}.`,
      S.shA > S.shB * PR.asym[0] && S.shA >= 0.02 && `${lb} matters more to ${la} than the reverse: ${lb} is ${pctE(S.shA)} of ${la}'s trade, ${la} is ${pctE(S.shB)} of ${lb}'s. Leverage for ${lb}.`,
      S.selShared.length && `Existing frameworks: ${S.selShared.slice(0, 5).map(orgE).join(", ")}.`,
      S.onlyB.length && `Gateways through ${lb}: a member of ${and(S.onlyB.slice(0, 3).map(orgE))}, where ${la} is not a recorded member.`,
      S.onlyA.length && `Gateways through ${la}: a member of ${and(S.onlyA.slice(0, 3).map(orgE))}, where ${lb} is not a recorded member.`,
      S.dist != null && S.dist <= G.close_unga && `Close voting (${S.dist.toFixed(2)}): ground for coordination in multilateral forums.`,
      S.sh.length && `Shared memory: the same polity ruled both territories in ${S.sh.length} map${S.sh.length === 1 ? "" : "s"} (${S.shEnt.slice(0, 3).map(entE).join(", ")}).`,
      ...[[S.migAB, la, lb], [S.migBA, lb, la]].filter(([m]) => m && m[1] >= PR.diaspora[0]).map(([m, from, to]) => `Human bridge: ${pplE(m[1])} people born in ${from} live in ${to}, a channel for remittances, labour and soft power.`),
      ...(() => { const [ea, eb] = [P[0].E.energy_imp?.[0], P[1].E.energy_imp?.[0]]; return ea != null && eb != null && ((ea <= PR.energyExp[0] && eb >= 30) || (eb <= PR.energyExp[0] && ea >= 30)) ? [`Energy complementarity: ${ea < eb ? la : lb} is a net exporter, and ${ea < eb ? lb : la} imports ${Math.round(Math.max(ea, eb))}% of its energy.`] : []; })(),
      ab[4]?.[0] && ab[5]?.[0] && ab[4][0][0] !== ab[5][0][0] && `Complementary goods: ${la} mainly sells ${chE(ab[4][0][0]).toLowerCase()}, and ${lb} mainly sells ${chE(ab[5][0][0]).toLowerCase()}.`,
    ].filter(Boolean);
    // 9. Initiative angles (the lab's rules)
    const pa = P[0].pop && { y: P[0].pop[4] }, pb = P[1].pop && { y: P[1].pop[4] };
    const angles = [
      pa && pb && Math.abs(pa.y - pb.y) >= G.age_gap && ["Demographic complement", `Median age in 2050: ${la} ${Math.round(pa.y)}, ${lb} ${Math.round(pb.y)}. ${pa.y < pb.y ? la : lb} is much younger: room for skills, education and labour mobility.`],
      !S.gap && S.totA > G.big_trader_kusd && S.totB > G.big_trader_kusd && S.shA < G.low_share && S.shB < G.low_share && ["Trade below weight", `Both trade more than ${moneyE(G.big_trader_kusd)}, yet mutual trade is ${pctE(S.shA)} of ${la}'s and ${pctE(S.shB)} of ${lb}'s.`],
      P[0].knots.length && P[1].knots.length ? ["Corridor keepers", `${la} holds ${and(P[0].knots)}, and ${lb} holds ${and(P[1].knots)}: room for ports, logistics and marine insurance.`] : (P[0].knots.length || P[1].knots.length) && ["A corridor in the equation", `${P[0].knots.length ? la : lb} holds ${and(P[0].knots.length ? P[0].knots : P[1].knots)}: a geographic card in any logistics partnership.`],
      S.dist != null && S.dist <= G.close_unga && ["Convergence in forums", `Voting distance ${S.dist.toFixed(2)}: similar patterns allow coordination in multilateral forums.`],
      S.dist != null && S.dist >= G.far_unga && ["Divergence in forums", `Voting distance ${S.dist.toFixed(2)}: multilateral coordination is harder; bilateral and economic entry points work better.`],
      S.selShared.length >= 3 ? ["Ready frameworks", `They meet in ${S.selShared.length} selective blocs (including ${S.selShared.slice(0, 3).map(orgE).join(", ")}): existing tracks that need no building from scratch.`] : XA && XB && !S.selShared.length && ["No shared framework", "No selective bloc brings them together: any partnership needs a bilateral framework or a gateway through a third party."],
      ...(() => { const bigM = [[S.migAB, la, lb], [S.migBA, lb, la]].filter(([m]) => m && m[1] >= PR.diaspora[0]).sort((x, y) => y[0][1] - x[0][1])[0]; return bigM ? [["Human bridge", `${pplE(bigM[0][1])} people born in ${bigM[1]} live in ${bigM[2]}: a channel for remittances, labour, education and soft power, and a sensitive card in any tension.`]] : []; })(),
      S.sh.length >= G.shared_maps ? ["Shared memory", `The same polity ruled both in ${S.sh.length} maps: a shared-heritage narrative is available, with care for its contested memory.`] : !S.sh.length && S.shP.length ? ["Partial memory", `${heirsE()}: shared rule touched where people live, not most of the area. The memory exists and may be contested: neither build on it alone nor ignore it.`] : !S.sh.length && ["Interests before history", "No shared political heritage in the maps: the stronger entry point is interests and society, not political history."],
      ...[[RA, la], [RB, lb]].filter(([R]) => R?.move && R.edge?.length).map(([R, l]) => ["Near the edge", `${l} is near the edge on ${axisE(R.move.axis)}, and the weakest driver of its position is ${partE(R.move.part)} (${R.move.part_score.toFixed(2)}): a partnership there touches its position directly.`]),
    ].filter(Boolean).map(([t, d]) => `${t}: ${d}`);
    // 10. What to watch
    const watch = [
      ...P.filter((x) => x.R.post).map((x) => `${x.name}: hostilities reached its territory or airspace in ${x.R.post}; the conflict data here end in ${D._meta.conflict_end}. Dated events and sources are in its country file.`),
      ...P.filter((x) => x.R.edge?.length && x.R.move).map((x) => `${x.name} is near the edge on ${axisE(x.R.move.axis)}: a change in ${partE(x.R.move.part)} shifts its position.`),
      ...S.jointSC.slice(0, 3).map((r) => `Security Council resolution ${r[0]} (${r[1] ?? ""}) concerns both: ${r[2]}.`),
    ];
    const secs = [
      ["Bottom line up front", bluf],
      ["The two sides", null, `<table class="pp-t"><thead><tr><th><span class="sr">Item</span></th><th>${esc(la)}</th><th>${esc(lb)}</th></tr></thead><tbody>${rows.map(([k, x, y]) => `<tr><th>${esc(k)}</th><td>${esc(x)}</td><td>${esc(y)}</td></tr>`).join("")}</tbody></table>`, rows.map(([k, x, y]) => `${k}: ${la} ${x}; ${lb} ${y}`)],
      ["What each side brings", null, P.map((x, i) => `<h3>${esc(x.name)}</h3>${(() => { const l = strengths(x, P[1 - i]); return l.length ? `<ul>${l.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : `<p class="note">No advantage passes the stated thresholds.</p>`; })()}`).join(""), P.flatMap((x, i) => strengths(x, P[1 - i]).map((t) => `${x.name}: ${t}`))],
      ["What constrains each side", null, P.map((x) => `<h3>${esc(x.name)}</h3>${(() => { const l = limits(x); return l.length ? `<ul>${l.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : `<p class="note">No constraint passes the stated thresholds.</p>`; })()}`).join(""), P.flatMap((x) => limits(x).map((t) => `${x.name}: ${t}`))],
      ["Memory and heritage", memory],
      ["Present and past", now],
      ["Gaps", gaps.length ? gaps : ["No gap passes the stated thresholds."]],
      ["Leverage and advantages (interpretation)", lev.length ? lev : ["No advantage passes the stated thresholds."]],
      ["Initiative angles (interpretation)", angles.length ? angles : ["No angle passes the stated thresholds."]],
      ["What to watch", watch.length ? watch : ["No notable signal in the atlas data."]],
    ];
    const srcs = ["CEPII, BACI international trade database at product level, release 202601 (HS22, and HS92 for 1995–2024). Gaulier, G. and Zignago, S. (2010), CEPII Working Paper 2010-23. Etalab Open Licence 2.0.",
      "Voeten, E., Strezhnev, A. and Bailey, M., United Nations General Assembly Voting Data / Ideal Points, Harvard Dataverse, doi:10.7910/DVN/LEJUQZ (CC0). Method: Bailey, Strezhnev and Voeten (2017), Journal of Conflict Resolution 61(2).",
      "UNSC Resolutions and Agenda Items, Harvard Dataverse, doi:10.7910/DVN/5EPLTO (CC0); subjects from the UN Digital Library.",
      "Wikidata (CC0): treaties and their parties (P1891, P710; P17 only where fewer than two parties are recorded).",
      "Population: United Nations, World Population Prospects 2024, medium variant", "Income per head: Maddison Project Database",
      "External economy: World Bank, World Development Indicators (CC BY 4.0), latest published year per indicator",
      "Diasporas: United Nations, Population Division, International Migrant Stock 2024 (CC BY 3.0 IGO)",
      `Country profiles and memberships: Wikidata (CC0), as of ${D._meta.profile_date}`, "Heritage, corridors and scenario matrix: al-Atlas al-Shamil engines (depth, knots, experimental foresight lens)"];
    const method = ["Goods trade from BACI: values reconciled between exporter and importer declarations, current US dollars, goods only (no services or investment); latest year 2024.",
      "The UNGA ideal point is a single estimated dimension from roll-call votes: closeness is similarity of voting patterns, not alliance.",
      "The Wikidata treaty record is partial; the UN Treaty Collection is not used because its terms forbid redistribution.",
      "A Security Council resolution “concerns” a state if the state is named in its UN Library subjects or agenda item, not that it condemns it.",
      "World Bank indicators describe each country with the world, not between the two; the year differs by indicator and country.",
      "Diasporas count residents born in another country (UN), not nationality.",
      ...Object.keys(PR).map((k) => RULES_EN[k]).filter(Boolean),
      `Lab thresholds: median-age gap ${G.age_gap} years; “below weight” means a share under ${pctE(G.low_share)} with trade above ${moneyE(G.big_trader_kusd)}; “close” voting ${G.close_unga} or less; “divergent” ${G.far_unga} or more.`];
    const today = new Date().toISOString().slice(0, 10);
    v.innerHTML = `<nav class="crumbs" aria-label="المسار"><a href="#/">الموجز</a><span>›</span><a href="#/rel/${ida}-${idb}">${esc(D.countries[a].ar)} و${esc(D.countries[b].ar)}</a><span>›</span><a href="#/paper/${ida}-${idb}">ورقة المبادرة</a><span>›</span><b>English</b></nav>
      <article class="pp pp-en" lang="en" dir="ltr">
        <header class="pp-h"><div class="pp-k">al-Atlas al-Shamil · Initiative paper</div><h1>${esc(la)} and ${esc(lb)}</h1>
          <p class="pp-m">A reading of the relationship from the atlas's data: trade ${S.Y[1]}, UN voting ${S.lA?.[0] ?? "—"}, profiles ${esc(D._meta.profile_date)} · prepared ${today}</p>
          <div class="pp-acts"><button type="button" class="btn" id="pp-print">Print or save as PDF</button><button type="button" class="btn ghost" id="pp-copy">Copy text</button><button type="button" class="btn ghost" id="pp-dl">Download as text</button><a class="btn ghost" href="#/paper/${ida}-${idb}" lang="ar" dir="rtl">النسخة العربية</a></div></header>
        ${secs.map(([h, lines, html], i) => `<section class="pp-s"><h2><span>${i + 1}</span>${esc(h)}</h2>${html ?? `<ul>${lines.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`}</section>`).join("")}
        <section class="pp-s pp-src"><h2><span>${secs.length + 1}</span>Sources and method</h2><ul>${srcs.map((t) => `<li>${esc(t)}</li>`).join("")}</ul><h3>Method and thresholds</h3><ul>${method.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
          <p class="note">Every sentence is a fixed template applied to the figures in the atlas's files: no generated text. Sections one to seven describe the figures; “Leverage” and “Initiative angles” are an interpretation by stated rules, not a recommendation. “Strengths” and “constraints” are relative to the other side and to the world, by stated thresholds, not an overall assessment of the country. Link: ${esc(location.href)}</p></section>
      </article>`;
    const text = () => [`Initiative paper: ${la} and ${lb} (al-Atlas al-Shamil)`, `Trade ${S.Y[1]} · UN voting ${S.lA?.[0] ?? "—"} · prepared ${today}`, "",
      ...secs.flatMap(([h, lines, , tl], i) => [`${i + 1}. ${h}`, ...(lines ?? tl).map((t) => `- ${t}`), ""]),
      `${secs.length + 1}. Sources and method`, ...srcs.map((t) => `- ${t}`), ...method.map((t) => `- ${t}`), "", `Source: ${location.href}`].join("\n");
    $("#pp-print").addEventListener("click", () => window.print());
    $("#pp-copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText(text()); toast("Copied"); } catch { toast("Copy failed"); } });
    $("#pp-dl").addEventListener("click", () => { const u = URL.createObjectURL(new Blob([text()], { type: "text/plain;charset=utf-8" })); const l = document.createElement("a"); l.href = u; l.download = `initiative-paper-${ida}-${idb}.txt`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); });
    window.scrollTo({ top: 0 });
  }
  const yearLabelEn = (y) => (String(y) === "modern" ? "today" : Number(y) < 0 ? `${-Number(y)} BC` : `${y} AD`);

  // ---------- مرصد الطاقة ----------
  // من web/data/rr/energy.json (scripts/build_reading_room.py): قوائم مرتّبة من مؤشرات البنك الدولي، وسياق الوقائع الكبرى باقتباس مطابق.
  let enRegion = "all";
  const EN_SECS = [
    ["rents", "الأكثر اعتماداً على ريع النفط والغاز", "ريع النفط والغاز معاً، نسبةً من الناتج المحلي: كم من اقتصادها ثروةٌ تُستخرج", (v) => `${v}٪ من الناتج`, 1],
    ["exporters", "الأعلى فائضاً في الطاقة", "بكم يفوق إنتاجها من الطاقة استهلاكها: نسبة إلى استهلاكها هي، لا ترتيب بحجم ما تصدّره", (v) => `فائض ${Math.round(-v)}٪`, -1],
    ["importers", "الأكثر انكشافاً على الطاقة المستوردة", "صافي واردات الطاقة نسبةً من استهلاكها: كلما ارتفع زاد أثر أي انقطاع في الإمداد عليها. وفوق 100٪ تستورد أكثر مما تستهلك لتعيد التصدير أو تموّن السفن (مراكز التجارة والموانئ)", (v) => `تستورد ${Math.round(v)}٪`, 1],
    ["fuel_x", "صادرات رهينة الوقود", "الوقود نسبةً من صادراتها السلعية: كلما ارتفع تبعت ميزانيتها سعر النفط", (v) => `${Math.round(v)}٪ من الصادرات`, 1],
    ["dark", "الأقل حصولاً على الكهرباء", "نسبة السكان الذين يصلهم التيار الكهربائي", (v) => `${Math.round(v)}٪ من السكان`, 1],
    ["renew", "الأعلى حصةً من الطاقة المتجددة", "الطاقة المتجددة نسبةً من الاستهلاك النهائي للطاقة (وتدخل فيها الكتلة الحيوية التقليدية كالحطب في الدول الفقيرة)", (v) => `${Math.round(v)}٪`, 1],
  ];
  async function energy() {
    const EN = await getJson("data/rr/energy.json"), M = D._meta, C = (id) => byId()[id]?.[1];
    const ctx = EN.context.map((x) => `<li><time>${esc(x.date)}</time><div><b>${esc(x.title)}</b><p>${esc(x.ar)} <a href="${esc(x.source)}" target="_blank" rel="noopener">المصدر: ${esc(window.relationsHelpers.srcName(x.source))}</a></p></div></li>`).join("");
    $("#v-energy").innerHTML = `<nav class="crumbs" aria-label="المسار"><a href="#/">الموجز</a><span>›</span><b>مرصد الطاقة</b></nav>
      <h1 class="sec">مرصد الطاقة</h1>
      <p class="lead">من يعيش على النفط والغاز، ومن ينكشف على انقطاعهما، ومن لم يصله التيار بعد. قوائم مرتّبة من بيانات البنك الدولي بين الدول التي يبلغ سكانها مليوناً فأكثر، وكل دولة تفتح ملفها.</p>
      ${ctx ? `<div class="panel en-ctx"><h2>ما يحرّك سوق الطاقة الآن</h2><ol class="en-tl">${ctx}</ol></div>` : ""}
      <div class="filters" id="enf"><button type="button" data-r="all" aria-pressed="${enRegion === "all"}">كل الأقاليم</button>${Object.entries(M.regions).map(([id, ar]) => `<button type="button" data-r="${id}" aria-pressed="${enRegion === id}">${esc(ar)}</button>`).join("")}</div>
      <div class="en-grid" id="en-grid"></div>
      <p class="note">${esc(EN._meta.note)} آخر سنة منشورة تختلف بين المؤشرات: ريع النفط والغاز حتى 2021، والمتجددة حتى 2021–2022، والكهرباء وواردات الطاقة وصادرات الوقود أحدث. السنة بجانب كل رقم.</p>`;
    const draw = () => {
      $("#en-grid").innerHTML = EN_SECS.map(([k, title, sub, fmt, sign]) => {
        const xs = EN.lists[k].filter(([id, v]) => C(id) && (enRegion === "all" || C(id).region === enRegion) && (k === "exporters" ? v < 0 : k === "importers" ? v > 0 : true)).slice(0, 10);
        const mx = Math.max(...xs.map(([, v]) => Math.abs(v)), 1);
        const w = (v) => k === "dark" ? 100 - v : Math.min(100, (Math.abs(v) / mx) * 100);
        return `<section class="panel en-sec" id="en-${k}"><h2>${title}</h2><p class="sub">${sub}</p>${xs.length ? `<ol class="en-list">${xs.map(([id, v, y]) => `<li><a href="#/c/${id}">${shapeSvg(id, C(id).region)}<span>${esc(C(id).ar)}</span></a><span class="en-bar" aria-hidden="true"><i style="width:${w(v).toFixed(0)}%;background:${rc(C(id).region)}"></i></span><b>${fmt(v)}</b><small>${y}</small></li>`).join("")}</ol>` : `<p class="note">لا دول في هذا الإقليم لها هذا المؤشر.</p>`}</section>`;
      }).join("");
    };
    draw();
    $("#enf").addEventListener("click", (e) => { const b = e.target.closest("[data-r]"); if (!b) return; enRegion = b.dataset.r; for (const x of $("#enf").querySelectorAll("[data-r]")) x.setAttribute("aria-pressed", String(x === b)); draw(); });
  }

  // ---------- التكتلات ----------
  // من web/data/rr/blocs.json (scripts/build_reading_room.py): العضوية من ويكي بيانات، والأرقام من ملفات الأطلس.
  const blocsReady = () => getJson("data/rr/blocs.json");
  const nStates = (n) => (n === 1 ? "دولة واحدة" : n === 2 ? "دولتان" : n <= 10 ? `${n} دول` : `${n} دولة`);
  const BLOC_NOTE = "العضوية كما في سجل ويكي بيانات (من الجهتين: «عضو في» على الدولة و«يضم» على المنظمة، بلا العضوية المنتهية ولا المراقبين والمرشحين)، وقد تتأخر عن الواقع أو تخطئ.";
  const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
  async function blocs() {
    const BL = await blocsReady(), all = Object.entries(BL.blocs);
    const card = ([q, b]) => `<a class="card bl-card" href="#/bloc/${q}"><h3>${esc(b.ar)}</h3><p>${nStates(b.members.length)} · تجارتها ${money(b.trade)}${b.intra != null ? ` · بينية ${(b.intra * 100).toFixed(0)}٪` : ""}</p><div class="bl-mem">${b.members.slice(0, 12).map((id) => shapeSvg(id, byId()[id]?.[1].region)).join("")}</div></a>`;
    const rest = all.filter(([q]) => !BL._meta.featured.includes(q)).sort((a, b) => b[1].members.length - a[1].members.length);
    $("#v-blocs").innerHTML = `<nav class="crumbs" aria-label="المسار"><a href="#/">الموجز</a><span>›</span><b>التكتلات</b></nav>
      <h1 class="sec">التكتلات</h1>
      <p class="lead">كل تكتل ومنظمة لها ثلاثة أعضاء فأكثر من دول اليوم: من فيها، ووزنها، وكم من تجارة أعضائها بينهم، وهل يصوّتون معاً في الأمم المتحدة، ومن أقرب غير الأعضاء إليها، وما الإرث الذي يجمع أرضها.</p>
      <h2 class="sec">تكتلات بارزة</h2><div class="cards bl-cards">${BL._meta.featured.map((q) => card([q, BL.blocs[q]])).join("")}</div>
      <h2 class="sec">كل التكتلات (${all.length})</h2>
      <label class="sr" for="bl-q">ابحث في التكتلات</label><input id="bl-q" class="bl-q" type="search" placeholder="ابحث باسم التكتل بالعربية أو الإنجليزية…" autocomplete="off">
      <div class="bl-list" id="bl-list">${rest.map(([q, b]) => `<a href="#/bloc/${q}" data-k="${esc(norm(`${b.ar} ${b.en}`))}"><span>${esc(b.ar)}</span><small>${nStates(b.members.length)}${b.partial ? " · سجل ناقص" : ""}</small></a>`).join("")}</div>
      <p class="note">${esc(BLOC_NOTE)} «البارزة» اختيار تحريري معلن من التكتلات السياسية والاقتصادية والأمنية.</p>`;
    $("#bl-q").addEventListener("input", (e) => { const v = norm(e.target.value); for (const a of document.querySelectorAll("#bl-list a")) a.hidden = !!v && !a.dataset.k.includes(v); });
  }
  async function bloc(q) {
    const BL = await blocsReady(), b = BL.blocs[q], v = $("#v-bloc");
    if (!b) { v.innerHTML = `<p class="lead" style="margin-top:30px">لا تكتل بهذا المعرّف في السجل.</p>`; return; }
    setTitle(`${b.ar}: تكتل`);
    const all = Object.values(BL.blocs), C = (id) => byId()[id]?.[1];
    const base = all.filter((x) => !x.partial); // التكتلات التي سجلها يمثّلها: وحدها أساس المقارنة
    const sds = base.filter((x) => x.unga && x.unga[2] >= 3).map((x) => x.unga[1]);
    const cohesion = !b.partial && b.unga && b.unga[2] >= 3 ? sds.filter((x) => x > b.unga[1]).length / sds.length : null;
    const medIntra = median(base.map((x) => x.intra).filter((x) => x != null));
    const names = (lst) => lst.map(([id]) => C(id)?.ar ?? id).join("، ");
    const S = D._meta.scenarios, scs = Object.entries(b.sc).sort((x, y) => y[1] - x[1]);
    const bluf = [
      b.verified && `قائمة أعضائها مطابقة لمصدر موثّق في ${b.verified.checked}${b.verified.note ? `: ${b.verified.note}` : ""}.`,
      b.partial && `تنبيه: سجل أعضائها في ويكي بيانات ناقص (${b.partial}). فكل ما يلي عن أعضائها المسجّلين وحدهم، ولا يصف المنظمة، ولا يُقارن بغيرها.`,
      `تضم ${nStates(b.members.length)} في السجل، سكانها ${big(b.pop)}، وتجارتها السلعية ${money(b.trade)} (${D._meta.trade_year}).`,
      !b.partial && b.intra != null && `تجارتها البينية ${(b.intra * 100).toFixed(1)}٪ من مجموع تجارة أعضائها، ${b.intra >= medIntra ? "فوق" : "دون"} الوسيط بين التكتلات (${(medIntra * 100).toFixed(1)}٪).`,
      cohesion != null && `في الجمعية العامة: انحراف مواقف أعضائها ${b.unga[1].toFixed(2)}، فهي أكثر تماسكاً في التصويت من ${Math.round(cohesion * 100)}٪ من التكتلات.${b.far.length ? ` وأبعد أعضائها عن مركزها: ${names(b.far.slice(0, 2))}.` : ""}`,
      b.partners.length && `أكبر شركائها التجاريين من خارجها: ${b.partners.slice(0, 3).map(([id, t]) => `${C(id)?.ar ?? id} (${money(t)})`).join("، ")}.`,
      b.near.length && `أقرب غير الأعضاء إلى مركزها في التصويت: ${names(b.near.slice(0, 4))}.`,
      b.heritage.length && `الإرث: ${b.heritage.slice(0, 2).map(([k, n, y]) => `حكم ${ent(k)?.ar ?? k} أرض ${n} من أعضائها (${yearText(y)})`).join("، و")}.`,
      scs.length && `على مصفوفة السيناريوهات (تجريبية): ${scs.map(([id, n]) => `${n} في «${S.find((s) => s.id === id)?.name ?? id}»`).join("، ")}.`,
    ].filter(Boolean);
    // شريط التصويت: الأعضاء نقاط ممتلئة، وأقرب غير الأعضاء نقاط مفرغة، والمركز خط
    const pts = b.members.map((id) => [id, C(id)?.unga]).filter(([, u]) => u != null), outs = b.near.map(([id]) => [id, C(id)?.unga]).filter(([, u]) => u != null);
    const us = [...pts, ...outs].map(([, u]) => u), lo = Math.min(...us, b.unga?.[0] ?? 0) - 0.2, hi = Math.max(...us, b.unga?.[0] ?? 0) + 0.2;
    const X = (u) => 12 + ((hi - u) / (hi - lo)) * 496;
    const strip = pts.length ? `<svg class="bl-strip" viewBox="0 0 520 56" role="img" aria-label="مواقع الأعضاء في تصويت الجمعية العامة">
      <line x1="12" x2="508" y1="28" y2="28" class="rl-zero"/>${b.unga ? `<line x1="${X(b.unga[0]).toFixed(1)}" x2="${X(b.unga[0]).toFixed(1)}" y1="8" y2="48" class="bl-mean"/>` : ""}
      ${outs.map(([id, u]) => `<circle cx="${X(u).toFixed(1)}" cy="28" r="5" class="bl-out"><title>${esc(C(id)?.ar ?? id)} (من خارجها) ${u.toFixed(2)}</title></circle>`).join("")}
      ${pts.map(([id, u]) => `<circle cx="${X(u).toFixed(1)}" cy="28" r="5.5" class="bl-in" style="fill:${rc(C(id)?.region)}"><title>${esc(C(id)?.ar ?? id)} ${u.toFixed(2)}</title></circle>`).join("")}
</svg>
      <div class="rl-legend"><span class="bl-k in"></span>عضو<span class="bl-k out"></span>أقرب غير الأعضاء<span class="bl-k mean"></span>مركز التكتل<small> · يساراً الأقرب إلى مواقف الغرب</small></div>` : `<p class="note">لا تقديرات تصويت لأعضائها.</p>`;
    const mx = Math.max(...b.partners.map(([, t]) => t), 1);
    const rows = b.members.map((id) => C(id)).filter(Boolean);
    v.innerHTML = `<nav class="crumbs" aria-label="المسار"><a href="#/">الموجز</a><span>›</span><a href="#/blocs">التكتلات</a><span>›</span><b>${esc(b.ar)}</b></nav>
      <h1 class="sec">${esc(b.ar)}</h1><p class="lead" lang="en" dir="ltr" style="text-align:right">${esc(b.en)}</p>
      <div class="bluf"><span class="k">الخلاصة أولاً</span>${bluf.map((l) => `<p>${esc(l)}</p>`).join("")}</div>
      <div class="two">
        <div class="panel"><h2>التماسك في التصويت ${help("unga")}</h2>${strip}</div>
        <div class="panel"><h2>أكبر شركائها من خارجها</h2><div class="bars wide">${b.partners.map(([id, t]) => `<div class="bar"><a href="#/c/${id}">${esc(C(id)?.ar ?? id)}</a><div><i style="width:${((t / mx) * 100).toFixed(0)}%"></i></div><b>${money(t)}</b></div>`).join("") || `<p class="note">لا تجارة مسجّلة.</p>`}</div><p class="note">مجموع تجارة الأعضاء مع الشريك، الاتجاهان معاً (BACI ${D._meta.trade_year}).</p></div>
      </div>
      <div class="panel"><h2>الأعضاء (${rows.length})</h2><div class="bl-tbl" role="table" aria-label="أعضاء التكتل">
        <div class="bl-tr bl-th" role="row"><span role="columnheader">الدولة</span><span role="columnheader">السكان</span><span role="columnheader">التجارة</span><span role="columnheader">التصويت</span><span role="columnheader">المصفوفة</span></div>
        ${rows.map((c) => `<div class="bl-tr" role="row"><span role="cell"><a href="#/c/${c.id}">${esc(c.ar)}</a>${b.verified?.suspended?.includes(c.id) ? ` <small class="open-m">معلّقة</small>` : ""}</span><span role="cell">${c.pop ? big(c.pop[0]) : "—"}</span><span role="cell">${money(c.trade)}</span><span role="cell">${c.unga == null ? "—" : ltr(c.unga.toFixed(2))}</span><span role="cell">${scChip(c)}</span></div>`).join("")}</div></div>
      ${b.heritage.length ? `<div class="panel"><h2>الإرث الذي يجمع أرضها</h2><div class="chips">${b.heritage.map(([k, n, y]) => `<span class="chip">${esc(ent(k)?.ar ?? k)} <small>${n} من الأعضاء · ${esc(yearText(y))}</small></span>`).join("")}</div><p class="note">الكيان السياسي الذي غطّى ربع أرض العضو فأكثر في خريطة من خرائط الأطلس. واقعة تحليلية لا دعوى حق.</p></div>` : ""}
      ${b.verified ? `<p class="note">مصدر قائمة الأعضاء: <a href="${esc(b.verified.source)}" target="_blank" rel="noopener">${esc(decodeURIComponent(b.verified.source.split("/wiki/")[1] ?? b.verified.source).replace(/_/g, " "))}</a> (ويكيبيديا، CC BY-SA 4.0)، بتاريخ ${esc(b.verified.checked)}، واقتباسه في scripts/config/org_verified.json.${b.verified.official ? ` ومؤكَّدة من <a href="${esc(b.verified.official.url)}" target="_blank" rel="noopener">الموقع الرسمي</a> في ${esc(b.verified.official.checked)}.` : ""}</p>` : ""}
      <p class="note">${esc(BLOC_NOTE)} «التماسك»: الانحراف المعياري لنقاط الأعضاء المثالية في آخر دورة، مقارناً بكل التكتلات التي لها ثلاثة أعضاء بتقديرات. «البينية»: تجارة الأعضاء بعضهم مع بعض من مجموع تجارتهم.</p>`;
    window.scrollTo({ top: 0 });
  }

  // ---------- المنهج والمصادر ----------
  // أسماء عربية يبحث بها القارئ عن مصدر اسمه في السجل لاتيني
  const SRC_AR = [[/maddison/i, "ماديسون دخل الفرد الناتج"], [/baci|cepii/i, "باسي التجارة السلعية"], [/ideal|voeten/i, "التصويت الجمعية العامة فوتن"], [/world ?bank|wdi/i, "البنك الدولي"], [/united nations|\bun\b|wpp|undesa/i, "الأمم المتحدة السكان"], [/ucdp|prio/i, "أوبسالا النزاعات"], [/wikidata/i, "ويكي بيانات"], [/wikisource/i, "ويكي مصدر"], [/seshat/i, "سشات"], [/natural ?earth/i, "ناتشورال إيرث الحدود"], [/oecd/i, "منظمة التعاون الاقتصادي المساعدات"]];
  async function method() {
    const SRC = await getJson("data/rr/sources.json");
    const tiers = { A: "ترخيص مفتوح", B: "مرخّصة أو بإذن مكتوب", C: "مرجع فقط بلا استخراج" };
    const tools = [
      ["ملف الدولة", "أرقامها (السكان من الأمم المتحدة، ونمو دخل الفرد من ماديسون، والتجارة من BACI، والتصويت من تقديرات Voeten، والاستثمار والتحويلات والخدمات والسياحة والطاقة من مؤشرات التنمية العالمية للبنك الدولي، والجاليات من رصيد المهاجرين الدولي للأمم المتحدة)، ونظامها وتكتلاتها من ويكي بيانات، وبصمة إرثها من خرائط الأطلس التاريخية، وموقعها على مصفوفة السيناريوهات التجريبية، والسنن والشواهد الموثّقة على أرضها."],
      ["مختبر العلاقات", "العلاقة بين دولتين: التجارة في الاتجاهين وتاريخها منذ 1995، والتصويت في الجمعية العامة عبر السنين، والمعاهدات المشتركة في سجل ويكي بيانات، وقرارات مجلس الأمن، والتكتلات، والإرث المشترك. الخلاصة وزوايا المبادرة قوالب ثابتة بعتبات معلنة."],
      ["مقارنة المرشحين", "دولة وحتى أربعة مرشحين على الأبعاد نفسها، كل بُعد مرتب وحده بلا مؤشر مركّب ولا أوزان."],
      ["ورقة المبادرة", "وثيقة مطبوعة عن علاقة: القوة والقيود والثغرات والامتيازات قواعد بعتبات تُطبع في قسم المنهج من الورقة نفسها."],
      ["التكتلات", "العضوية من ويكي بيانات، والوزن والتجارة البينية والتماسك في التصويت والإرث محسوبة من ملفات الأطلس."],
      ["المدار وجدار الذاكرة", "المدار يرسم علاقات دولة واحدة بالتصويت والتجارة والإرث؛ والجدار يرسم من حكم أرض كل دولة في أربع عشرة خريطة من 4000 ق.م إلى اليوم."],
      ["مصفوفة السيناريوهات (تجريبية)", "موقع كل دولة رتبةٌ بين دول اليوم على محورين: هل تحفظ الدولة الأمن؟ وهل التبادل متصل؟ ليست حكماً مطلقاً ولا تنبؤاً، ونتيجة اختبارها على الماضي في قسم «هل يتنبأ الأطلس؟»."],
      ["السنن والشواهد (في الخريطة)", "سنن ابن خلدون فرضيات تُختبر لا قوانين، ولكل منها نصها العربي المطابق للمقدمة وشواهد مؤيدة ومقيِّدة؛ وكل شاهد مطابق لنص مصدره باقتباسه."],
    ];
    const rules = ["لا ادعاء بلا اقتباس مطابق لنص مصدره، ولا رقم مكتوب يدوياً: كل رقم من ملف مسجّل بتجزئته وسكربت معلن.",
      "الشواهد راجعها نموذج ذكاء اصطناعي بتقييمين مستقلين بتكليف صاحب المشروع، ولم يحكّمها مؤرخ بعد. فارجع إلى المصدر قبل أن تستشهد بها في بحث.", "السنن فرضيات لا قوانين، والشاهد المقيِّد لا يُحذف لأنه يُضعفها.", "كل ادعاء منسوب إلى قائله ومحاط بالتحفظ، وعدم اليقين يُكتب صراحة.",
      "الأطلس تحليل لا نبوءة ولا توصية، والإرث المشترك واقعة تحليلية لا دعوى حق.", "لا تُنشر مادة قبل تسجيل ترخيصها."];
    const limits = ["التجارة بين دولتين سلعية وحدها، وأحدث سنة 2024. والخدمات والاستثمار والتحويلات أرقام للدولة كلها مع العالم (البنك الدولي)، لا بين دولتين؛ وسنة كل مؤشر آخر سنة منشورة له، فتختلف بين الدول.",
      "الجاليات عدد المقيمين المولودين في بلد آخر (الأمم المتحدة)، لا الجنسية ولا العمالة المؤقتة وحدها، وتقديرات بعض الدول منمذجة.", "سجل المعاهدات من ويكي بيانات جزئي: غياب معاهدة منه لا يعني غيابها؛ ومجموعة معاهدات الأمم المتحدة لا تُستعمل لأن شروطها تمنع إعادة التوزيع.",
      "العضويات من ويكي بيانات قد تتأخر أو تخطئ.", "التصويت بُعد واحد مقدَّر: التقارب فيه تقارب نمط لا تحالف.", "المصفوفة تجريبية، ومواقع الدول فيها رتب نسبية.", "الخرائط التاريخية تبسيط لحدود متحركة، وأسماء بعض كياناتها تعريب تقديري معلن."];
    const byT = {}; for (const s of SRC.sources) (byT[s.tier] ??= []).push(s);
    const BT = D._meta.backtest, hu = (v, c) => `${v}<small>${c[0] === c[1] ? "" : `${c[0]}–${c[1]}`}</small>`;
    const bt = BT ? `<h2 class="sec" id="mt-backtest">هل يتنبأ الأطلس؟ اختبار على الماضي</h2>
      <p class="lead"><b>${esc(BT.head)}</b></p>
      <ul class="mt-list">${BT.lines.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      <div class="bt-wrap"><table class="bt-t"><caption>كم مرة من كل 100 مقارنة نالت الدولة التي شهدت نزاعاً في ${esc(BT.span)} خطراً أعلى؟ الأصغر تحته فاصل الثقة 95٪.</caption>
        <thead><tr><th>طريقة التوقع</th><th>أي نزاع</th><th>نزاع جديد</th><th>خطأ الاحتمال</th></tr></thead>
        <tbody>${BT.rows.map((r) => `<tr${r.id === "lens" ? ' class="on"' : ""}><th>${esc(r.ar)}</th><td>${hu(r.all, r.all_ci)}</td><td>${hu(r.new, r.new_ci)}</td><td>${r.brier.toFixed(3)}</td></tr>`).join("")}</tbody></table></div>
      <p class="note">خطأ الاحتمال (Brier) لأي نزاع: الأقل أفضل. سُجّلت قاعدة الحكم في ${esc(BT.registered)} قبل رؤية النتائج، والصفان الأخيران استكشافيان أُضيفا بعدها. والبيانات منقّحة لاحقاً والمنهج صُمّم بعد الأحداث، فالاختبار أسهل من الواقع. <a href="https://github.com/aabdulladel-bot/al-atlas-al-shamil/blob/main/analysis/backtest/REPORT.md" rel="noopener" target="_blank">التقرير الكامل وكل النوافذ</a>.</p>` : "";
    $("#v-method").innerHTML = `<nav class="crumbs" aria-label="المسار"><a href="#/">الموجز</a><span>›</span><b>المنهج والمصادر</b></nav>
      <h1 class="sec">المنهج والمصادر</h1><p class="lead">كيف يُبنى كل ما في الأطلس، وما حدوده، ومن أين يأتي كل رقم.</p>
      <h2 class="sec">قواعد لا تُكسر</h2><ul class="mt-list">${rules.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      ${bt}
      <h2 class="sec">كيف تعمل الأدوات</h2><div class="cards mt-tools">${tools.map(([t, d]) => `<div class="card"><h3>${esc(t)}</h3><p>${esc(d)}</p></div>`).join("")}</div>
      <h2 class="sec">حدود معروفة</h2><ul class="mt-list">${limits.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      <h2 class="sec">المصادر (${SRC.sources.length})</h2>
      <label class="sr" for="mt-q">ابحث في المصادر</label><input id="mt-q" class="bl-q" type="search" placeholder="ابحث في المصادر…" autocomplete="off"><p class="note" id="mt-none" hidden>لا مصدر بهذا الاسم. جرّب الاسم بلغته الأصلية (Maddison مثلاً) أو كلمة أقصر.</p>
      ${Object.keys(tiers).filter((t) => byT[t]).map((t) => `<h3 class="mt-tier">الطبقة ${t}: ${tiers[t]} (${byT[t].length})</h3><div class="mt-src">${byT[t].map((s) => `<div class="mt-s" data-k="${esc(norm(`${s.attribution} ${s.license} ${s.id} ${SRC_AR.filter(([re]) => re.test(`${s.id} ${s.attribution}`)).map(([, ar]) => ar).join(" ")}`))}"><b>${s.landing ? `<a href="${esc(s.landing)}" rel="noopener" target="_blank">${esc(s.attribution)}</a>` : esc(s.attribution)}</b><small>${esc(s.license ?? "")}${s.verified ? ` · تحقق ${esc(s.verified)}` : ""}</small></div>`).join("")}</div>`).join("")}
      <p class="note">السجل الكامل بتجزئات الملفات في <a href="https://github.com/aabdulladel-bot/al-atlas-al-shamil/blob/main/sources/manifest.json" rel="noopener" target="_blank">sources/manifest.json</a>، وتراخيص المواد المنشورة في <a href="https://github.com/aabdulladel-bot/al-atlas-al-shamil/blob/main/LICENSES.md" rel="noopener" target="_blank">LICENSES.md</a>.</p>`;
    $("#mt-q").addEventListener("input", (e) => { const q = norm(e.target.value); let n = 0; for (const el of document.querySelectorAll(".mt-s")) { el.hidden = !!q && !el.dataset.k.includes(q); if (!el.hidden) n++; } $("#mt-none").hidden = n > 0; });
  }

  // ---------- ما الذي تغيّر؟ ----------
  // من web/data/rr/changes.json (scripts/refresh_data.py): تغيّرات ملامح الدول وعضوياتها وسنوات المؤشرات بين تحديث وآخر
  const changesReady = () => getJson("data/rr/changes.json");
  const KIND = { gov: ["الحكم", "var(--warm)"], join: ["انضمام", "var(--accent)"], leave: ["خروج", "var(--rose)"] };
  const ECON_AR = { gdp: "الناتج المحلي", trade_gdp: "التجارة من الناتج", fdi_in: "الاستثمار الوارد", fdi_out: "الاستثمار الصادر", remit_in: "التحويلات المستلمة", remit_out: "التحويلات المدفوعة", remit_gdp: "التحويلات من الناتج", svc_x: "صادرات الخدمات", svc_m: "واردات الخدمات", tourism: "إيرادات السفر", energy_imp: "الطاقة", fuel_x: "الوقود من الصادرات", fuel_m: "الوقود من الواردات", oda: "المساعدات", migrants: "المهاجرون", oil_rent: "ريع النفط", gas_rent: "ريع الغاز", elec: "الحصول على الكهرباء", renew: "الطاقة المتجددة" };
  async function changes() {
    const [C, V] = await Promise.all([changesReady().catch(() => ({ runs: [] })), getJson("data/rr/verified.json").catch(() => ({ items: [] }))]);
    const runs = C.runs || [], fixes = V.items || [];
    // التصحيحات الموثّقة أولاً: أهم ما تغيّر في العالم قد يتأخر عنه سجل ويكي بيانات أشهراً (خروج الإمارات من أوبك)
    const fixHtml = fixes.length ? `<section class="panel ch-run"><h2>تصحيحات موثّقة (${fixes.length})</h2>
        <p class="note">ما تأخر عنه سجل ويكي بيانات فصُحّح في الأطلس بمصدر واقتباس مطابق، الأحدث أولاً.</p>
        <ul class="ch-list">${fixes.map((x) => `<li><span class="ch-k" style="--c:${x.kind === "gov" ? "var(--warm)" : "var(--accent)"}">${x.kind === "gov" ? "الحكم" : "التكتلات"}</span><a href="${x.kind === "gov" ? `#/c/${esc(x.id)}` : `#/bloc/${esc(x.q)}`}"><b>${esc(x.title)}</b></a>: ${esc(x.text)} <small>(${esc(x.date)} · <a href="${esc(x.source)}" target="_blank" rel="noopener">المصدر</a>${x.official ? ` · <a href="${esc(x.official)}" target="_blank" rel="noopener">الموقع الرسمي</a>` : ""})</small></li>`).join("")}</ul></section>` : "";
    $("#v-changes").innerHTML = `<nav class="crumbs" aria-label="المسار"><a href="#/">الموجز</a><span>›</span><b>ما الذي تغيّر؟</b></nav>
      <h1 class="sec">ما الذي تغيّر؟</h1>
      <p class="lead">يُحدَّث الأطلس شهرياً من المصادر سريعة التغيّر: ملامح الدول وعضوياتها من ويكي بيانات، ومؤشرات البنك الدولي، والمساعدات الإنمائية من OECD. هنا ما تغيّر بين تحديث وآخر: من تبدّل في الحكم، ومن انضم إلى تكتل أو خرج منه، وأي المؤشرات صدرت لها أرقام سنة جديدة.</p>
      ${fixHtml}
      ${runs.length ? runs.map((r) => `<section class="panel ch-run"><h2>تحديث ${esc(r.date)}</h2>
        <p class="note">المصادر التي تغيّرت ملفاتها: ${r.sources.length ? r.sources.map(esc).join("، ") : "لا شيء"}${Object.keys(r.econ_new_year || {}).length ? ` · أرقام سنة جديدة: ${Object.entries(r.econ_new_year).map(([k, n]) => `${esc(ECON_AR[k] ?? k)} (${n} دولة)`).join("، ")}` : ""}</p>
        ${r.items.length ? `<ul class="ch-list">${r.items.map((it) => `<li><span class="ch-k" style="--c:${KIND[it.kind]?.[1] ?? "var(--muted)"}">${esc(KIND[it.kind]?.[0] ?? it.kind)}</span>${it.id ? `<a href="#/c/${esc(it.id)}">${esc(it.text)}</a>` : `<span>${esc(it.text)}</span>`}</li>`).join("")}</ul>` : `<p class="note">لا تغيّر في ملامح الدول ولا في عضوياتها.</p>`}</section>`).join("")
        : `<div class="panel"><p class="note">لا تحديث دورياً بعد. أول تحديث آلي في اليوم الثالث من الشهر القادم، ويُراجَع في طلب دمج قبل نشره.</p></div>`}
      <p class="note">التغيّر تغيّر في السجل: قد يتأخر عن الواقع أو يسبقه، والعضويات من ويكي بيانات. ولا يُنشر تحديث قبل مراجعته ونجاح فحوصه.</p>`;
  }

  // ---------- التنقل ----------
  const rendered = new Set();
  async function route() {
    await ready;
    // المعرّفات بالحروف الكبيرة: #/c/egy يصير #/c/EGY بدل أن يسقط إلى الموجز
    const up = location.hash.replace(/^(#\/(?:c|orbit|paper|paper-en|rel|compare)\/)([a-z0-9,/-]+)$/i, (_, p, ids) => p + ids.toUpperCase());
    if (up !== location.hash) { history.replaceState(null, "", up); }
    const h = up;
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
    if ((m = h.match(/^#\/paper-en\/([A-Z0-9]{3})-([A-Z0-9]{3})$/))) {
      show("paper");
      const x = byId()[m[1]]?.[1].en, y = byId()[m[2]]?.[1].en; document.title = x && y ? `${x} and ${y}: initiative paper · al-Atlas al-Shamil` : "Initiative paper · al-Atlas al-Shamil";
      return paperEn(m[1], m[2]);
    }
    if ((m = h.match(/^#\/paper\/([A-Z0-9]{3})-([A-Z0-9]{3})$/))) {
      show("paper");
      const x = byId()[m[1]]?.[1].ar, y = byId()[m[2]]?.[1].ar; setTitle(x && y ? `${x} و${y}: ورقة مبادرة` : "ورقة مبادرة");
      return paper(m[1], m[2]);
    }
    if ((m = h.match(/^#\/compare(?:\/([A-Z0-9]{3})?(?:\/([A-Z0-9,]*))?)?$/))) {
      show("compare");
      const hid = m[1] ?? (m[2] === undefined ? "SAU" : ""), cs = m[2] === undefined && !m[1] ? ["EGY", "TUR", "IDN"] : (m[2] || "").split(",").filter(Boolean);
      const hn = byId()[hid]?.[1].ar; setTitle(hn ? `${hn}: مقارنة المرشحين` : "مقارنة المرشحين");
      return compare(hid, cs);
    }
    if (h === "#/blocs") { show("blocs"); setTitle("التكتلات"); if (!rendered.has("blocs")) { await blocs(); rendered.add("blocs"); } return; }
    if ((m = h.match(/^#\/bloc\/(Q\d+)$/))) { show("bloc"); return bloc(m[1]); }
    if (h === "#/energy") { show("energy"); setTitle("مرصد الطاقة"); if (!rendered.has("energy")) { await energy(); rendered.add("energy"); } return; }
    if (h === "#/changes") { show("changes"); setTitle("ما الذي تغيّر؟"); if (!rendered.has("changes")) { await changes(); rendered.add("changes"); } return; }
    if (h === "#/method") { show("method"); setTitle("المنهج والمصادر"); if (!rendered.has("method")) { await method(); rendered.add("method"); } return; }
    if (h === "#/countries") { show("countries"); setTitle("الدول"); if (!rendered.has("countries")) { countries(); rendered.add("countries"); } return; }
    if (h === "#/wall") { show("wall"); setTitle("جدار الذاكرة"); if (!rendered.has("wall")) { wall(); rendered.add("wall"); } return; }
    show("brief"); setTitle("");
  }
  // عنوان لكل عرض: يظهر في التبويب وفي السجل وعند المشاركة
  function setTitle(t) { document.title = t ? `${t} · الأطلس الشامل` : "الأطلس الشامل: اقرأ العالم"; }
  let shownView = null;
  function show(v) {
    // صفحة جديدة تبدأ من أولها، لا من موضع التمرير في الصفحة السابقة
    if (shownView && shownView !== v) window.scrollTo({ top: 0 });
    shownView = v;
    if (v === "brief" && !rendered.has("brief")) { brief(); rendered.add("brief"); }
    for (const s of document.querySelectorAll(".view")) s.hidden = s.id !== `v-${v}`;
    const navKey = v === "dossier" ? "countries" : v === "paper" ? "compare" : v === "bloc" ? "blocs" : v;
    for (const a of document.querySelectorAll(".nav [data-v], .tabs [data-v]")) { if (a.dataset.v === navKey) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
    peek.hidden = true;
    const rel = document.getElementById("rel");
    if (rel && !rel.hidden && !location.hash.match(/rel/)) rel.hidden = true, document.body.classList.remove("rel-open");
    hideTip();
  }
  // فشل تحميل بيانات صفحة (شبكة، أو ملف ناقص): رسالة في الصفحة نفسها بدل صفحة فارغة أو «جارٍ…» لا ينتهي
  const failMsg = `<p class="lead" style="margin-top:30px">تعذّر تحميل بيانات هذه الصفحة. تحقّق من الاتصال وأعد تحميلها.</p>`;
  const safeRoute = () => route().catch(() => { const v = document.querySelector(".view:not([hidden])"); if (v) v.innerHTML = failMsg; });
  window.addEventListener("hashchange", safeRoute);
  document.getElementById("skip")?.addEventListener("click", () => { const m = document.getElementById("main"); if (m) { m.tabIndex = -1; m.focus(); } });
  ready.then(() => { search(); safeRoute(); }, () => { const m = document.getElementById("main"); if (m) m.innerHTML = failMsg; });
})();
