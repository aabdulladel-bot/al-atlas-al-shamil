// الرحلات السردية: خطوات تتقدّم بالتالي، ولكل خطوة حدود سنة وكاميرا وشواهد على الخريطة.
// كل نص تاريخي في الصندوق يأتي من web/data/journeys/{id}.json، وهو مولَّد من السُّنن والادعاءات الموثّقة
// بـ scripts/build_journeys.mjs؛ والجمل فقط مكتوبة في ملف الرحلة.
const journeyBox = document.getElementById("journey-box");
const journeyListEl = document.getElementById("journey-list");
let journeyState = null; // { journey, index }
let journeyToken = 0; // يُبطل أي خطوة متأخرة إن نُقر زر آخر قبل انتهاء التحميل
let journeyIndex = []; // { id, title, sunna, steps } لكل رحلة، لربط السُّنّة برحلتها

async function loadJourneyIndex() {
  let list;
  try { list = await getJson("data/journeys/index.json"); } catch (err) { journeyListEl.textContent = `تعذّر تحميل الرحلات: ${err.message}`; return; }
  journeyIndex = list;
  journeyListEl.replaceChildren(...list.map((j) => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.journey = j.id;
    b.setAttribute("aria-pressed", "false");
    b.textContent = j.title;
    b.addEventListener("click", () => startJourney(j.id));
    return b;
  }));
}

async function startJourney(id) {
  let journey;
  try { journey = await getJson(`data/journeys/${id}.json`); } catch (err) { journeyBox.hidden = false; journeyBox.textContent = `تعذّر تحميل الرحلة: ${err.message}`; return; }
  journeyState = { journey, index: 0 };
  if (typeof passportNote === "function") passportNote("journey", id);
  for (const b of journeyListEl.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.journey === id));
  // العرض السينمائي هو الافتراضي (web/cinema.js)، ووضع القراءة لمن اختاره آخر مرة
  if (typeof cinemaStart === "function" && cinemaPreferred()) return cinemaStart();
  journeyBox.hidden = false;
  await showJourneyStep();
}

function endJourney() {
  if (typeof cinemaStop === "function") cinemaStop();
  journeyToken++;
  journeyState = null;
  setScrolly(false);
  journeyBox.hidden = true;
  if (claimPoints) showClaimPoints(false);
  for (const b of journeyListEl.querySelectorAll("button")) b.setAttribute("aria-pressed", "false");
}

async function showJourneyStep() {
  const { journey, index } = journeyState;
  if (journeyScrolly) return renderJourneyScroll(journey, index);
  renderJourneyBox(journey, journey.steps[index], index);
  return journeyMapStep();
}
// ما تفعله الخطوة على الخريطة: حدود سنتها، وشواهدها، والكاميرا. يستدعيه وضع الصفحات ووضع التمرير معاً
async function journeyMapStep() {
  const token = ++journeyToken;
  const { journey, index } = journeyState;
  const st = journey.steps[index];
  await loadBorders(st.border);
  if (token !== journeyToken) return;
  const ids = st.items.filter((it) => it.id).map((it) => it.id);
  if (ids.length && await ensureClaimPoints()) {
    if (token !== journeyToken) return;
    showClaimPoints(true, ["any", ...ids.map((id) => ["in", `,${id},`, ["get", "claim_ids"]])], journey.sunna); // تُلوَّن الأماكن بدورها في سُنّة الرحلة
  } else if (claimPoints) {
    showClaimPoints(false);
  }
  moveJourneyCamera(st.camera);
}

function moveJourneyCamera(cam) {
  if (cam.bbox) {
    // في وضع التمرير يغطي عمود النص جانباً من الخريطة، فيُضاف عرضه إلى الحشوة
    const fp = fitPadding(), vp = journeyScrolly ? viewPadding() : { top: 0, bottom: 0, left: 0, right: 0 };
    const padding = { top: fp.top + vp.top, bottom: fp.bottom + vp.bottom, left: fp.left + vp.left, right: fp.right + vp.right };
    map.fitBounds([[cam.bbox[0], cam.bbox[1]], [cam.bbox[2], cam.bbox[3]]], { padding, maxZoom: 5.5, pitch: 40, duration: camMs(CAM_CINEMA) });
  } else if (cam.point) {
    map.flyTo({ center: cam.point, zoom: 4.5, pitch: 40, duration: camMs(CAM_CINEMA) });
  } else {
    map.flyTo({ center: [30, 20], zoom: 1.6, pitch: 0, duration: camMs(CAM_CINEMA) });
  }
}

