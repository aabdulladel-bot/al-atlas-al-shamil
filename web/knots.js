// سجل العُقد في الواجهة: طبقة المضائق والبرازخ والممرات على الخريطة، وبطاقة كل عقدة، وقسم العُقد في تبويب «قراءة».
// يعرض ما بناه scripts/build_knots.py (web/data/knots.json): الحائز في كل خريطة، وانفراده أو مشاركته، وتبدّل الحيازة،
// وأطول حيازة، واختبار ارتباط الحيازة بالتوسّع. لا يحسب ولا يكتب نصاً من عنده.
// يعتمد على ما في app.js: getJson، وescapeHtml، وyearText، وtime، وmap، وopenCard، وpointerOn، وsetVis، وwanted، وloadBorders.
(function () {
  let K = null, ready = null;
  const esc = (t) => escapeHtml(String(t ?? ""));
  const load = () => (ready ??= getJson("data/knots.json").then((d) => { K = d; return d; }).catch(() => null));
  const nameOf = (k) => (k ? (K.entities[k]?.ar || K.entities[k]?.en || k) : "—");
  const hue = (k) => { let h = 0; for (const ch of String(k)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
  const keyNow = () => String(time.key);

  // طبقة الخريطة: نقطة لكل عقدة، تُضاف عند أول تشغيل من لوحة الطبقات
  let layerReady = null;
  // إن فشلت الإضافة (كأن يكون نمط الخريطة قيد التحميل) لا يُحفظ الفشل: يُعاد المحاولة في الطلب التالي
  window.ensureKnots = () => (layerReady ??= load().then((d) => {
    if (!d) { layerReady = null; return false; }
    if (map.getSource("knots")) return true;
    const fc = { type: "FeatureCollection", features: d.knots.map((k) => ({ type: "Feature", geometry: { type: "Point", coordinates: [k.lon, k.lat] }, properties: { id: k.id, ar: k.ar, kind: k.kind } })) };
    map.addSource("knots", { type: "geojson", data: fc });
    map.addLayer({ id: "knots-circle", type: "circle", source: "knots", layout: { visibility: "none" },
      paint: { "circle-radius": 6.5, "circle-color": "#2ed3b7", "circle-stroke-color": "#0b1020", "circle-stroke-width": 2, "circle-opacity": 0.95 } });
    pointerOn("knots-circle");
    map.on("click", "knots-circle", (e) => openKnot(e.features[0].properties.id));
    if (typeof setLayerCount === "function") setLayerCount("knots", String(d.knots.length));
    return true;
  }).catch(() => { layerReady = null; return false; }));

  // اسم لا يخص سنة الخريطة: سجله في ويكي بيانات يبدأ بعدها أو ينتهي قبلها، أو هو اسم دولة اليوم بلا سجل لتلك السنة
  const lateNote = (labels, now, cur) => cur.map(([e]) => nameNote((labels?.labels ?? []).find((l) => l.en === K.entities[e]?.en), now)).filter(Boolean)[0];
  async function knotNow(k) {
    const now = keyNow(), cur = k.years[now] ?? [], late = lateNote(await labelData(now), now, cur);
    return cur.length
      ? `<p class="kn-cur">${now === "modern" ? "" : "في "}${esc(yearText(now))}: ${cur.map(([e, s]) => `<b>${esc(nameOf(e))}</b> ${Math.round(s * 100)}٪`).join("، ")} <small>${k.sole[now] ? "منفرد بها" : "حيازة مشتركة"}</small></p>${late ? `<p class="sub">${esc(late)}</p>` : ""}`
      : `<p class="sub">لا يابسة مسمّاة حولها في ${esc(yearText(now))}.</p>`;
  }
  // تتغيّر سنة الخريطة والبطاقة مفتوحة: يتغيّر سطرها وعلامة خانتها معها
  window.knotsOnTime = async () => {
    const box = document.querySelector("[data-knot-now]"), k = box && K?.knots.find((x) => x.id === box.dataset.knotNow);
    if (!k) return;
    const now = keyNow();
    for (const b of box.closest(".card-sec").querySelectorAll(".dp-cell")) b.classList.toggle("kn-now", b.dataset.year === now);
    const h = await knotNow(k);
    if (box.isConnected && keyNow() === now) box.innerHTML = h;
  };

  function knotHtml(k, nowHtml) {
    const Y = K._meta.years, now = keyNow();
    const strip = Y.map((y) => {
      const h = k.holder[y], pol = h && K.entities[h]?.political, row = k.years[y];
      const tip = h ? `${yearText(y)}: ${row.map(([e, s]) => `${nameOf(e)} ${Math.round(s * 100)}٪`).join("، ")}${k.sole[y] ? " (منفرد)" : " (مشترك)"}` : `${yearText(y)}: لا يابسة مسمّاة حولها`;
      return `<button type="button" class="dp-cell${h ? (pol ? " pol" : " ppl") : " none"}${y === now ? " kn-now" : ""}" data-year="${esc(y)}" style="${h ? `--h:${hue(h)}` : ""}" title="${esc(tip)}" aria-label="${esc(tip)}"><i></i><span>${esc(y === "modern" ? "اليوم" : String(y).startsWith("-") ? `${-y}ق` : y)}</span></button>`;
    }).join("");
    const curHtml = `<div data-knot-now="${esc(k.id)}" aria-live="polite">${nowHtml}</div>`;
    const list = `<details class="dp-about"><summary>الحائزون بالأسماء (${Y.length} خريطة)</summary><ul>${Y.map((y) => `<li>${esc(yearText(y))}: ${(k.years[y] ?? []).map(([e, s]) => `${esc(nameOf(e))} ${Math.round(s * 100)}٪`).join("، ") || "لا يابسة مسمّاة"}</li>`).join("")}</ul></details>`;
    const longest = k.longest && k.longest[1] > 1 ? `<p class="dp-run">أطول حيازة: <b>${esc(nameOf(k.longest[0]))}</b> في ${k.longest[1]} خرائط متتالية (${esc(yearText(k.longest[2]))}–${esc(yearText(k.longest[3]))}).</p>` : "";
    const prec = k.precedent ? `<p class="sub">لهذه العقدة سوابق موثّقة بنصوصها في لوحة السوابق.</p>` : "";
    return `<header class="card-head"><h2>${esc(k.ar)}</h2><div class="chips"><span class="chip">${esc(K._meta.kinds_ar[k.kind])}</span><span class="chip">دائرة ${k.radius_km} كم</span><span class="chip">تبدّلات الحائز: ${k.changes}</span><span class="chip">حائزون سياسيون: ${k.holders}</span></div></header>
      <section class="card-sec"><h3>من حازها عبر الخرائط</h3><p class="sub">الحائز من يملك ${Math.round(K._meta.holder_share * 100)}٪ فأكثر من اليابسة المسمّاة في الدائرة، ومنفرد إن ملك ${Math.round(K._meta.sole_share * 100)}٪. اضغط خريطة لتنتقل إليها. <b>المقيس اليابسة لا البحر:</b> أسطول أجنبي أو حصن على جزيرة لا يظهر هنا.</p>
      <div class="dp-strip" style="--n:${Y.length}" role="group" aria-label="الحائز في كل خريطة">${strip}</div>${curHtml}${list}${longest}${prec}</section>
      ${testHtml()}
      <section class="card-sec"><details class="dp-about"><summary>المنهج والافتراضات</summary><ul>${K._meta.assumptions.map((a) => `<li>${esc(a)}</li>`).join("")}</ul><p class="sub">الإحداثيات من ويكي بيانات (CC0) ${esc(k.qid)}، والحدود من Historical Basemaps (GPL-3) وNatural Earth (ملك عام).</p></details></section>`;
  }

  // اختبار «من يملك العقدة يتوسّع»: بقاء الحائزين وتوسّعهم وانكماشهم مقابل غيرهم من طبقة الحجم نفسها
  function testHtml() {
    const fmtBin = ([lo, hi]) => (hi ? `${Math.round(lo / 1000)}–${Math.round(hi / 1000)} ألف كم²` : `${Math.round(lo / 1e6)} مليون كم² فأكثر`);
    const pc = (v) => (v == null ? "—" : `${Math.round(v * 100)}٪`);
    // المقام ظاهر في كل خانة: البقاء من كل الكيانات، والانكماش من الباقين وحدهم؛ والعينة دون عشرة تُوسم
    const small = (n) => (n < 10 ? ` <span class="kn-small" title="عينة دون عشرة: النسبة لا يُعتمد عليها">عينة صغيرة</span>` : "");
    const shr = (x) => `${pc(x.shrank)} <small>(من ${x.survived})</small>${small(x.survived)}`;
    const rows = K.test.map((t) => `<tr><td>${fmtBin(t.bin)}</td><td>${pc(t.holders.survival)} <small>(من ${t.holders.n})</small>${small(t.holders.n)}</td><td>${pc(t.others.survival)} <small>(من ${t.others.n})</small>${small(t.others.n)}</td><td>${shr(t.holders)} / ${shr(t.others)}</td></tr>`).join("");
    return `<section class="card-sec"><h3>هل يتوسّع من يملك العقدة؟</h3><p class="sub">بين كل خريطتين متتاليتين: بقاء الكيانات السياسية التي حازت عقدة، مقابل غيرها من الحجم نفسه، ونسبة من انكمش منها. فرضية مرتبطة بسُنّتي التجارة ومراكزها والأمن على الأموال.</p>
      <table class="vx-pre"><thead><tr><th>الحجم</th><th>بقاء الحائزين</th><th>بقاء غيرهم</th><th>انكمش من الباقين: حائز / غيره</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="sub">ارتباط لا سببية، والعينات صغيرة في الطبقة الكبرى: الحيازة قد تكون نتيجة القوة لا سببها.</p></section>`;
  }

  async function openKnot(id) {
    await load();
    const k = K?.knots.find((x) => x.id === id);
    if (k && typeof openCard === "function") openCard(knotHtml(k, await knotNow(k)));
  }
  window.openKnot = openKnot;

  // في تبويب «قراءة»: عُقد الإقليم وحائزها في المحطة المعروضة
  window.knotsReadingHtml = async (rid) => {
    await load();
    if (!K) return "";
    const now = keyNow();
    const list = K.knots.filter((k) => rid === "world" || k.region === rid);
    if (!list.length) return `<h4 class="rd-h">العُقد</h4><p class="sub">لا عقدة مسجّلة في هذا الإقليم.</p>`;
    return `<h4 class="rd-h">العُقد</h4><ul class="kn-list">${list.map((k) => { const cur = k.years[now] ?? []; return `<li><button type="button" class="chip" data-knot="${esc(k.id)}">${esc(k.ar)}</button> <small>${cur.length ? cur.map(([e, s]) => `${esc(nameOf(e))} ${Math.round(s * 100)}٪`).join("، ") : "لا يابسة مسمّاة حولها"}${cur.length ? (k.sole[now] ? " · منفرد" : " · مشترك") : ""}</small></li>`; }).join("")}</ul>`;
  };

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-knot]");
    if (b) openKnot(b.dataset.knot);
  });
})();
