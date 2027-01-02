// مختبر العلاقات: قراءة العلاقة بين أي دولتين من دول اليوم في صفحة واحدة.
// يجمع ما بنته scripts/build_relations.py (web/data/relations/: التجارة من BACI، والتصويت في الجمعية العامة، والمعاهدات،
// وقرارات مجلس الأمن) مع ملخص غرفة القراءة (rr/countries.json: بصمة الإرث، والموقع على المصفوفة، والسكان، والعُقد،
// والتكتلات، والسنن والشواهد). الحساب هنا جمعٌ ونسبٌ وترتيب على أرقام الملفات،
// والنصوص قوالب ثابتة بعتبات معلنة في scripts/config/relations.json. لا تنبؤ ولا توصية.
// يعتمد على ما في app.js: getJson، وescapeHtml، وyearText.
(function () {
  const esc = (t) => escapeHtml(String(t ?? ""));
  let IDX = null, TRE = null, RR = null, EVS = null;
  const files = new Map();
  const base = () => (IDX ??= getJson("data/relations/index.json"));
  const country = (id) => { if (!files.has(id)) files.set(id, getJson(`data/relations/c/${id}.json`)); return files.get(id); };
  const ensure = async () => {
    const [i, t, r] = await Promise.all([base(), TRE ?? getJson("data/relations/treaties.json"), RR ?? getJson("data/rr/countries.json").catch(() => null)]);
    IDX = i; TRE = t; RR = r;
    return i;
  };
  // أرقام بالعربية الواضحة: مليار ومليون، والنسب بلا كسور زائدة
  // العدد والمعدود: مليون، مليونا، 3 ملايين، 11 مليوناً… والكسر يبقى مفرداً (1.5 مليار)
  const unit = (x, [one, two, few, many]) => (!Number.isInteger(+x) ? `${x} ${one}` : +x === 1 ? one : +x === 2 ? two : +x <= 10 ? `${x} ${few}` : +x % 100 >= 11 || +x % 100 === 0 ? `${x} ${many}` : `${x} ${one}`);
  const U = { b: ["مليار", "مليارا", "مليارات", "مليار"], m: ["مليون", "مليونا", "ملايين", "مليون"], k: ["ألف", "ألفا", "آلاف", "ألف"] };
  // الصفر في BACI غياب تسجيل لا «ألف دولار»
  const money = (k) => { if (!k) return "لا تجارة مسجّلة"; const v = k * 1000; return `${v >= 1e9 ? unit((v / 1e9).toFixed(v >= 1e10 ? 0 : 1).replace(/\.0$/, ""), U.b) : v >= 1e6 ? unit(String(Math.round(v / 1e6)), U.m) : unit(String(Math.max(1, Math.round(v / 1e3))), U.k)} دولار`; };
  const pct = (x) => (x >= 0.1 ? `${Math.round(x * 100)}٪` : x >= 0.01 ? `${(x * 100).toFixed(1)}٪` : x > 0 ? "أقل من 1٪" : "0٪");
  const count = (n, [zero, one, two, few, many]) => (n === 0 ? zero : n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`);
  // عدد الناس بالعربية الواضحة، وعتبة «الجالية الكبيرة» (مئة ألف) في زوايا المبادرة
  const people = (n) => { if (n >= 1e6) return `${(n / 1e6).toFixed(1)} مليون`; if (n < 1e3) return `${n}`; const k = Math.round(n / 1e3); return k === 1 ? "ألف" : k === 2 ? "ألفان" : k <= 10 ? `${k} آلاف` : `${k} ألفاً`; };
  const DIASPORA_BIG = 100000;
  // مراجع الحدث: المصدر الأول، ثم المصادر الثانية المستقلة بأسمائها، ثم التحفظ إن وُجد (نفي أو اختلاف في التاريخ أو الحصيلة)
  const srcName = (u) => (/wikipedia\.org/.test(u) ? "ويكيبيديا" : /aljazeera\.com/.test(u) ? "الجزيرة" : "المصدر");
  const evRefs = (src, more, note) => `${[[srcName(src), src], ...(more ?? [])].map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join(" · ")}${note ? `<em class="ev-note">${esc(note)}.</em>` : ""}`;
  const RES = ["لا قرار", "قرار واحد", "قراران", "قرارات", "قراراً"], TRT = ["لا معاهدة", "معاهدة واحدة", "معاهدتان", "معاهدات", "معاهدة"];
  // لام الجر مع «ال»: «للسعودية» لا «لـالسعودية»
  const li = (n) => (n.startsWith("ال") ? `لل${n.slice(2)}` : `ل${n}`);
  // التغير: نسبة مئوية حتى ثلاثة أضعاف، وبعدها «× كذا» (+6580٪ لا تُقرأ، و«×67» تُقرأ)
  const chg = (a, b) => (a > 0 && b > 0 ? (b / a >= 4 ? `×${Math.round(b / a)}` : `${b >= a ? "+" : ""}${Math.max(-99, Math.round(((b - a) / a) * 100))}٪`) : "—"); // -100٪ لا تُقال ما دام الرقم فوق الصفر
  const nameOf = (id) => { for (const [n, c] of Object.entries(IDX.countries)) if (c.id === id) return c.ar; return id; };
  const chAr = (ch) => {
    const m = IDX._meta;
    if (m.chapter_ar[ch]) return m.chapter_ar[ch];
    const n = Number(ch), s = m.sections.find(([a, b]) => n >= a && n <= b);
    return s ? s[2] : `الفصل ${ch}`;
  };

  // الإرث المشترك: الخرائط التي حكم فيها الكيان السياسي نفسه أرض الدولتين (بصمة الإرث من سجل العمق عبر غرفة القراءة)
  function shared(a, b) {
    const A = RR?.countries?.[a]?.dna, B = RR?.countries?.[b]?.dna;
    if (!A || !B) return [];
    const E = RR._meta.entities;
    return RR._meta.years.map((y, i) => [y, A[i]]).filter(([, k], i) => k && k === B[i] && E[k]?.pol);
  }
  // الإرث الجزئي: كيان سياسي غلب على أرض إحداهما أو على موضع عمرانها (سكان مدن اليوم)، وغلب على مثل ذلك في الأخرى في الخريطة نفسها،
  // وإن لم يغطِّ ربع المساحة في الاثنتين: العثمانيون في الحجاز والأحساء مثلاً. فلا يُقال «لا إرث مشترك» حيث يوجد هذا
  function sharedPartial(a, b) {
    const A = RR?.countries?.[a], B = RR?.countries?.[b];
    if (!A?.dna || !B?.dna) return [];
    const E = RR._meta.entities, full = new Set(shared(a, b).map(([y, k]) => `${y}|${k}`));
    return RR._meta.years.flatMap((y, i) => {
      const kb = new Set([B.dna[i], B.dna_pop?.[i]]);
      return [...new Set([A.dna[i], A.dna_pop?.[i]])].filter((k) => k && E[k]?.pol && kb.has(k) && !full.has(`${y}|${k}`)).map((k) => [y, k]);
    });
  }
  const entAr = (k) => RR?._meta?.entities?.[k]?.ar || k;
  // «الدولة العثمانية (1600م، 1800م)»
  const heirList = (sh, name = entAr, yr = yearText) => [...new Set(sh.map(([, k]) => k))].map((k) => `${name(k)} (${sh.filter(([, x]) => x === k).map(([y]) => yr(y)).join("، ")})`).join("؛ ");
  // ملخص الدولة في غرفة القراءة: الموقع [محور الدولة، محور التبادل]، والسكان [العدد، النمو، النمو المتوقع، العمر الوسيط، العمر الوسيط 2050، السكان 2050]
  const age = (r) => (r?.pop ? { now: r.pop[3], y2050: r.pop[4] } : null);

  // مسار التصويت: نقطتا الدولتين المثاليتان عبر السنين، بخطين على محور واحد
  function ungaSvg(ua, ub, la, lb) {
    if (!ua.length || !ub.length) return `<p class="sub">لا تقديرات تصويت لإحدى الدولتين.</p>`;
    const all = [...ua, ...ub], x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0]));
    const vs = all.map((p) => p[1]), y0 = Math.min(...vs, -1), y1 = Math.max(...vs, 1);
    const W = 520, H = 150, L = 8, R = 8, T = 10, B = 22;
    const X = (x) => W - R - ((x - x0) / Math.max(1, x1 - x0)) * (W - L - R); // من اليمين إلى اليسار: الأقدم يميناً
    const Y = (y) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
    const path = (s) => s.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
    const ticks = [x0, Math.round((x0 + x1) / 2), x1].map((x) => `<text x="${X(x).toFixed(0)}" y="${H - 6}" text-anchor="middle">${x}</text>`).join("");
    return `<svg class="rl-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="موقعا الدولتين في تصويت الجمعية العامة عبر السنين">
      <line x1="${L}" x2="${W - R}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" class="rl-zero"/>
      <path d="${path(ua)}" class="rl-la"/><path d="${path(ub)}" class="rl-lb"/>${ticks}
</svg>
      <div class="rl-legend"><span class="rl-ka"></span>${esc(la)}<span class="rl-kb"></span>${esc(lb)}<small> · الأعلى أقرب إلى مواقف الغرب، والأقدم يميناً</small></div>`;
  }

  // تاريخ التجارة 1995–2024: خطان، صادرات كل دولة إلى الأخرى، بملايين الدولارات (الأقدم يميناً)
  function histSvg(A, B, ia, ib, la, lb) {
    const ha = A.hist, hb = B.hist;
    if (!ha || !hb) return "";
    const sa = ha.x[ib] ?? [], sb = hb.x[ia] ?? [];
    if (!sa.some(Boolean) && !sb.some(Boolean)) return `<p class="sub">لا تجارة بينهما فوق مئة ألف دولار في أي سنة منذ ${ha.from}.</p>`;
    const n = Math.max(sa.length, sb.length), y0 = ha.from, vmax = Math.max(...sa, ...sb, 1);
    const W = 520, H = 150, T = 10, B2 = 22;
    const X = (i) => W - 8 - (i / Math.max(1, n - 1)) * (W - 16), Y = (v) => T + (1 - v / vmax) * (H - T - B2);
    const path = (ser) => ser.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join("");
    const ticks = [0, Math.floor((n - 1) / 2), n - 1].map((i) => `<text x="${X(i).toFixed(0)}" y="${H - 6}" text-anchor="middle">${y0 + i}</text>`).join("");
    const fmt = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} مليار` : `${v} مليون`);
    return `<svg class="rl-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="تاريخ التجارة بين الدولتين منذ ${y0}"><path d="${path(sa)}" class="rl-la"/><path d="${path(sb)}" class="rl-lb"/>${ticks}<text x="${W - 8}" y="${T + 8}" text-anchor="start" direction="rtl">${fmt(vmax)} دولار</text></svg>
      <div class="rl-legend"><span class="rl-ka"></span>من ${esc(la)} إلى ${esc(lb)}<span class="rl-kb"></span>من ${esc(lb)} إلى ${esc(la)}<small> · بملايين الدولارات الجارية، BACI ${y0}–${y0 + n - 1}</small></div>`;
  }

  function quad(fa, fb, la, lb) {
    if (!RR || (!fa?.sc && !fb?.sc)) return "";
    const S = RR._meta.scenarios, q = (ps, pe) => S.find((s) => s.poles.u_state === ps && s.poles.u_exchange === pe);
    const cell = (s, cls) => `<div class="fs-q ${cls}"><b>${esc(s.name)}</b></div>`;
    const dot = (f, cls, l) => f?.ax?.[0] != null && f?.ax?.[1] != null ? `<i class="fs-dot ${cls}" style="inset-inline-start:${(f.ax[1] * 100).toFixed(1)}%;bottom:${(f.ax[0] * 100).toFixed(1)}%" title="${esc(l)}"></i>` : "";
    return `<div class="fs-mx rl-mx" role="img" aria-label="موقعا الدولتين على مصفوفة السيناريوهات"><span class="fs-ax fs-ax-y">الدولة تحفظ الأمن ↑</span><span class="fs-ax fs-ax-x">التبادل متصل ←</span>
      <div class="fs-grid">${cell(q("held", "fragmented"), "q1")}${cell(q("held", "connected"), "q2")}${cell(q("eroded", "fragmented"), "q3")}${cell(q("eroded", "connected"), "q4")}${dot(fa, "rl-da", la)}${dot(fb, "rl-db", lb)}</div></div>
      <div class="rl-legend"><span class="rl-ka"></span>${esc(la)}<span class="rl-kb"></span>${esc(lb)}<small> · العدسة تجريبية، والموقع رتبة بين دول اليوم</small></div>`;
  }

  // آخر خلاصة معروضة: للنسخ والطباعة
  let lastBluf = null;
  // أرقام العلاقة بين دولتين: مصدر واحد لمختبر العلاقات ومقارنة المرشحين وورقة المبادرة
  async function pairStats(a, b) {
    await ensure();
    const ca = IDX.countries[a], cb = IDX.countries[b];
    if (!ca || !cb || a === b) return null;
    const [A, B, XA, XB] = await Promise.all([country(ca.id), country(cb.id), ...[ca.id, cb.id].map((id) => getJson(`data/rr/d/${id}.json`).catch(() => null))]);
    const M = IDX._meta, G = M.angles, la = ca.ar, lb = cb.ar, Y = M.trade_years;
    // أحداث مفصلية موثّقة بين الدولتين (data/rr/events.json): سياق لا تقوله الأرقام
    const EVF = (EVS ??= getJson("data/rr/events.json").catch(() => ({ pairs: {} })));
    const ev = ((await EVF).pairs ?? {})[[ca.id, cb.id].sort().join("-")] ?? [];
    // أعمال قتالية بين الدولتين بعد سنة أرقام التجارة: يُنبَّه إلى أن الأرقام أقدم منها
    const stale = ev.find((e) => e.kind === "war" && Number(e.date.slice(0, 4)) > Number(Y[1]))?.date.slice(0, 4) ?? null;
    // التجارة
    const ab = A.trade.partners[cb.id] ?? [0, 0, 0, 0, [], []];
    const ba = B.trade.partners[ca.id] ?? [0, 0, 0, 0, [], []];
    const tot = ab[1] + ab[3], tot0 = ab[0] + ab[2];
    const totA = A.trade.total[1] + A.trade.total[3], totB = B.trade.total[1] + B.trade.total[3];
    const rankIn = (X, id) => Object.keys(X.trade.partners).indexOf(id) + 1;
    const rA = rankIn(A, cb.id), rB = rankIn(B, ca.id);
    const shA = totA ? tot / totA : 0, shB = totB ? tot / totB : 0;
    // التصويت
    const last = (u) => u.length ? u[u.length - 1] : null;
    const ua = A.unga, ub = B.unga, lA = last(ua), lB = last(ub);
    const dist = lA && lB ? Math.abs(lA[1] - lB[1]) : null;
    const avg = (u, [f, t]) => { const s = u.filter((p) => p[0] >= f && p[0] <= t); return s.length ? s.reduce((x, p) => x + p[1], 0) / s.length : null; };
    const [p0, p1] = G.trend_years;
    const d0 = avg(ua, p0) != null && avg(ub, p0) != null ? Math.abs(avg(ua, p0) - avg(ub, p0)) : null;
    const d1 = avg(ua, p1) != null && avg(ub, p1) != null ? Math.abs(avg(ua, p1) - avg(ub, p1)) : null;
    // ترتيب قرب الدولة الثانية بين كل من للأولى تقدير معه
    const others = Object.values(IDX.countries).filter((c) => c.id !== ca.id && c.unga?.[0] != null && lA).map((c) => Math.abs(c.unga[1] - lA[1]));
    const closer = dist != null && others.length ? others.filter((d) => d < dist).length / others.length : null;
    // المعاهدات ومجلس الأمن
    const tA = new Set(A.treaties), both = B.treaties.filter((q) => tA.has(q));
    const bilat = both.filter((q) => TRE[q]?.[3] === 2).sort((x, y) => (TRE[y][2] ?? 0) - (TRE[x][2] ?? 0));
    const multi = both.filter((q) => TRE[q]?.[3] > 2).sort((x, y) => (TRE[y][2] ?? 0) - (TRE[x][2] ?? 0));
    const sA = new Set(A.unsc.map((r) => r[0])), jointSC = B.unsc.filter((r) => sA.has(r[0]));
    // الإرث والموقع والسكان والعُقد (من غرفة القراءة)
    const sh = shared(a, b), shEnt = [...new Set(sh.map(([, k]) => k))], shP = sharedPartial(a, b);
    const RA = RR?.countries?.[a], RB = RR?.countries?.[b], fa = RA, fb = RB;
    const knots = (f) => (f?.knots ?? []).map(([, ar]) => ar);
    const pa = age(RA), pb = age(RB);

    // التكتلات: المشتركة والفارقة، والانتقائية منها (60 عضواً فأقل) أدلّ على الاصطفاف (من ويكي بيانات عبر ملف الدولة في غرفة القراءة)
    const ORG = Object.fromEntries([...(XA?.orgs ?? []), ...(XB?.orgs ?? [])].map(([q, ...o]) => [q, o]));
    const oa = new Set((XA?.orgs ?? []).map((o) => o[0])), ob = new Set((XB?.orgs ?? []).map((o) => o[0]));
    const bySize = (x, y) => (ORG[x]?.[2] ?? 999) - (ORG[y]?.[2] ?? 999);
    const sharedOrgs = [...oa].filter((q) => ob.has(q) && ORG[q]).sort(bySize);
    // [3]: عضويتها أوسع من سجلها (منظومة الأمم المتحدة وأمثالها)؛ [5]: عضوية الدولة فيها غير محسومة رسمياً (بريكس للسعودية)
    const open = new Set([...(XA?.orgs ?? []), ...(XB?.orgs ?? [])].filter((o) => o[6]).map((o) => o[0]));
    const isSel = (q) => ORG[q] && ORG[q][2] <= 60 && !ORG[q][3] && !open.has(q);
    // ترتيب الأطر والبوابات: ثقل الإطار لكل عضو (مجموع تجارة أعضائه ÷ عددهم)، فيتقدم التكتل الإقليمي المتماسك (مجلس التعاون،
    // الجامعة العربية) على المنظمة الواسعة التقنية (الحماية المدنية) ولو كان مجموعها أكبر؛ ويبقى الأصغر الهامشي في آخرها
    // التكتلات البارزة (قائمة تحريرية معلنة في scripts/build_reading_room.py: مجلس التعاون، والجامعة العربية، والتعاون الإسلامي…)
    // أولاً بترتيبها، ثم البقية بثقل تجارة أعضائها: فلا تتقدم منظمة تقنية واسعة على الإطار السياسي الإقليمي
    const FEAT = RR?._meta?.featured_blocs ?? [];
    const rankOf = (q) => { const i = FEAT.indexOf(q); return i < 0 ? 1e6 - (ORG[q]?.[4] ?? 0) / 1e3 : i; };
    const byWeight = (x, y) => rankOf(x) - rankOf(y);
    const selShared = sharedOrgs.filter(isSel).sort(byWeight);
    const onlyA = [...oa].filter((q) => !ob.has(q) && isSel(q)).sort(byWeight), onlyB = [...ob].filter((q) => !oa.has(q) && isSel(q)).sort(byWeight);
    const SN = Object.fromEntries([...(XA?.sunan ?? []), ...(XB?.sunan ?? [])].map(([sid, ...x]) => [sid, x]));
    const pairSunan = Object.keys(SN);
    // ستة شواهد، ثلاثة من كل دولة، فإن قلّت شواهد إحداهما أخذت الأخرى مكانها: لا تطغى دولة كثيرة الشواهد على شريكتها
    const cA = (XA?.claims ?? []).map((x) => [x, la]), cB = (XB?.claims ?? []).filter((x) => !cA.some(([y]) => y[0] === x[0])).map((x) => [x, lb]);
    const nA = Math.min(cA.length, Math.max(3, 6 - cB.length)), pairClaims = [...cA.slice(0, nA), ...cB.slice(0, 6 - nA)];
    // اتجاه العلاقة عبر ثلاثين سنة: مجموع الاتجاهين في أول خمس سنوات وآخر خمس
    const hs = (A.hist && B.hist) ? (A.hist.x[cb.id] ?? []).map((v, i) => v + ((B.hist.x[ca.id] ?? [])[i] ?? 0)) : [];
    const avg5 = (arr) => (arr.length ? arr.reduce((x, v) => x + v, 0) / arr.length : 0);
    // لا رقم في آخر سنة، وفي السنوات الأربع قبلها تجارة مسجّلة (10 ملايين دولار فأكثر): الأرجح فجوة في البلاغات، فتُذكر آخر سنة مسجّلة ولا يُقال انقطعت التجارة
    const gi = tot ? -1 : hs.reduce((k, v, i) => (i >= hs.length - 5 && v >= 10 ? i : k), -1);
    const gap = gi < 0 ? null : { y: M.history_years[0] + gi, v: hs[gi] };
    const early = avg5(hs.slice(0, 5)), late = avg5(gap ? hs.slice(gi - 4, gi + 1) : hs.slice(-5));
    // الناس بين الدولتين (رصيد المهاجرين الدولي 2024، الأمم المتحدة): [2010، 2024]
    const migAB = XA?.mig_out?.[cb.id] ?? null, migBA = XA?.mig_in?.[cb.id] ?? null;
    // أعمال قتالية وصلت إلى أرض إحداهما أو أجوائها بعد آخر سنة في بيانات النزاع، ولو لم تكن بينهما
    const posts = [[RA, la], [RB, lb]].filter(([r]) => r?.post).map(([r, l]) => ({ name: l, y: r.post, en: r.en }));
    // أحدث معاهدة قليلة الأطراف (6 فأقل) من السنوات العشر السابقة لأرقام التجارة وما بعدها: الحلف الجديد يُسمّى ولا يضيع في العدد
    const fresh = both.filter((q) => TRE[q]?.[2] >= Number(Y[1]) - 10 && TRE[q][3] <= 6).sort((x, y) => TRE[y][2] - TRE[x][2])[0];
    const newPact = fresh ? { ar: TRE[fresh][0], en: TRE[fresh][1], y: TRE[fresh][2], n: TRE[fresh][3] } : null;
    return { a, b, ca, cb, shP, posts, newPact, A, B, XA, XB, RA, RB, fa, fb, M, G, la, lb, Y, ab, ba, tot, tot0, totA, totB, rA, rB, shA, shB, ua, ub, lA, lB, dist, d0, d1, closer, migAB, migBA, ev, stale,
      both, bilat, multi, jointSC, sh, shEnt, pa, pb, ORG, sharedOrgs, selShared, onlyA, onlyB, SN, pairSunan, pairClaims, hs, early, late, gap, knotsA: knots(fa), knotsB: knots(fb) };
  }
  const partialTxt = (S) => `إرث مشترك جزئي: لم يغطِّ كيانٌ واحد ربع مساحة كلٍّ منهما في خريطة واحدة، لكن كياناً واحداً غلب على موضع العمران (سكان مدن اليوم) أو على مساحة إحداهما: ${heirList(S.shP)}.`;
  const gapTxt = (S) => `لا رقم للتجارة السلعية بين ${S.la} و${S.lb} في BACI لسنة ${S.Y[1]}، وغياب الرقم لا يعني غياب التجارة: تُبنى BACI من بلاغات الدول إلى الأمم المتحدة، وقد لا تكون بلاغات السنة وصلت. وآخر سنة مسجّلة ${S.gap.y}: نحو ${money(S.gap.v * 1000)}.`;
  const postTxt = (S) => `تنبيه زمني: وصلت أعمال قتالية إلى أرض ${S.posts.map((p) => p.name).join(" و")} أو أجوائها في ${S.posts[0].y}، وهي أحدث من أرقام هذه القراءة: التجارة لسنة ${S.Y[1]}${S.lA ? `، والتصويت لدورة ${S.lA[0]}` : ""}، والنزاع حتى ${RR._meta.conflict_end}.`;
  // الخلاصة أولاً: جمل بقوالب ثابتة من أرقام العلاقة
  function blufOf(S) {
    const { A, B, XA, XB, fa, fb, G, la, lb, Y, ab, tot, tot0, totA, totB, rA, rB, shA, shB, lA, dist, d0, d1, closer, both, bilat, jointSC, sh, shEnt, pa, pb, ORG, sharedOrgs, selShared, early, late, migAB, migBA } = S;
    const knots = (f) => (f?.knots ?? []).map(([, ar]) => ar);
    // الخلاصة أولاً
    const bluf = [];
    if (S.ev?.length) bluf.push(`آخر حدث مفصلي (${S.ev[0].date}): ${S.ev[0].ar}`);
    if (S.stale) bluf.push(`تنبيه زمني: في ${S.stale} أعمال قتالية تمسّ هذه العلاقة، وهي أحدث من الأرقام التالية: التجارة لسنة ${Y[1]}${lA ? `، والتصويت لدورة ${lA[0]}` : ""}.`);
    if (!S.stale && S.posts.length) bluf.push(postTxt(S));
    bluf.push(tot ? `التجارة السلعية بين ${la} و${lb} في ${Y[1]} نحو ${money(tot)} (${chg(tot0, tot)} عن ${Y[0]}): من ${la} إلى ${lb} ${money(ab[1])}، ومن ${lb} إلى ${la} ${money(ab[3])}. و${lb} الشريك رقم ${rA} ${li(la)} (${pct(shA)} من تجارتها)، و${la} رقم ${rB} ${li(lb)} (${pct(shB)}).` : S.gap ? gapTxt(S) : `لا تجارة سلعية مسجّلة بين ${la} و${lb} في BACI لسنة ${Y[1]}.`);
    if (early > 0 && late > 0) bluf.push(`وعلى ثلاثين سنة: متوسط تجارتهما السنوي ${late >= early ? `تضاعف ${(late / early).toFixed(1)} مرة` : `تراجع إلى ${Math.round((late / early) * 100)}٪`} بين النصف الثاني من التسعينيات (${Math.round(early)} مليون دولار) والسنوات الخمس ${S.gap ? `المنتهية في ${S.gap.y}` : "الأخيرة"} (${Math.round(late)} مليون).`);
    if (XA && XB) bluf.push(migAB || migBA ? `الناس: ${migAB ? `يقيم في ${lb} من مواليد ${la} ${people(migAB[1])}${migAB[0] ? ` (${migAB[1] >= migAB[0] ? "بعد" : "بعد أن كانوا"} ${people(migAB[0])} في 2010)` : ""}` : `مواليد ${la} في ${lb} أقل من 500 أو غير مسجّلين`}، و${migBA ? `في ${la} من مواليد ${lb} ${people(migBA[1])}` : `مواليد ${lb} في ${la} أقل من 500 أو غير مسجّلين`} (الأمم المتحدة، 2024).` : `الناس: لا جالية مسجّلة بينهما فوق خمسمئة شخص في رصيد المهاجرين الدولي (الأمم المتحدة، 2024).`);
    if (dist != null) bluf.push(`في الجمعية العامة (${lA[0]}): المسافة بين موقعيهما ${dist.toFixed(2)} (${distWord(dist)})، و${Math.round(closer * 100)}٪ من الدول أقرب إلى ${la} في التصويت من ${lb}${d0 != null && d1 != null ? `؛ و${d1 < d0 ? "تقاربا" : "تباعدا"} منذ التسعينيات (من ${d0.toFixed(2)} إلى ${d1.toFixed(2)})` : ""}.`);
    bluf.push(`يجمعهما في سجل المعاهدات (ويكي بيانات، جزئي): ${both.length ? `${count(both.length, TRT)}${bilat.length ? `، منها ${bilat.length === 1 ? "واحدة" : bilat.length} ثنائية` : both.length === 1 ? " متعددة الأطراف" : both.length === 2 ? "، كلتاهما متعددة الأطراف" : "، كلها متعددة الأطراف"}${S.newPact ? `، أحدث ما قلّت أطرافه منها «${S.newPact.ar}» (${S.newPact.y}، ${S.newPact.n === 2 ? "ثنائية" : `${S.newPact.n} أطراف`})` : ""}` : "لا معاهدة مسجّلة"}. وفي مجلس الأمن يخص ${la} ${count(A.unsc.length, RES)}، و${lb} ${count(B.unsc.length, RES)}${jointSC.length ? `، ويخصهما معاً ${count(jointSC.length, RES)}` : ""}.`);
    if (XA && XB) bluf.push(sharedOrgs.length ? `يجتمعان في ${sharedOrgs.length === 1 ? "منظمة واحدة" : sharedOrgs.length === 2 ? "منظمتين" : count(sharedOrgs.length, ["", "", "", "منظمات وتكتلات", "منظمةً وتكتلاً"])}${selShared.length ? `، منها ${selShared.length === 1 ? "واحدة انتقائية" : selShared.length === 2 ? "اثنتان انتقائيتان" : `${selShared.length} انتقائية`} (60 عضواً فأقل): ${selShared.slice(0, 4).map((q) => ORG[q][0]).join("، ")}` : "، كلها منظمات عامة واسعة العضوية"}.` : `لا يجمعهما في سجل العضويات تكتّل مشترك.`);
    bluf.push(sh.length ? `الإرث المشترك: حكم الكيانُ السياسي نفسه أرضَيهما في ${count(sh.length, ["", "خريطة واحدة", "خريطتين", "خرائط", "خريطة"])} من خرائط الأطلس (${shEnt.slice(0, 3).map(entAr).join("، ")}).` : S.shP.length ? partialTxt(S) : `لا إرث سياسي مشترك في خرائط الأطلس: لم يحكم كيانٌ واحد أرضَيهما في خريطة واحدة.`);
    return bluf;
  }
  // زوايا المبادرة: قواعد ثابتة بعتبات معلنة (scripts/config/relations.json)
  function anglesOf(S) {
    const { A, B, XA, XB, fa, fb, G, la, lb, Y, ab, tot, tot0, totA, totB, rA, rB, shA, shB, lA, dist, d0, d1, closer, both, bilat, jointSC, sh, shEnt, pa, pb, ORG, sharedOrgs, selShared, early, late, migAB, migBA } = S;
    const knots = (f) => (f?.knots ?? []).map(([, ar]) => ar);
    const angles = [];
    // بين الطرفين قتال مسجّل ولم تُسجَّل بعده هدنة: لا تُقترح شراكة ولا لوجستيات، ويُقال ذلك أولاً
    const lastWar = (S.ev ?? []).find((e) => e.kind === "war" || e.kind === "truce"), atWar = lastWar?.kind === "war";
    if (pa && pb && Math.abs(pa.y2050 - pb.y2050) >= G.age_gap) {
      const [y, o] = pa.y2050 < pb.y2050 ? [la, lb] : [lb, la];
      angles.push(["تكامل سكاني", `العمر الوسيط في 2050: ${la} ${Math.round(pa.y2050)}، و${lb} ${Math.round(pb.y2050)}. ${y} أشبّ بكثير من ${o}: مجال للمهارات والتعليم وانتقال العمالة.`]);
    }
    if (!S.gap && totA > G.big_trader_kusd && totB > G.big_trader_kusd && shA < G.low_share && shB < G.low_share) angles.push(["تجارة دون الوزن", `كلتاهما تتجاوز تجارتها ${money(G.big_trader_kusd)}، والتبادل بينهما ${pct(shA)} من تجارة ${la} و${pct(shB)} من تجارة ${lb}.`]);
    if (knots(fa).length && knots(fb).length) angles.push(["حرّاس ممرات", `${la} تحوز ${knots(fa).join(" و")}، و${lb} تحوز ${knots(fb).join(" و")}: مجال للموانئ واللوجستيات والتأمين البحري.`]);
    else if (knots(fa).length || knots(fb).length) { const [h, k] = knots(fa).length ? [la, knots(fa)] : [lb, knots(fb)]; angles.push(["ممر في المعادلة", `${h} تحوز ${k.join(" و")}: ورقة جغرافية في أي شراكة لوجستية.`]); }
    if (dist != null && dist <= G.close_unga) angles.push(["تقارب في المحافل", `المسافة بينهما في التصويت ${dist.toFixed(2)}: أنماط متقاربة تتيح التنسيق في المحافل المتعددة الأطراف.`]);
    if (dist != null && dist >= G.far_unga) angles.push(["تباعد في المحافل", `المسافة بينهما في التصويت ${dist.toFixed(2)}: التنسيق المتعدد الأطراف أصعب، والمدخل الثنائي والاقتصادي أنجع.`]);
    if (selShared.length >= 3) angles.push(["أطر جاهزة للتنسيق", `يجتمعان في ${selShared.length} تكتلات انتقائية (منها ${selShared.slice(0, 3).map((q) => ORG[q][0]).join("، ")}): مسارات قائمة لا تحتاج بناءً من الصفر.`]);
    else if (XA && XB && !selShared.length) angles.push(["بلا إطار مشترك", "لا تكتّل انتقائياً يجمعهما: أي شراكة تحتاج إطاراً ثنائياً أو بوابة عبر طرف ثالث."]);
    const big = [[migAB, la, lb], [migBA, lb, la]].filter(([m]) => m && m[1] >= DIASPORA_BIG).sort((x, y) => y[0][1] - x[0][1])[0];
    if (big) angles.push(["جسر بشري", `يقيم في ${big[2]} ${people(big[0][1])} من مواليد ${big[1]}: قناة للتحويلات والعمالة والتعليم والقوة الناعمة، وورقة حساسة في أي توتر.`]);
    if (sh.length >= G.shared_maps) angles.push(["ذاكرة مشتركة", `حكم الكيان نفسه أرضيهما في ${count(sh.length, ["", "خريطة واحدة", "خريطتين", "خرائط", "خريطة"])}: سردية الإرث المشترك متاحة، مع الحذر من ذاكرتها الخلافية.`]);
    else if (!sh.length && S.shP.length) angles.push(["ذاكرة جزئية", `${heirList(S.shP)}: حكمٌ مشترك مسّ موضع العمران لا أغلب المساحة. الذاكرة قائمة وقد تكون خلافية، فلا يُبنى عليها وحدها ولا تُهمَل.`]);
    else if (!sh.length) angles.push(["مصالح قبل التاريخ", "لا إرث سياسي مشترك في الخرائط: المدخل الأنجع المصالح والمجتمع، لا التاريخ السياسي."]);
    for (const [f, l] of [[fa, la], [fb, lb]]) if (f?.move && f.edge?.length) angles.push(["قرب الحد", `${l} قريبة من الحد على ${f.move.axis === "u_state" ? "محور الدولة" : "محور التبادل"}، وأضعف ما يحرّك موقعها ${f.move.part_ar} (${f.move.part_score.toFixed(2)}): الشراكة فيه تمسّ موقعها مباشرة.`]);
    if (!atWar) return angles;
    const COOP = new Set(["حرّاس ممرات", "ممر في المعادلة", "تجارة دون الوزن", "أطر جاهزة للتنسيق", "بلا إطار مشترك", "تكامل سكاني", "تباعد في المحافل", "تقارب في المحافل", "قرب الحد", "مصالح قبل التاريخ"]);
    return [["القتال أولاً", `آخر ما سجّلناه بينهما قتال (${lastWar.date})، ولم نسجّل بعده هدنة. حُجبت زوايا الشراكة لأنها قواعد ثابتة لا ترى الحرب: لا تُبنى مبادرة قبل التحقق من حال القتال اليوم.`], ...angles.filter(([t]) => !COOP.has(t))];
  }
  async function render(a, b) {
    const S = await pairStats(a, b);
    if (!S) return `<p class="sub">اختر دولتين.</p>`;
    const { ca, cb, A, B, XA, XB, RA, RB, fa, fb, M, G, la, lb, Y, ab, tot, tot0, totA, totB, rA, rB, shA, shB, ua, ub, lA, dist, d0, d1, closer,
      both, bilat, multi, jointSC, sh, shEnt, pa, pb, ORG, sharedOrgs, selShared, onlyA, onlyB, SN, pairSunan, pairClaims, early, late } = S;
    const knots = (f) => (f?.knots ?? []).map(([, ar]) => ar);
    const chips = (lst) => lst.length ? lst.map(([ch, v]) => `<span class="chip">${esc(chAr(ch))} <small>${money(v)}</small></span>`).join("") : `<span class="sub">لا تجارة مسجّلة</span>`;
    const bluf = blufOf(S), angles = anglesOf(S);
    lastBluf = { title: `${la} و${lb}: الخلاصة أولاً (الأطلس الشامل، مختبر العلاقات)`, lines: bluf };

    const tlist = (lst) => lst.slice(0, 8).map((q) => `<li><a href="https://www.wikidata.org/wiki/${q}" target="_blank" rel="noopener"><bdi>${esc(TRE[q][0])}</bdi></a>${TRE[q][2] ? ` <small>(${TRE[q][2]})</small>` : ""}</li>`).join("");
    const sclist = (lst) => lst.slice(0, 6).map((r) => `<li><b dir="ltr">${esc(r[0])}</b> <small>${r[1] ?? ""} · <bdi>${esc(r[2])}</bdi></small></li>`).join("");
    const kv = (k, v, s) => `<div class="rl-kv"><span>${k}</span><b>${v}</b>${s ? `<small>${s}</small>` : ""}</div>`;
    const src = Object.values(M.sources).map((s) => `<li>${esc(s.attribution)} — ${esc(s.license)}</li>`).join("");
    return `
      <div class="rd-bluf rl-bluf" role="note"><span class="rd-k">الخلاصة أولاً</span>${bluf.map((l) => `<p>${esc(l)}</p>`).join("")}</div>
      ${angles.length ? `<section class="rl-sec rl-angles"><h3>زوايا المبادرة</h3><div class="rl-ang">${angles.map(([t, d]) => `<div class="rl-a"><b>${esc(t)}</b><p>${esc(d)}</p></div>`).join("")}</div><p class="sub">${esc(G._why)}</p></section>` : ""}
      <div class="rl-grid">
        ${S.ev?.length ? `<section class="rl-sec"><h3>أحداث مفصلية</h3><ul class="rl-ev">${S.ev.map((e) => `<li><b>${esc(e.date)}</b> ${esc(e.ar)} <small>${evRefs(e.source, e.more, e.note)}</small></li>`).join("")}</ul><p class="sub">وقائع موثّقة باقتباس مطابق من مصدرها، تضع الأرقام في سياقها؛ لا حكم عليها.</p></section>` : ""}
        <section class="rl-sec"><h3>الاقتصاد: التجارة السلعية</h3>
          <div class="rl-kvs">${kv(`من ${la} إلى ${lb}`, money(ab[1]), `${Y[1]} · ${chg(ab[0], ab[1])} عن ${Y[0]}`)}${kv(`من ${lb} إلى ${la}`, money(ab[3]), `${Y[1]} · ${chg(ab[2], ab[3])} عن ${Y[0]}`)}${kv(`ترتيب ${lb} عند ${la}`, rA ? `رقم ${rA}` : "—", pct(shA))}${kv(`ترتيب ${la} عند ${lb}`, rB ? `رقم ${rB}` : "—", pct(shB))}</div>
          ${XA && XB ? `<div class="rl-kvs">${kv(`مواليد ${la} في ${lb}`, S.migAB ? people(S.migAB[1]) : "—", S.migAB ? `2024 · ${chg(S.migAB[0], S.migAB[1])} عن 2010` : "أقل من 500")}${kv(`مواليد ${lb} في ${la}`, S.migBA ? people(S.migBA[1]) : "—", S.migBA ? `2024 · ${chg(S.migBA[0], S.migBA[1])} عن 2010` : "أقل من 500")}</div>` : ""}
          <h4 class="dp-h">ثلاثون سنة من التجارة</h4>${histSvg(A, B, ca.id, cb.id, la, lb)}
          <h4 class="dp-h">ما تبيعه ${esc(la)} ${esc(li(lb))}</h4><div class="chips">${chips(ab[4])}</div>
          <h4 class="dp-h">ما تبيعه ${esc(lb)} ${esc(li(la))}</h4><div class="chips">${chips(ab[5])}</div>
        </section>
        <section class="rl-sec"><h3>النفوذ السياسي: التصويت في الجمعية العامة</h3>${ungaSvg(ua, ub, la, lb)}
          <p class="sub">النقطة المثالية بعدٌ واحد مقدَّر من التصويت الاسمي: الأعلى أقرب إلى مواقف الولايات المتحدة والغرب، والأدنى إلى إجماع العالم النامي. التقارب تقارب تصويت لا تحالف.</p></section>
        <section class="rl-sec"><h3>المواثيق: المعاهدات المشتركة</h3>
          ${bilat.length ? `<h4 class="dp-h">ثنائية (${bilat.length})</h4><ul class="fs-list">${tlist(bilat)}</ul>` : `<p class="sub">لا معاهدة ثنائية بينهما في السجل.</p>`}
          ${multi.length ? `<h4 class="dp-h">متعددة الأطراف (${multi.length})</h4><ul class="fs-list">${tlist(multi)}</ul>` : ""}
          <p class="sub">سجل ويكي بيانات جزئي: غياب معاهدة منه لا يعني غيابها.</p></section>
        ${XA && XB ? `<section class="rl-sec"><h3>التكتلات والمنظمات</h3>
          ${selShared.length ? `<h4 class="dp-h">تكتلات انتقائية مشتركة (${selShared.length})</h4><div class="chips">${selShared.map((q) => `<a class="chip" href="${document.getElementById("v-bloc") ? "" : "index.html"}#/bloc/${q}">${esc(ORG[q][0])} <small>${ORG[q][2]}</small></a>`).join("")}</div>` : `<p class="sub">لا تكتّل انتقائياً مشتركاً.</p>`}
          ${onlyA.length ? `<h4 class="dp-h">${esc(la)} فيها و${esc(lb)} ليست</h4><div class="chips">${onlyA.slice(0, 8).map((q) => `<span class="chip">${esc(ORG[q][0])}</span>`).join("")}</div>` : ""}
          ${onlyB.length ? `<h4 class="dp-h">${esc(lb)} فيها و${esc(la)} ليست</h4><div class="chips">${onlyB.slice(0, 8).map((q) => `<span class="chip">${esc(ORG[q][0])}</span>`).join("")}</div>` : ""}
          <p class="sub">يجتمعان في ${count(sharedOrgs.length, ["لا منظمة", "منظمة واحدة", "منظمتين", "منظمات", "منظمةً"])} إجمالاً. العدد: أعضاء المنظمة في سجل ويكي بيانات (${esc(RR._meta.profile_date)})، والانتقائية 60 عضواً فأقل.</p></section>` : ""}
        <section class="rl-sec"><h3>مجلس الأمن</h3>
          <div class="rl-kvs">${kv(la, count(A.unsc.length, RES), A.unsc[0] ? `آخرها ${A.unsc[0][1]}` : "")}${kv(lb, count(B.unsc.length, RES), B.unsc[0] ? `آخرها ${B.unsc[0][1]}` : "")}${kv("معاً", count(jointSC.length, RES), "")}</div>
          ${jointSC.length ? `<h4 class="dp-h">قرارات تخصهما معاً</h4><ul class="fs-list">${sclist(jointSC)}</ul>` : ""}
          ${!jointSC.length && (A.unsc.length || B.unsc.length) ? `<h4 class="dp-h">آخر ما يخص كلاً منهما</h4><ul class="fs-list">${sclist([...A.unsc.slice(0, 3), ...B.unsc.slice(0, 3)])}</ul>` : ""}
          <p class="sub">القرار «يخص» الدولة إن ورد اسمها في موضوعاته أو بند جدول أعماله، لا أنه يدينها.</p></section>
        <section class="rl-sec"><h3>الذاكرة: الإرث المشترك</h3>
          ${sh.length ? `<div class="chips">${shEnt.map((k) => `<span class="chip">${esc(entAr(k))} <small>${sh.filter(([, x]) => x === k).map(([y]) => yearText(y)).join("، ")}</small></span>`).join("")}</div>` : S.shP.length ? "" : `<p class="sub">لم يحكم كيان سياسي واحد أرضَيهما في خريطة واحدة من خرائط الأطلس.</p>`}
          ${S.shP.length ? `<h4 class="dp-h">إرث جزئي: في موضع العمران لا في أغلب المساحة</h4><div class="chips">${[...new Set(S.shP.map(([, k]) => k))].map((k) => `<span class="chip">${esc(entAr(k))} <small>${S.shP.filter(([, x]) => x === k).map(([y]) => yearText(y)).join("، ")}</small></span>`).join("")}</div>` : ""}
          <p class="sub">من محرك العمق: الكيان الذي غطّى ربع أرض الدولة فأكثر في الخريطة. والجزئي بثقل سكان مدن اليوم. واقعة تحليلية لا دعوى حق.</p></section>
        <section class="rl-sec"><h3>المآلات: الموقع على مصفوفة السيناريوهات</h3>${quad(fa, fb, la, lb)}
          <div class="rl-kvs">${pa ? kv(`${la}: العمر الوسيط`, `${Math.round(pa.now)} ← ${Math.round(pa.y2050)}`, "2024 ← 2050") : ""}${pb ? kv(`${lb}: العمر الوسيط`, `${Math.round(pb.now)} ← ${Math.round(pb.y2050)}`, "2024 ← 2050") : ""}</div></section>
      </div>
      ${pairSunan.length || pairClaims.length ? `<div class="rl-grid"><section class="rl-sec"><h3>الفرضيات التي تبني عليها القراءة</h3>${pairSunan.length ? `<ul class="fs-list">${pairSunan.map((x) => `<li><a href="map.html#s${SN[x][3]}">${esc(SN[x][0])}</a>${SN[x][1] ? ` <small>(${esc(SN[x][1])})</small>` : ""}</li>`).join("")}</ul>` : ""}<p class="sub">سنن ابن خلدون فرضيات تُختبر لا قوانين.</p></section>
        <section class="rl-sec"><h3>شواهد موثّقة على أرضيهما</h3>${pairClaims.length ? `<ul class="fs-list">${pairClaims.map(([[cid, st, , , place, , g], who]) => `<li><a href="map.html#c${cid}">${esc(st)}</a> <small>(${esc(who)} · ${esc(place)})</small>${window.claimGradeHtml(g, RR?._meta.grade_scale)}</li>`).join("")}</ul>` : `<p class="sub">لا شاهد موثّقاً عن أرضيهما بعد.</p>`}</section></div>` : ""}
      <details class="dp-about rl-about"><summary>المنهج والمصادر</summary><ul>${M.assumptions.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><ul>${src}</ul></details>`;
  }

  // الواجهة: صفحة كاملة فوق الخريطة، باختيار دولتين، ورابط قابل للمشاركة (#rel-EGY-TUR)
  let el = null;
  let opener = null; // العنصر الذي فُتح منه المختبر: يعود إليه التركيز عند الإغلاق
  async function open(a, b) {
    if (!el || el.hidden) opener = document.activeElement;
    await ensure();
    if (!el) {
      el = document.createElement("section");
      el.id = "rel";
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-modal", "true");
      el.setAttribute("aria-labelledby", "rel-title");
      document.body.append(el);
      el.addEventListener("click", (e) => {
        if (e.target.closest("[data-rel-close]")) close();
        if (e.target.closest("[data-rel-print]")) window.print();
        const cp = e.target.closest("[data-rel-copy]");
        if (cp && lastBluf) {
          const txt = [lastBluf.title, ...lastBluf.lines, "", `المصدر: ${location.href}`].join("\n");
          const say = (t) => { cp.textContent = t; setTimeout(() => { cp.textContent = "انسخ الخلاصة"; }, 2200); };
          (navigator.clipboard?.writeText(txt) ?? Promise.reject()).then(() => say("نُسخت مع رابطها ✓"), () => say("تعذّر النسخ"));
        }
        if (e.target.closest("[data-rel-swap]")) { const [x, y] = [el.querySelector("#rel-a").value, el.querySelector("#rel-b").value]; show(y, x); }
      });
      el.addEventListener("change", (e) => { if (e.target.matches("#rel-a, #rel-b")) show(el.querySelector("#rel-a").value, el.querySelector("#rel-b").value); });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && el && !el.hidden) close(); });
    }
    const opts = Object.entries(IDX.countries).sort((x, y) => x[1].ar.localeCompare(y[1].ar, "ar")).map(([n, c]) => `<option value="${esc(n)}">${esc(c.ar)}</option>`).join("");
    el.innerHTML = `<div class="rl-head"><div class="rl-brand"><span class="rl-k">مختبر العلاقات</span><h2 id="rel-title">العلاقة بين دولتين</h2></div>
      <div class="rl-pick"><label><span class="sr">الدولة الأولى</span><select id="rel-a">${opts}</select></label><button type="button" class="rl-swap" data-rel-swap aria-label="بدّل الدولتين" title="بدّل">⇄</button><label><span class="sr">الدولة الثانية</span><select id="rel-b">${opts}</select></label></div>
      <div class="rl-acts"><a class="rl-btn" id="rel-paper" href="#">ورقة المبادرة</a><button type="button" class="rl-btn" data-rel-copy>انسخ الخلاصة</button><button type="button" class="rl-btn" data-rel-print>اطبع</button></div>
      <button type="button" class="rl-close" data-rel-close aria-label="أغلق مختبر العلاقات">✕</button></div><div class="rl-body" id="rel-body"></div>`;
    el.hidden = false;
    document.body.classList.add("rel-open");
    await show(a, b);
    el.querySelector("#rel-a").focus();
  }
  async function show(a, b) {
    el.querySelector("#rel-a").value = a;
    el.querySelector("#rel-b").value = b;
    const body = el.querySelector("#rel-body");
    body.innerHTML = `<p class="sub">جارٍ القراءة…</p>`;
    try { body.innerHTML = a === b ? `<p class="sub">اختر دولتين مختلفتين.</p>` : await render(a, b); }
    catch { body.innerHTML = `<p class="sub">تعذّر تحميل بيانات هذه العلاقة. أعد المحاولة بعد قليل.</p>`; return; }
    const ia = IDX.countries[a]?.id, ib = IDX.countries[b]?.id;
    if (ia && ib) history.replaceState(null, "", `#rel-${ia}-${ib}`);
    // ورقة المبادرة في غرفة القراءة (index.html)، من أي صفحة فُتح منها المختبر
    const pl = el.querySelector("#rel-paper");
    if (pl) { pl.hidden = !(ia && ib); pl.href = `${document.getElementById("v-paper") ? "" : "index.html"}#/paper/${ia}-${ib}`; }
  }
  function close() {
    if (!el) return;
    el.hidden = true;
    document.body.classList.remove("rel-open");
    if (location.hash.startsWith("#rel-")) history.replaceState(null, "", location.pathname + location.search);
    if (opener && opener !== document.body && document.contains(opener)) opener.focus();
    opener = null;
  }
  // قسم «علاقاتها الدولية» في بطاقة دولة اليوم: أكبر شركائها تجارةً، وأقرب الدول إليها تصويتاً، ومجلس الأمن، والمعاهدات؛
  // وكل دولة تفتح مختبر العلاقات معها
  async function countryHtml(name) {
    await ensure();
    const c = IDX.countries[name];
    if (!c) return `<p class="sub">لا سجل علاقات لهذه الدولة.</p>`;
    const C = await country(c.id), Y = IDX._meta.trade_years;
    const tot = C.trade.total[1] + C.trade.total[3];
    const byId = Object.fromEntries(Object.entries(IDX.countries).map(([n, x]) => [x.id, n]));
    const top = Object.entries(C.trade.partners).slice(0, 6).map(([id, v]) => `<button type="button" class="chip" data-rel-pair="${esc(name)}|${esc(byId[id])}">${esc(nameOf(id))} <small>${pct(tot ? (v[1] + v[3]) / tot : 0)}</small></button>`).join("");
    const me = C.unga.length ? C.unga[C.unga.length - 1] : null;
    const near = me ? Object.entries(IDX.countries).filter(([n, x]) => n !== name && x.unga?.[0] === me[0]).map(([n, x]) => [n, Math.abs(x.unga[1] - me[1])]).sort((a, b) => a[1] - b[1]).slice(0, 6) : [];
    const nearHtml = near.map(([n, d]) => `<button type="button" class="chip" data-rel-pair="${esc(name)}|${esc(n)}">${esc(IDX.countries[n].ar)} <small>${d.toFixed(2)}</small></button>`).join("");
    return `<div class="rl-kvs">${`<div class="rl-kv"><span>تجارتها السلعية ${Y[1]}</span><b>${money(tot)}</b><small>صادرات ${money(C.trade.total[1])}</small></div>`}${me ? `<div class="rl-kv"><span>موقعها في الجمعية العامة ${me[0]}</span><b><bdi dir="ltr">${me[1].toFixed(2)}</bdi></b><small>الأعلى أقرب إلى مواقف الغرب</small></div>` : ""}<div class="rl-kv"><span>قرارات مجلس الأمن</span><b>${count(C.unsc.length, RES)}</b><small>${C.unsc[0] ? `آخرها ${C.unsc[0][1]}` : ""}</small></div><div class="rl-kv"><span>معاهدات في السجل</span><b>${count(C.treaties.length, TRT)}</b><small>ويكي بيانات، جزئي</small></div></div>
      ${top ? `<h4 class="dp-h">أكبر شركائها تجارةً</h4><div class="chips">${top}</div>` : ""}
      ${nearHtml ? `<h4 class="dp-h">أقرب الدول إليها في التصويت</h4><div class="chips">${nearHtml}</div>` : ""}
      <p class="sub">اضغط دولة لتفتح مختبر العلاقات بينهما.</p>`;
  }
  const fillCountry = () => { for (const el of document.querySelectorAll("[data-rel-country]")) { const n = el.dataset.relCountry; el.removeAttribute("data-rel-country"); countryHtml(n).then((h) => { el.querySelector(".dp-body").innerHTML = h; }).catch(() => el.remove()); } };
  window.relationsCountryHtml = (name) => { setTimeout(fillCountry, 0); return `<section class="card-sec dp-sec" data-rel-country="${esc(name)}"><h3>علاقاتها الدولية</h3><div class="dp-body"><p class="sub">جارٍ التحميل…</p></div><div class="card-actions"><button type="button" class="chip" data-rel-pair="${esc(name)}|">افتح مختبر العلاقات</button></div></section>`; };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rel-pair]");
    if (!b) return;
    const [x, y] = b.dataset.relPair.split("|");
    open(x, y || (x === "Turkey" ? "Egypt" : "Turkey"));
  });
  window.openRelations = open;
  // درجة الشاهد كما تُعرض في ملف الدولة وصفحة العلاقة: [الرمز، النطاق، وسبب الدرجة إن كانت 4 فأضعف]
  // نسخة قديمة من البيانات في ذاكرة المتصفح بعد نشر جديد: يظهر الشاهد بلا درجة بدل أن تتعطل الصفحة
  window.claimGradeHtml = (g, sc) => {
    if (!Array.isArray(g) || !sc) return "";
    const [code, scope, why] = g;
    const label = sc.info[scope][code[1]], tip = `المصدر (${code[0]}): ${sc.source[code[0]]}. المعلومة (${code[1]}): ${label}. ${sc.scope_note[scope]}`;
    return `<p class="cg"><span class="chip grade grade-${code[1]}" title="${esc(tip)}"><b dir="ltr">${esc(code)}</b> ${esc(label)}</span></p>` +
      (why ? `<p class="cg-w"><b>سبب ضعف الدرجة:</b> ${esc(why)}</p>` : "");
  };
  window.relationsPairStats = pairStats;
  window.relationsBluf = blufOf;
  window.relationsAngles = anglesOf;
  // المسافة في التصويت بكلمة يفهمها القارئ، بعتبات المختبر المعلنة (close_unga وfar_unga في scripts/config/relations.json)
  const distWord = (d, en = false) => {
    const G = IDX?._meta?.angles ?? { close_unga: 0.5, far_unga: 1.5 };
    return d <= G.close_unga ? (en ? "close" : "قريبة") : d >= G.far_unga ? (en ? "far apart" : "بعيدة") : (en ? "moderate" : "متوسطة");
  };
  window.relationsHelpers = { money, pct, count, li, chg, chAr, RES, TRT, people, DIASPORA_BIG, distWord, evRefs, srcName, partialTxt, postTxt, gapTxt, heirList };
  window.relationsIndex = ensure;
  // رابط مشارَك: #rel-EGY-TUR
  const m = location.hash.match(/^#rel-([A-Z0-9]{3})-([A-Z0-9]{3})$/);
  if (m) ensure().then((I) => { const byId = Object.fromEntries(Object.entries(I.countries).map(([n, c]) => [c.id, n])); if (byId[m[1]] && byId[m[2]]) open(byId[m[1]], byId[m[2]]); });
})();