function renderJourneyBox(journey, st, index) {
  // الصندوق يُعاد بناؤه كله، فيضيع التركيز من الزر الذي ضُغط (مثل «التالي»). نعيده إلى الزر نفسه إن بقي، وإلا إلى العنوان
  const act = journeyBox.contains(document.activeElement) ? document.activeElement.dataset.act : null;
  const total = journey.steps.length;
  const num = (n) => n.toLocaleString("ar");
  journeyBox.innerHTML = `
    <div class="jb-head"><span class="jb-count">${num(index + 1)} من ${num(total)}</span><span class="jb-acts"><button type="button" data-act="cinema" title="العرض السينمائي: الخريطة كاملة والنص مقاطع متتابعة">▶ عرض</button><button type="button" data-act="scrolly" title="اقرأ الرحلة مقالاً متصلاً: تتحرك الخريطة مع كل خطوة تبلغها بالتمرير">↕ مقال</button><button type="button" data-act="exit">إنهاء</button></span></div>
    <h2 class="jb-title">${escapeHtml(st.title)}</h2>
    <p class="jb-frame">${escapeHtml(st.frame)}</p>
    <div class="jb-items">${st.items.map(journeyItemHtml).join("")}</div>
    <div class="jb-nav"><button type="button" data-act="prev"${index === 0 ? " disabled" : ""}>السابق</button><button type="button" data-act="next"${index === total - 1 ? " disabled" : ""}>التالي</button></div>`;
  const keep = act && journeyBox.querySelector(`[data-act="${act}"]:not([disabled])`);
  if (keep) keep.focus({ preventScroll: true });
  else { const t = journeyBox.querySelector(".jb-title"); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } }
}

function journeyItemHtml(it) {
  if (it.caution) return `<p class="jb-item jb-caution">${escapeHtml(it.caution)}</p>`;
  if (it.scope) return `<p class="jb-item"><strong>${escapeHtml(it.scope)}</strong> · ${escapeHtml(it.verdict)}<br>${escapeHtml(it.text)}</p>`;
  if (it.khaldun) {
    const quotes = it.khaldun.map((k) => `<p><bdi>${escapeHtml(k.quote)}</bdi> <span class="jb-src">${escapeHtml(k.location)}</span></p>`).join("");
    return `<div class="jb-item"><p>${escapeHtml(it.hypothesis)}</p>${quotes}</div>`;
  }
  if (it.statement) {
    return `<div class="jb-item"><p>${escapeHtml(it.statement)}</p><p class="jb-src"><bdi>${escapeHtml(it.attributed_to)}</bdi></p>`
      + `<details class="jb-details"><summary>الاقتباس والتحفظ</summary><p><bdi>${escapeHtml(it.quote)}</bdi></p><p>${escapeHtml(it.hedge)}</p></details></div>`;
  }
  return "";
}

