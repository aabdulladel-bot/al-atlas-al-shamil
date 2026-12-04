// خطة العرض السينمائي لكل خطوة: ماذا يُقال، وبأي ترتيب، وكم يبقى على الشاشة.
// القاعدة: المدة ناتجة عن المحتوى لا مفروضة عليه. لا يُحذف شاهد لتقصير الرحلة، ولا يُضاف شيء لتطويلها.
//   - نص الادعاء الموثّق يُعرض دائماً (هو الشاهد). وجملة الربط تُحذف إن كان الادعاء يقولها، فالنص الموثّق أولى من صياغة الرحلة.
//   - الاقتباس بلغته الأصلية والتحفظ يظهران في بطاقة الشاهد بالتوازي مع الترجمة، فلا يزيدان زمن الخطوة.
//   - الشاهد المقيِّد يُعرض كاملاً مع سبب تقييده وتحفظ السُّنّة، ولا يُختصر أبداً.
//   - زمن القراءة بحسب نوع النص: جملة الربط أسرع، ونص الشاهد والقيد أبطأ.
// يستعمله web/cinema.js في المتصفح، وscripts/tour_audit.mjs في التدقيق (بالدوال نفسها، فلا يختلف الحساب بينهما).
(function (root) {
  const words = (t) => String(t ?? "").split(/\s+/).filter(Boolean);
  const wc = (t) => words(t).length;

  // مواضع القطع: لا يُترك في آخر المقطع لفظ يطلب ما بعده (حرف جر، أداة، موصول، فعل ناقص)،
  // ولا يبدأ مقطع بصفة ترتيبية تتبع موصوفها («القرن | التاسع عشر»). ويُفضَّل أن يبدأ المقطع بما تُستأنف به العبارة.
  const NEEDS_NEXT = new Set(("قد أن إن أنّ إنّ لا لم لن ما في من إلى على عن مع بين حتى عند كل بعض غير الذي التي الذين اللذين " +
    "و أو أي ثم لكن بل منذ نحو دون سوى مثل لأن لأنه كأن كان كانت يكون تكون ليس ليست أما إذا لو كي قبل بعد خلال ضد عبر لدى").split(" "));
  const NO_START = /^(الأول|الأولى|الثاني|الثانية|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر|الحادي)$/;
  const GOOD_START = /^(يرى|يقول|يذكر|يصف|يقرر|أن|إن|في|إلى|من|على|عن|مع|حين|لأن|بعد|قبل|حتى|الذي|التي|الذين|لكن|بل|ثم|أو|ف\S{2,}|و\S{2,})$/;
  const bare = (w) => String(w).replace(/[«»()"'.,،؛:!؟?]/g, "");
  function breakCost(a, b) {
    const last = bare(a.split(" ").pop()), first = bare(b.split(" ")[0]);
    let c = 0;
    if (NEEDS_NEXT.has(last)) c += 14;
    if (NO_START.test(first)) c += 15;
    if (GOOD_START.test(first)) c -= 0.75;
    return c;
  }
  // تقسيم أمثل بالبرمجة الديناميكية: أقل المقاطع، متقاربة الطول، بأقل قطع رديء.
  // المقطع لا يزيد على max كلمات، إلا بكلمة واحدة حين لا يُتجنَّب قطع رديء بغيرها؛ والوحدة الأطول من ذلك تبقى وحدها
  function splitUnits(ws, max) {
    const n = ws.length, W = ws.map(wc), best = Array(n + 1).fill(Infinity), from = Array(n + 1).fill(-1);
    best[0] = 0;
    for (let j = 1; j <= n; j++) for (let i = j - 1; i >= 0; i--) {
      const len = W.slice(i, j).reduce((s, x) => s + x, 0);
      if (len > max + 1 && j - i > 1) break;
      const size = 4 + (len > max ? 12 : 0) + (max - Math.min(len, max)) ** 2 + (len === 1 && n > 1 ? 5 : 0);
      const cost = best[i] + size + (i > 0 ? breakCost(ws[i - 1], ws[i]) : 0);
      if (cost < best[j]) { best[j] = cost; from[j] = i; }
    }
    const parts = [];
    for (let j = n; j > 0; j = from[j]) parts.unshift(ws.slice(from[j], j).join(" "));
    return parts;
  }

  // الجملة تُقسم عند الترقيم، ثم كل عبارة إلى مقاطع متوازنة لا تزيد على max كلمات
  function chunkText(text, max) {
    const out = [];
    const clauses = String(text ?? "").replace(/\s+/g, " ").trim().split(/(?<=[،؛:.!؟?])\s+/);
    for (const clause of clauses) {
      // ما بين القوسين أو علامتي التنصيص وحدة واحدة لا يُقطع وسطها، فلا يظهر «(بعد 650م)» نصفين أو وحده
      // والعدد لا يُفصل عن معدوده («227 دولة»)
      const ws = (clause.match(/\([^)]*\)\S*|«[^»]*»\S*|\S+/g) ?? []).reduce((a, w) => {
        // والعدد المركّب وحدة: «التاسع عشر»، «أحد عشر»
        if (a.length && (/^[\d٠-٩][\d٠-٩.,٫]*$/.test(a[a.length - 1]) || /^(عشر|عشرة)[.،؛:]?$/.test(w))) a[a.length - 1] += ` ${w}`; else a.push(w);
        return a;
      }, []);
      if (!ws.length) continue;
      out.push(...splitUnits(ws, max));
    }
    // مقطع من كلمة واحدة في آخر الجملة يُضم إلى ما قبله، فلا تومض كلمة يتيمة
    for (let i = out.length - 1; i > 0; i--) if (wc(out[i]) === 1 && wc(out[i - 1]) < max + 1) { out[i - 1] += ` ${out[i]}`; out.splice(i, 1); }
    return out.map((t) => t.replace(/[.،؛:]$/, ""));
  }
  // ملّي ثانية لكل كلمة: جملة الربط سرد خفيف، والشاهد والقيد يُقرآن بتأنٍّ، ونص ابن خلدون أبطأ
  const RATE = { frame: 250, claim: 285, limit: 300, note: 285, caution: 300, quant: 290, quote: 330 };
  const chunkMs = (c) => Math.max(1100, Math.min(3200, 380 + wc(c.t) * (RATE[c.kind] ?? 270)));
  const GAP = 300; // نفَس بين فكرتين

  // الكلمات الدالّة بعد إزالة التشكيل والسوابق الشائعة، لقياس ما تضيفه جملة على أخرى
  function keyWords(t) {
    return String(t ?? "").replace(/[ً-ْـ]/g, "").replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
      .replace(/[^ء-يa-zA-Z0-9 ]/g, " ").split(/\s+/).filter((x) => x.length > 2)
      .map((x) => x.replace(/^(وال|بال|فال|كال|لل|ال)/, "").replace(/^و(?=..)/, ""));
  }
  // نسبة كلمات a الدالّة التي لا ترد في b
  function novelty(a, b) {
    const A = keyWords(a), B = new Set(keyWords(b));
    if (!A.length) return 0;
    return A.filter((x) => !B.has(x)).length / A.length;
  }
  const shortSrc = (s) => String(s ?? "").split(" (")[0].trim();
  const QUOTE_MAX = 22; // الاقتباس الأطول يبقى في وضع القراءة كاملاً، ولا يُعرض مقطوعاً

  // ما لم يُقل بعد: الجمل التامة التي تضيف ثلث كلماتها الدالّة على الأقل إلى ما قيل في الخطوة.
  // يطبَّق على النص التحريري وحده (جملة الربط، وسبب التقييد، والتحفظ)؛ نص الشاهد الموثّق لا يُمسّ أبداً.
  function fresh(text, said) {
    const clauses = String(text ?? "").replace(/\s+/g, " ").trim().split(/(?<=[؛.])\s+/); // جملة تامة لا عبارة: ما بعد الفاصلة أو النقطتين يتعلق بما قبلها، فحذف أوله يترك نصفاً بلا معنى
    const kept = clauses.filter((c) => novelty(c, said.join(" ")) >= 0.34);
    return { text: kept.join(" "), dropped: clauses.length - kept.length };
  }

  // أفكار الخطوة بالترتيب. لكل فكرة نوعها ونصها وإسنادها، ورقم الشاهد الذي تخصه (لربط الدبوس والبطاقة به)
  function stepBeats(st) {
    const beats = [];
    const claims = st.items.filter((it) => it.statement);
    if (st.kind === "khaldun") {
      const it = st.items.find((x) => x.khaldun);
      const q = it?.khaldun?.[0];
      if (q && wc(q.quote) <= 24) beats.push({ kind: "quote", text: q.quote, src: `ابن خلدون، المقدمة · ${q.location}` });
      else beats.push({ kind: "claim", text: it?.hypothesis ?? st.frame, src: "فرضية السُّنّة" });
      return beats;
    }
    if (st.kind === "end") return [{ kind: "frame", text: st.frame, src: null }];
    // جملة الربط تبقى ما دامت تضيف ثلث كلماتها الدالّة على الأقل إلى النص الموثّق في الخطوة:
    // نصوص الشواهد، وأسباب تقييدها وتحفظات السُّنّة (من sunan.json). فإن قالها ذلك النص، قاله هو لا هي
    const all = [...claims.flatMap((c) => [c.statement, c.note ?? ""]), ...st.items.map((it) => it.caution ?? "")].join(" ");
    const frameAdds = !claims.length || novelty(st.frame, all) >= 0.34;
    const said = [];
    beats.omitted = [];
    if (frameAdds) { beats.push({ kind: st.kind === "limits" ? "limit" : "frame", text: st.frame, src: st.kind === "quant" ? "الاختبار الكمي · Seshat" : null }); said.push(st.frame); }
    else beats.omitted.push({ kind: "frame", text: st.frame, why: "النص الموثّق في الخطوة يقولها" });
    claims.forEach((c, i) => {
      beats.push({
        kind: st.kind === "limits" ? "limit" : "claim", text: c.statement, src: shortSrc(c.attributed_to), claim: i,
        card: { quote: wc(c.quote) <= QUOTE_MAX ? c.quote : null, src: c.attributed_to, hedge: c.hedge, limit: st.kind === "limits" },
      });
      said.push(c.statement);
      // سبب التقييد: ما يضيفه منه إلى ما قيل
      if (c.note) {
        const f = fresh(c.note, said);
        if (f.text) { beats.push({ kind: "note", text: f.text, src: "لماذا يقيِّد", claim: i }); said.push(f.text); }
        if (f.dropped) beats.omitted.push({ kind: "note", text: c.note, why: `${f.dropped} جملة مقولة قبلها` });
      }
    });
    for (const it of st.items) if (it.caution) {
      const f = fresh(it.caution, said);
      if (f.text) { beats.push({ kind: "caution", text: f.text, src: "تحفظ على السُّنّة", caution: it.caution }); said.push(f.text); }
      if (f.dropped) beats.omitted.push({ kind: "caution", text: it.caution, why: `${f.dropped} جملة مقولة قبلها` });
    }
    // الاختبار الكمي: نصوص النطاقات متوازية البنية (الجملة نفسها برقم آخر)، فتُكتب كاملة في لوحته،
    // ويُقال أولها كاملاً لأنه يشرح المقياس، ثم حكم كل نطاق بعده مع إضاءة صفّه ونصّه الكامل في اللوحة
    if (st.kind === "quant") st.items.filter((it) => it.scope).forEach((it, i, rows) => {
      const parallel = i > 0 && novelty(it.text, rows[0].text) < 0.34;
      beats.push({ kind: "quant", text: parallel ? `${it.scope}: ${it.verdict}` : it.text, src: `${it.scope} · ${it.verdict}`, row: i });
    });
    return beats;
  }

  // المقاطع مرتبة بأزمنتها من بداية النص في الخطوة، ومعها رقم الفكرة التي تنتمي إليها
  function stepTimeline(st, max) {
    const chunks = [];
    let t = 0;
    stepBeats(st).forEach((b, bi) => {
      if (bi) t += GAP;
      chunkText(b.text, max).forEach((x, ci) => {
        const c = { t: x, kind: b.kind, src: b.src, beat: bi, first: ci === 0, at: t, b };
        chunks.push(c);
        t += chunkMs(c);
      });
    });
    return { chunks, textMs: t };
  }

  root.tourPlan = { chunkText, chunkMs, stepBeats, stepTimeline, novelty, shortSrc, wc };
})(typeof window !== "undefined" ? window : globalThis);
