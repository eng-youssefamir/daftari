/* os-insights.js: automatic evaluation of a period from your own data (tasks, study, habits, focus, mood, and the text you write).
   Everything runs in this browser. The text analysis is lexicon based (Arabic + a little English), so it is approximate. */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u;
  function S() { return OS.S; }

  /* ---------- Arabic text helpers ---------- */
  function norm(w) {
    w = String(w).toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه');
    if (w.length > 4 && /^(وال|بال|كال|فال)/.test(w)) w = w.slice(3);
    else if (w.length > 3 && /^(ال|لل)/.test(w)) w = w.slice(2);
    if (w.length > 5 && w[0] === 'و') w = w.slice(1);
    return w;
  }
  function tokens(text) { return (String(text).match(/[\u0600-\u06FFa-zA-Z']+/g) || []).map(norm).filter(function (w) { return w.length > 1; }); }
  function setOf(list) { var o = {}; list.forEach(function (w) { o[norm(w)] = 1; }); return o; }
  var STOP = setOf('في من علي الي عن ان او ثم هذا هذه ذلك تلك كان كانت يكون ما لا لم لن قد كل بعض مع بعد قبل هو هي انا نحن انت هم التي الذي ده دي دا ايه عشان لان لكن اي حتي حين عند بين فقط جدا كمان بس يوم اليوم امس غدا شيء شي اني انه انها كنت كنا ليس ليست هناك هنا لقد لدي عندي معي ايضا كذلك اذا اذ بل او the and for with that this was are but not you your have has had from just very then than into'.split(' '));
  var NEGATORS = setOf(['لا', 'ما', 'لم', 'لن', 'مش', 'بدون', 'غير', 'ليس', 'not', 'no']);
  var POS = setOf(['انجز', 'انجزت', 'اتممت', 'اكملت', 'خلصت', 'نجح', 'نجحت', 'تقدم', 'تقدمت', 'تحسن', 'تحسنت', 'تعلم', 'تعلمت', 'فهمت', 'استوعبت', 'ركز', 'ركزت', 'التزم', 'التزمت', 'استمر', 'استمررت', 'بدات', 'نشيط', 'نشاط', 'حماس', 'متحمس', 'سعيد', 'سعاده', 'فخور', 'فخر', 'ممتن', 'امتنان', 'شكر', 'مرتاح', 'راحه', 'هادي', 'هدوء', 'واثق', 'ثقه', 'متفائل', 'امل', 'رائع', 'ممتاز', 'جيد', 'افضل', 'مبسوط', 'استمتعت', 'سلام', 'طاقه', 'منتج', 'انتاجيه', 'حققت', 'قوي', 'صبر', 'تنظيم', 'نظمت', 'رتبت']);
  var NEG = setOf(['تعب', 'تعبان', 'تعبت', 'متعب', 'ارهاق', 'مرهق', 'ارهقت', 'ضغط', 'مضغوط', 'قلق', 'قلقان', 'توتر', 'متوتر', 'كسل', 'كسلان', 'كسول', 'تاجيل', 'اجلت', 'ماطلت', 'تسويف', 'ضيعت', 'ضياع', 'ضايع', 'فشل', 'فشلت', 'محبط', 'احباط', 'حزن', 'حزين', 'زهق', 'زهقان', 'ملل', 'مشتت', 'تشتت', 'نسيت', 'تاخرت', 'متاخر', 'عاجز', 'خايف', 'خوف', 'غضب', 'زعلان', 'سيء', 'اسوا', 'يائس', 'ارق', 'صداع', 'مخنوق', 'ضيق', 'ندم', 'عالق', 'مشلول', 'بطيء', 'مستحيل']);
  var OVER = setOf(['تعب', 'تعبان', 'تعبت', 'متعب', 'ارهاق', 'مرهق', 'ارهقت', 'ضغط', 'مضغوط', 'توتر', 'متوتر', 'قلق', 'قلقان', 'مخنوق', 'ضيق', 'زهق', 'زهقان', 'ملل', 'مشتت', 'تشتت', 'عالق']);
  var PROC = setOf(['تاجيل', 'اجلت', 'ماطلت', 'تسويف', 'كسل', 'كسلان', 'كسول', 'نسيت', 'تاخرت', 'ضيعت']);
  var PROG = setOf(['انجز', 'انجزت', 'اتممت', 'اكملت', 'خلصت', 'تقدم', 'تقدمت', 'تعلمت', 'حققت', 'نجحت', 'تحسنت', 'التزمت', 'بدات']);
  function hit(set, w) { return !!set[w] || (w.length >= 5 && !!set[w.slice(0, -1)]) || (w.length >= 6 && !!set[w.slice(0, -2)]); }

  function analyze(texts) {
    var pos = 0, neg = 0, over = 0, proc = 0, prog = 0, freq = {}, words = 0;
    texts.forEach(function (t) {
      var tk = tokens(t);
      tk.forEach(function (w, i) {
        words++;
        var flip = (i > 0 && NEGATORS[tk[i - 1]]) || (i > 1 && NEGATORS[tk[i - 2]]);
        if (hit(POS, w)) { if (flip) neg++; else pos++; }
        else if (hit(NEG, w)) { if (flip) pos++; else neg++; }
        if (!flip) { if (hit(OVER, w)) over++; if (hit(PROC, w)) proc++; if (hit(PROG, w)) prog++; }
        if (w.length >= 3 && !STOP[w] && !NEGATORS[w]) freq[w] = (freq[w] || 0) + 1;
      });
    });
    var themes = Object.keys(freq).filter(function (k) { return freq[k] >= 2; }).sort(function (a, b) { return freq[b] - freq[a]; }).slice(0, 8).map(function (k) { return { w: k, n: freq[k] }; });
    var hits = pos + neg;
    return { n: texts.length, words: words, pos: pos, neg: neg, hits: hits, sentiment: hits ? (pos - neg) / hits : 0, over: over, proc: proc, prog: prog, themes: themes };
  }

  /* everything you wrote inside [from, to] */
  function collectTexts(from, to) {
    var out = [], st = S(), t0 = U.parse(from).getTime(), t1 = U.parse(to).getTime() + 864e5 - 1;
    var days = Math.round((U.parse(to) - U.parse(from)) / 864e5) + 1;
    for (var i = 0; i < days; i++) { var m = st.mood[U.addDays(from, i)]; if (m) ['note', 'intent', 'grat'].forEach(function (k) { if (m[k]) out.push(m[k]); }); }
    st.notes.forEach(function (n) { if (n.at >= t0 && n.at <= t1) out.push((n.title ? n.title + ' ' : '') + n.text); });
    st.tasks.forEach(function (t) { if (t.created >= t0 && t.created <= t1) out.push(t.title + (t.notes ? ' ' + t.notes : '')); });
    st.sessions.forEach(function (x) { if (x.date >= from && x.date <= to && x.note) out.push(x.note); });
    Object.keys(st.reviews).forEach(function (ws) { if (ws >= from && ws <= to) ['wins', 'hard', 'learn'].forEach(function (k) { if (st.reviews[ws][k]) out.push(st.reviews[ws][k]); }); });
    if (days >= 27) Object.keys(st.monthReviews).forEach(function (ym) { if (ym >= from.slice(0, 7) && ym <= to.slice(0, 7)) ['wins', 'hard', 'learn'].forEach(function (k) { if (st.monthReviews[ym][k]) out.push(st.monthReviews[ym][k]); }); });
    return out;
  }

  /* ---------- scoring ---------- */
  var W0 = { tasks: 25, study: 20, consist: 10, habits: 15, focus: 10, balance: 5, plan: 5, well: 10 };
  var NAMES = { tasks: 'إنجاز المهام', study: 'وقت التعلّم', consist: 'الانتظام', habits: 'العادات', focus: 'جودة التركيز', balance: 'التوازن بين المجالات', plan: 'دقة التقدير', well: 'الحالة والمزاج' };
  var W = W0;
  /* user-defined measuring rules (Settings -> معايير التقييم); defaults used when unset */
  function cfg() {
    var s = S().settings, w = {}, sw = s.weights || {};
    Object.keys(W0).forEach(function (k) { w[k] = sw[k] != null && sw[k] >= 0 ? +sw[k] : W0[k]; });
    return { dailyGoal: s.dailyGoal || 120, weeklyGoal: s.weeklyGoal || 600, studyDays: s.studyDays || 5, minSession: s.minSession || 25,
      restDays: Array.isArray(s.restDays) ? s.restDays : [], win: s.wheelDays || 14, weights: w };
  }
  function grade(s) { return s == null ? '-' : s >= 85 ? 'ممتاز' : s >= 70 ? 'جيد جداً' : s >= 55 ? 'جيد' : s >= 40 ? 'متوسط' : 'يحتاج إعادة ضبط'; }
  function avg(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }

  function evaluate(from, to) {
    var st = S(), td = U.today(), end = to > td ? td : to;
    if (end < from) return null;
    var K = cfg(), W = K.weights, days = Math.round((U.parse(end) - U.parse(from)) / 864e5) + 1, c = {}, why = {}, i, d;
    /* tasks due in the period */
    var due = 0, done = 0;
    for (i = 0; i < days; i++) { d = U.addDays(from, i); U.tasksOn(d).forEach(function (t) { due++; if (U.isDone(t, d)) done++; }); }
    if (due) { c.tasks = done / due * 100; why.tasks = done + ' من ' + due + ' مهمة مجدولة'; }
    /* study volume + consistency */
    var sess = st.sessions.filter(function (x) { return x.date >= from && x.date <= end; }), mins = sess.reduce(function (n, x) { return n + x.minutes; }, 0), sd = {};
    sess.forEach(function (x) { sd[x.date] = 1; });
    var studyDays = Object.keys(sd).length, goal = K.weeklyGoal * days / 7;
    if (goal) { c.study = Math.min(100, mins / goal * 100); why.study = U.fmtMin(mins) + ' من هدف ' + U.fmtMin(goal); }
    if (days >= 3 && (goal || sess.length)) { c.consist = Math.min(100, studyDays / (days * K.studyDays / 7) * 100); why.consist = 'تعلّم في ' + studyDays + ' من ' + days + ' أيام'; }
    /* habits against their own weekly target */
    if (st.habits.length) {
      var rs = st.habits.map(function (h) { var n = 0; for (var k = 0; k < days; k++) if (h.log[U.addDays(from, k)]) n++; var need = Math.max(1, (h.target || 7) / 7 * days); return Math.min(1, n / need); });
      c.habits = avg(rs) * 100; why.habits = 'متوسط التزامك بأهداف عاداتك';
    }
    /* focus quality: session length and share of deep (25+ min) work */
    if (sess.length) {
      var avgLen = mins / sess.length, deep = sess.filter(function (x) { return x.minutes >= K.minSession; }).reduce(function (n, x) { return n + x.minutes; }, 0);
      c.focus = Math.min(100, avgLen / K.minSession * 100) * 0.5 + (mins ? deep / mins * 100 : 0) * 0.5;
      why.focus = 'متوسط الجلسة ' + Math.round(avgLen) + ' د، و' + Math.round(mins ? deep / mins * 100 : 0) + '% منها جلسات ' + K.minSession + ' د فأكثر';
    }
    /* balance: how many life areas got real time */
    var touched = {};
    sess.forEach(function (x) { var sk = U.byId(st.skills, x.skillId); if (sk && sk.areaId) touched[sk.areaId] = 1; });
    st.tasks.forEach(function (t) { if (t.areaId) for (var k = 0; k < days; k++) { var dd = U.addDays(from, k); if (U.occurs(t, dd) && U.isDone(t, dd)) { touched[t.areaId] = 1; break; } } });
    var nt = Object.keys(touched).length;
    if ((due || sess.length) && st.areas.length) { c.balance = Math.min(100, nt / Math.min(4, st.areas.length) * 100); why.balance = nt + ' مجالات نالت وقتاً'; }
    /* estimate accuracy */
    var acc = [], ratios = [];
    st.tasks.forEach(function (t) { if (t.est > 0 && t.spent > 0 && t.status === 'done' && t.doneAt && U.ymd(new Date(t.doneAt)) >= from && U.ymd(new Date(t.doneAt)) <= end) { acc.push(1 - Math.min(1, Math.abs(t.spent - t.est) / t.est)); ratios.push(t.spent / t.est); } });
    if (acc.length >= 2) { c.plan = avg(acc) * 100; why.plan = 'مقارنة تقديرك بالوقت الفعلي في ' + acc.length + ' مهام'; }
    /* wellbeing: mood + tone of your own writing */
    var moods = [], hoursMood = {};
    for (i = 0; i < days; i++) { var m = st.mood[U.addDays(from, i)]; if (m && m.mood) moods.push(m.mood); }
    var texts = collectTexts(from, end), tx = analyze(texts), parts = [];
    if (moods.length) parts.push((avg(moods) - 1) / 4 * 100);
    if (tx.hits >= 3) parts.push((tx.sentiment + 1) / 2 * 100);
    if (parts.length) { c.well = avg(parts); why.well = (moods.length ? 'مزاج ' + avg(moods).toFixed(1) + '/5' : '') + (moods.length && tx.hits >= 3 ? ' + ' : '') + (tx.hits >= 3 ? 'نبرة كتابتك' : ''); }

    var sw = 0, sc = 0;
    Object.keys(c).forEach(function (k) { sw += W[k]; sc += W[k] * c[k]; });
    sw = sw || 0;
    var active = {}; sess.forEach(function (x) { active[x.date] = 1; });
    for (i = 0; i < days; i++) { d = U.addDays(from, i); if (U.tasksOn(d).some(function (t) { return U.isDone(t, d); })) active[d] = 1; if (Object.keys(st.habits).length && st.habits.some(function (h) { return h.log[d]; })) active[d] = 1; }
    var activeDays = Object.keys(active).length;
    return { from: from, to: end, days: days, score: sw ? sc / sw : null, comp: c, why: why, weight: sw, confidence: Math.round(Math.min(1, sw / 70) * Math.min(1, activeDays / Math.min(days, 4)) * 100),
      mins: mins, sessions: sess, studyDays: studyDays, due: due, done: done, tx: tx, ratios: ratios, moods: moods, activeDays: activeDays, goal: goal };
  }

  /* ---------- plain-language findings ---------- */
  function insights(ev, prev, self) {
    var out = [], c = ev.comp, st = S(), K0 = cfg;
    function add(type, text) { out.push({ type: type, text: text }); }
    if (ev.score != null && prev && prev.score != null) {
      var dd = Math.round(ev.score - prev.score);
      if (dd >= 8) add('good', 'ارتفع تقييمك ' + dd + ' نقطة عن الفترة السابقة.');
      else if (dd <= -8) add('warn', 'انخفض تقييمك ' + Math.abs(dd) + ' نقطة عن الفترة السابقة.');
    }
    if (c.tasks != null && ev.due >= 3) {
      if (c.tasks < 50) add('warn', 'أنجزتَ ' + ev.done + ' من ' + ev.due + ' مهمة مجدولة. غالباً تجدول أكثر مما يتسع له وقتك، فقلّل مهام اليوم إلى ما يتسع له وقتك فعلاً.');
      else if (c.tasks >= 85) add('good', 'أنجزتَ ' + ev.done + ' من ' + ev.due + ' مهمة مجدولة، وهذا التزام قوي بخطتك.');
    }
    if (c.study != null) {
      if (c.study < 50) add('warn', 'تعلّمك ' + U.fmtMin(ev.mins) + ' فقط من هدف ' + U.fmtMin(ev.goal) + '. حدّد وقتاً ثابتاً كل يوم، حتى لو 25 دقيقة.');
      else if (c.study >= 100) add('good', 'بلغتَ هدف التعلّم (' + U.fmtMin(ev.mins) + ').');
    }
    if (c.consist != null && ev.days >= 5 && ev.studyDays <= Math.floor(ev.days / 2)) add('warn', 'تعلّمتَ في ' + ev.studyDays + ' أيام فقط من ' + ev.days + '. التعلّم اليومية القصيرة أثبت من الجلسات الطويلة المتباعدة.');
    if (ev.sessions.length >= 3) {
      var avgLen = ev.mins / ev.sessions.length;
      if (avgLen < 20) add('tip', 'متوسط جلستك ' + Math.round(avgLen) + ' دقيقة فقط. جرّب جلسات 25 دقيقة مع إغلاق الإشعارات ليتعمّق تركيزك.');
      else if (c.focus >= 80) add('good', 'تركيزك عميق: متوسط جلستك ' + Math.round(avgLen) + ' دقيقة.');
      var hrs = {}; ev.sessions.forEach(function (x) { if (x.at) { var hh = new Date(x.at).getHours(); hrs[hh] = (hrs[hh] || 0) + x.minutes; } });
      var best = Object.keys(hrs).sort(function (a, b) { return hrs[b] - hrs[a]; })[0];
      if (best != null && ev.sessions.length >= 4 && hrs[best] / ev.mins >= 0.3) add('tip', 'أكثر وقتك إنتاجاً حول الساعة ' + best + ':00 (' + Math.round(hrs[best] / ev.mins * 100) + '% من تعلّمك). ضع فيها أصعب مهامك.');
    }
    if (ev.ratios.length >= 2) {
      var r = avg(ev.ratios);
      if (r > 1.3) add('warn', 'تستغرق مهامك في الواقع أطول من تقديرك بنحو ' + Math.round((r - 1) * 100) + '%. ضاعف تقديراتك الجديدة.');
      else if (r < 0.7) add('tip', 'تقدّر وقت مهامك أكثر مما تحتاج (تنتهي في ' + Math.round(r * 100) + '% من تقديرك). اضغط تقديراتك.');
    }
    var od = U.overdue().length;
    if (od >= 5) add('warn', 'لديك ' + od + ' مهمة متأخرة. اجلس عشر دقائق وصفّها: أنجز أو أجّل بتاريخ جديد أو احذف.');
    var as = areaScores(K0().win).filter(function (a) { return a.score != null; }).sort(function (a, b) { return a.score - b.score; })[0];
    if (as && as.score <= 4) add('tip', 'مجال «' + as.area.name + '» حصل على ' + as.score.toFixed(1) + '/10 تلقائياً (' + as.why + '). ضع له مهمة صغيرة واحدة هذا الأسبوع.');
    /* mood vs study */
    var hi = [], lo = [];
    for (var i = 0; i < ev.days; i++) { var d = U.addDays(ev.from, i), m = st.mood[d]; if (m && m.mood) (m.mood >= 4 ? hi : lo).push(ev.sessions.filter(function (x) { return x.date === d; }).reduce(function (n, x) { return n + x.minutes; }, 0)); }
    if (hi.length >= 2 && lo.length >= 2 && Math.abs(avg(hi) - avg(lo)) >= 30) add('tip', avg(hi) > avg(lo) ? 'تتعلّم في الأيام الجيدة المزاج أكثر بنحو ' + U.fmtMin(avg(hi) - avg(lo)) + ' (ارتباط لا يثبت سبباً). اعتنِ بنومك وراحتك.' : 'اللافت أنك تتعلّم أكثر في الأيام الأقل مزاجاً (بنحو ' + U.fmtMin(avg(lo) - avg(hi)) + '). انتبه ألا تعوّض المزاج بالإرهاق.');
    /* what you wrote */
    var tx = ev.tx;
    if (tx.hits >= 3) {
      if (tx.sentiment <= -0.2) add('warn', 'نبرة ما كتبتَه تميل للسلبية (' + tx.neg + ' عبارة سلبية مقابل ' + tx.pos + ' إيجابية). راجع ما يستنزفك، وفكّر فيما يمكن حذفه من جدولك.');
      else if (tx.sentiment >= 0.3) add('good', 'نبرة كتابتك إيجابية (' + tx.pos + ' عبارة إيجابية مقابل ' + tx.neg + ' سلبية).');
    }
    if (tx.over >= 2) add(c.study >= 100 ? 'warn' : 'tip', 'ذكرتَ الإرهاق أو الضغط ' + tx.over + ' مرات' + (c.study >= 100 ? ' وأنت تتجاوز هدفك. أضف يوم راحة حقيقياً.' : '. خفّف الحمل أو اقسم المهام الكبيرة.'));
    if (tx.proc >= 2) add('tip', 'ظهرت كلمات التأجيل والتسويف ' + tx.proc + ' مرات. ابدأ بأصغر خطوة لمدة دقيقتين، فالبداية هي الصعوبة غالباً.');
    if (tx.prog >= 3) add('good', 'كتبتَ عن تقدّمك وإنجازك ' + tx.prog + ' مرات. أنت تلاحظ ما تحققه.');
    if (self && self.rating && ev.score != null && ev.confidence >= 50) {
      var gap = self.rating * 10 - ev.score;
      if (gap >= 15) add('tip', 'تقييمك لنفسك (' + self.rating + '/10) أعلى من أرقامك بنحو ' + Math.round(gap) + ' نقطة. الأرقام لا ترى جودة عملك، لكن فكّر: هل ما تشعر به يطابق ما تسجّله؟');
      else if (gap <= -15) add('tip', 'أنت أقسى على نفسك من أرقامك (تقييمك ' + self.rating + '/10). أرقامك أفضل مما تظن.');
    }
    if (ev.confidence < 60) {
      var miss = []; if (c.tasks == null) miss.push('جدولة مهام'); if (c.habits == null) miss.push('عادات'); if (c.well == null) miss.push('تسجيل مزاجك وكتابة ملاحظات'); if (c.study == null) miss.push('ضبط هدف تعلّم أسبوعي');
      add('tip', 'التقييم أولي (الثقة ' + ev.confidence + '%).' + (miss.length ? ' سجّل: ' + miss.join('، ') + ' ليصير أدق.' : ' سجّل نشاطك أياماً أكثر.'));
    }
    var order = { warn: 0, tip: 1, good: 2 };
    return out.sort(function (a, b) { return order[a.type] - order[b.type]; }).slice(0, 8);
  }

  /* ---------- one day, evaluated automatically ---------- */
  function firstDate() {
    var st = S(), m = U.today();
    st.sessions.forEach(function (x) { if (x.date < m) m = x.date; });
    st.tasks.forEach(function (t) { if (t.created) { var d = U.ymd(new Date(t.created)); if (d < m) m = d; } });
    st.habits.forEach(function (h) { Object.keys(h.log || {}).forEach(function (d) { if (d < m) m = d; }); });
    Object.keys(st.mood).forEach(function (d) { if (d < m) m = d; });
    return m;
  }
  var DAYCOMP = ['tasks', 'study', 'habits', 'focus', 'well'];
  function dayEval(d) {
    var st = S(), K = cfg(), W = K.weights, td = U.today();
    if (d > td) return null;
    var c = {}, why = {}, i;
    var ts = U.tasksOn(d), due = ts.length, done = ts.filter(function (t) { return U.isDone(t, d); }).length;
    if (due) { c.tasks = done / due * 100; why.tasks = 'أنجزت ' + done + ' من ' + due + ' مهام'; }
    var sess = st.sessions.filter(function (x) { return x.date === d; }), mins = sess.reduce(function (n, x) { return n + x.minutes; }, 0);
    var rest = K.restDays.indexOf(U.parse(d).getDay()) >= 0;
    if (rest) { if (mins) { c.study = 100; why.study = 'يوم راحة وقد تعلّمت ' + U.fmtMin(mins); } }
    else { c.study = Math.min(100, mins / K.dailyGoal * 100); why.study = mins ? 'تعلّمت ' + U.fmtMin(mins) + ' من هدف ' + U.fmtMin(K.dailyGoal) : 'لم تسجّل أي تعلّم (الهدف ' + U.fmtMin(K.dailyGoal) + ')'; }
    var need = st.habits.reduce(function (n, h) { return n + (h.target || 7) / 7; }, 0), logged = st.habits.filter(function (h) { return h.log && h.log[d]; }).length;
    if (need >= 0.5) { c.habits = Math.min(100, logged / Math.max(1, Math.round(need)) * 100); why.habits = 'سجّلت ' + logged + ' من ' + st.habits.length + ' عادات'; }
    if (sess.length) {
      var avgLen = mins / sess.length, deep = sess.filter(function (x) { return x.minutes >= K.minSession; }).reduce(function (n, x) { return n + x.minutes; }, 0);
      c.focus = Math.min(100, avgLen / K.minSession * 100) * 0.5 + deep / mins * 50;
      why.focus = 'متوسط جلستك ' + Math.round(avgLen) + ' د (الحد ' + K.minSession + ' د)';
    }
    var m = st.mood[d], parts = [], tx = analyze(collectTexts(d, d));
    if (m && m.mood) parts.push((m.mood - 1) / 4 * 100);
    if (tx.hits >= 2) parts.push((tx.sentiment + 1) / 2 * 100);
    if (parts.length) { c.well = avg(parts); why.well = (m && m.mood ? 'مزاجك ' + m.mood + '/5' : '') + (tx.hits >= 2 ? (m && m.mood ? ' ونبرة كتابتك ' : 'نبرة كتابتك ') + (tx.sentiment < -0.15 ? 'سلبية' : tx.sentiment > 0.15 ? 'إيجابية' : 'محايدة') : ''); }
    var sw = 0, sc = 0, gaps = [], strong = [];
    DAYCOMP.forEach(function (k) { if (c[k] != null && W[k] > 0) { sw += W[k]; sc += W[k] * c[k]; gaps.push([k, W[k] * (100 - c[k]), c[k]]); } });
    var score = sw ? sc / sw : null;
    var act = !!(sess.length || done || logged || (m && (m.mood || m.note || m.intent)));
    var weak = [], good = [];
    gaps.sort(function (a, b) { return b[1] - a[1]; }).forEach(function (g) { if (g[2] < 60) weak.push(g[0]); else if (g[2] >= 85) good.push(g[0]); });
    var weakText = weak.map(function (k) { return why[k]; }), goodText = good.map(function (k) { return why[k]; });
    if (due >= 6 && c.tasks < 50) weakText.push('جدولت ' + due + ' مهام في يوم واحد، وهذا أكبر مما يتسع له وقتك');
    if (m && m.mood && m.mood <= 2 && c.study != null && c.study < 60) weakText.push('مزاجك المنخفض ربما أثّر على تعلّمك');
    if (!act) { weakText.unshift('لم تسجّل أي نشاط، فلا يمكن للنظام أن يقيس ما حدث'); }
    var verdict = score == null ? 'لا بيانات' : score >= 75 ? 'يوم قوي' : score >= 55 ? 'يوم جيد' : score >= 35 ? 'يوم ضعيف' : 'يوم متعثر';
    return { d: d, score: score, comp: c, why: why, weakKeys: weak, goodKeys: good, weak: weakText, good: goodText, cause: weak[0] || null, verdict: verdict, active: act, mins: mins, rest: rest };
  }

  /* ---------- a window of days: strong/weak days, weekday and hour patterns ---------- */
  function profile(n) {
    var td = U.today(), fd = firstDate(), from = U.addDays(td, -(n - 1)); if (from < fd) from = fd;
    var days = [], i, len = Math.round((U.parse(td) - U.parse(from)) / 864e5) + 1;
    for (i = 0; i < len; i++) { var e = dayEval(U.addDays(from, i)); if (e && e.score != null) days.push(e); }
    var byWd = U.weekOrder().map(function (dw) { return { dw: dw, n: 0, sum: 0, mins: 0, causes: {} }; });
    var causes = {}, hours = [], good = 0, weakN = 0, sum = 0, run = 0, best = 0;
    for (i = 0; i < 24; i++) hours.push(0);
    days.forEach(function (e) {
      var w = byWd[U.dayIdx(U.parse(e.d).getDay())]; w.n++; w.sum += e.score; w.mins += e.mins;
      sum += e.score; if (e.score >= 55) good++; if (e.score < 40) { weakN++; if (e.cause) { causes[e.cause] = (causes[e.cause] || 0) + 1; w.causes[e.cause] = (w.causes[e.cause] || 0) + 1; } }
    });
    for (i = days.length - 1; i >= 0 && days[i].score >= 55; i--) run++;
    var cur = 0; days.forEach(function (e) { cur = e.score >= 55 ? cur + 1 : 0; if (cur > best) best = cur; });
    S().sessions.forEach(function (x) { if (x.at && x.date >= from) hours[new Date(x.at).getHours()] += x.minutes; });
    var sorted = days.slice().sort(function (a, b) { return b.score - a.score; });
    byWd.forEach(function (w) { w.avg = w.n ? w.sum / w.n : null; w.cause = Object.keys(w.causes).sort(function (a, b) { return w.causes[b] - w.causes[a]; })[0] || null; });
    var withData = byWd.filter(function (w) { return w.n >= 2; });
    return { from: from, days: days, avg: days.length ? sum / days.length : null, good: good, weakN: weakN, causes: causes, hours: hours, byWd: byWd,
      bestWd: withData.slice().sort(function (a, b) { return b.avg - a.avg; })[0] || null, worstWd: withData.slice().sort(function (a, b) { return a.avg - b.avg; })[0] || null,
      best: sorted.slice(0, 5), worst: sorted.slice(-5).reverse(), streak: run, bestStreak: best };
  }

  /* ---------- life wheel: every area scored from real data against targets you set ---------- */
  function areaScores(win) {
    var st = S(), td = U.today(), from = U.addDays(td, -(win - 1)), out = [];
    st.areas.forEach(function (a) {
      var parts = [], why = [], mins = 0, due = 0, done = 0, hits = 0, need = 0, hn = 0;
      st.sessions.forEach(function (x) { if (x.date >= from && x.date <= td) { var sk = U.byId(st.skills, x.skillId); if (sk && sk.areaId === a.id) mins += x.minutes; } });
      for (var i = 0; i < win; i++) { var d = U.addDays(from, i); U.tasksOn(d).forEach(function (t) { if (t.areaId === a.id) { due++; if (U.isDone(t, d)) done++; } }); }
      st.habits.forEach(function (h) { if (h.areaId === a.id) { hn++; need += Math.max(1, (h.target || 7) / 7 * win); for (var k = 0; k < win; k++) if (h.log && h.log[U.addDays(from, k)]) hits++; } });
      if (a.goalH > 0) { var tg = a.goalH * 60 * win / 7; parts.push(Math.min(1, mins / tg)); why.push('تعلّم ' + U.fmtMin(mins) + ' من ' + U.fmtMin(Math.round(tg))); }
      if (a.goalT > 0) { var tt = a.goalT * win / 7; parts.push(Math.min(1, done / tt)); why.push(done + ' مهام من ' + Math.round(tt * 10) / 10); }
      else if (due >= 1) { parts.push(done / due); why.push(done + ' من ' + due + ' مهام مجدولة'); }
      if (hn) { parts.push(Math.min(1, hits / need)); why.push('عادات ' + hits + '/' + Math.round(need)); }
      out.push({ area: a, score: parts.length ? Math.round(avg(parts) * 100) / 10 : null, mins: mins, done: done, due: due, why: why.join(' · ') || 'لا بيانات: حدّد هدفاً أو اربط مهاماً بهذا المجال' });
    });
    return out;
  }

  /* ---------- a skill: progress, level and pace computed from logged hours ---------- */
  var LEVELS = [[0, 'لم يبدأ'], [1, 'مبتدئ'], [15, 'ناشئ'], [40, 'متوسط'], [70, 'متقدم'], [100, 'متمكّن']];
  function skillInfo(s) {
    var st = S(), td = U.today(), m = U.skillMinutes(s.id), tg = (s.target || 0) * 60, pct = tg ? m / tg * 100 : null;
    var lvl = LEVELS[0][1]; if (m > 0) LEVELS.forEach(function (l) { if ((pct == null ? 0 : pct) >= l[0] && l[0] > 0) lvl = l[1]; }); if (m > 0 && lvl === 'لم يبدأ') lvl = 'مبتدئ';
    var last = ''; st.sessions.forEach(function (x) { if (x.skillId === s.id && x.date > last) last = x.date; });
    var m28 = U.skillMinutes(s.id, U.addDays(td, -27), td), perWeek = m28 / 4, eta = null;
    if (tg && m < tg && perWeek > 0) eta = Math.ceil((tg - m) / perWeek);
    return { min: m, pct: pct, level: lvl, last: last, since: last ? Math.round((U.parse(td) - U.parse(last)) / 864e5) : null, perWeek: perWeek, etaWeeks: eta };
  }

  OS.ins = { evaluate: evaluate, insights: insights, analyze: analyze, collectTexts: collectTexts, grade: grade, NAMES: NAMES, W: W0, cfg: cfg, norm: norm,
    dayEval: dayEval, profile: profile, areaScores: areaScores, skillInfo: skillInfo, DAYCOMP: DAYCOMP };
})();