// ---------- وضع المقال: الرحلة كلها خطوات متتابعة في عمود، والخريطة تتبع الخطوة التي يبلغها التمرير ----------
// (نمط القصص التمريرية في الصحافة المرئية). مراقب التقاطع يختار الخطوة التي تعبر خط القراءة في ثلث العمود الأعلى،
// وينتظر لحظة قبل تحريك الخريطة، فلا تقفز الكاميرا بين الخطوات أثناء تمرير سريع.
let journeyScrolly = false;
let scrollyObs = null;
let scrollyTimer = 0;
function setScrolly(on) {
  journeyScrolly = on;
  document.body.classList.toggle("scrolly", on);
  if (!on) { scrollyObs?.disconnect(); scrollyObs = null; }
  if (typeof applyPadding === "function") applyPadding();
}
function renderJourneyScroll(journey, index) {
  const total = journey.steps.length;
  const num = (n) => n.toLocaleString("ar");
  journeyBox.innerHTML = `<div class="jb-head js-head"><span class="jb-count"><b class="js-cur">${num(index + 1)}</b> من ${num(total)} · ${escapeHtml(journey.title ?? "")}</span><span class="jb-acts"><button type="button" data-act="pages" title="خطوة خطوة بالتالي والسابق">صفحات</button><button type="button" data-act="exit">إنهاء</button></span></div>` +
    `<div class="js-prog"><i style="width:${(((index + 1) / total) * 100).toFixed(1)}%"></i></div>` +
    journey.steps.map((st, i) => `<section class="js-step${i === index ? " on" : ""}" data-i="${i}"><span class="js-n">${num(i + 1)}</span><h2 class="jb-title">${escapeHtml(st.title)}</h2>` +
      `<p class="jb-frame">${escapeHtml(st.frame)}</p><div class="jb-items">${st.items.map(journeyItemHtml).join("")}</div></section>`).join("") +
    `<div class="js-end"><p class="sub">نهاية الرحلة. كل نص فيها من السنن والادعاءات الموثّقة باقتباساتها.</p><button type="button" data-act="exit">إنهاء الرحلة</button></div>`;
  scrollyObs?.disconnect();
  const sec = journeyBox.querySelector(`.js-step[data-i="${index}"]`);
  journeyBox.scrollTop = index ? sec.offsetTop - 50 : 0;
  scrollyObs = new IntersectionObserver((entries) => {
    const hit = entries.filter((e) => e.isIntersecting).map((e) => Number(e.target.dataset.i));
    if (!hit.length || !journeyState) return;
    const i = Math.max(...hit);
    if (i === journeyState.index) return;
    journeyState.index = i;
    for (const s2 of journeyBox.querySelectorAll(".js-step")) s2.classList.toggle("on", Number(s2.dataset.i) === i);
    journeyBox.querySelector(".js-cur").textContent = num(i + 1);
    journeyBox.querySelector(".js-prog > i").style.width = `${(((i + 1) / total) * 100).toFixed(1)}%`;
    clearTimeout(scrollyTimer);
    scrollyTimer = setTimeout(() => { if (journeyState?.index === i) journeyMapStep(); }, 350);
  }, { root: journeyBox, rootMargin: "-22% 0px -70% 0px" });
  for (const s2 of journeyBox.querySelectorAll(".js-step")) scrollyObs.observe(s2);
  return journeyMapStep();
}
function scrollToStep(i) {
  const sec = journeyBox.querySelector(`.js-step[data-i="${i}"]`);
  if (sec) journeyBox.scrollTo({ top: sec.offsetTop - 50, behavior: reduceMotion ? "auto" : "smooth" });
}

journeyBox.addEventListener("click", (e) => {
  const act = e.target.closest("button")?.dataset.act;
  if (!act || !journeyState) return;
  if (act === "exit") return endJourney();
  if (act === "cinema") return cinemaStart();
  if (act === "scrolly" || act === "pages") { setScrolly(act === "scrolly"); return showJourneyStep(); }
  const next = journeyState.index + (act === "next" ? 1 : -1);
  if (next < 0 || next >= journeyState.journey.steps.length) return;
  journeyState.index = next;
  showJourneyStep();
});

document.addEventListener("keydown", (e) => {
  if (!journeyState || document.body.classList.contains("cinema") || e.target.closest("input, select, textarea")) return;
  if (e.key === "Escape") return endJourney();
  // اتجاه الصفحة عربي: السهم الأيسر يتقدّم
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  const next = journeyState.index + (e.key === "ArrowLeft" ? 1 : -1);
  if (next < 0 || next >= journeyState.journey.steps.length) return;
  if (journeyScrolly) return scrollToStep(next);
  journeyState.index = next;
  showJourneyStep();
});

loadJourneyIndex();

// زرّ «ابدأ رحلة هذه السُّنّة» في تفاصيل السُّنّة
sunanDetailEl.addEventListener("click", (e) => {
  const b = e.target.closest("[data-start-journey]");
  if (b) startJourney(b.dataset.startJourney);
});
