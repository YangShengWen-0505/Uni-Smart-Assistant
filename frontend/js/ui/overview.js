/*
 * 總覽（v1.8）：學分概況、畢業學分進度、每學期狀態、通識領域與提醒。
 * 計算來自 core/analysis.js，這裡只負責顯示。
 */
(function (App) {
  'use strict';

  var el = App.dom.el;
  var iconEl = App.dom.iconEl;
  var S = App.state;
  var AC = window.AnalysisCore;
  var CC = window.CreditCore;
  var CG = window.CourseGradeCore;
  var GPA = window.GpaCore;
  var HC = window.HealthCore;

  var GE = window.GeneralEdCore;
  var PL = window.PlanningCore;

  /** v1.29：下學期規劃建議選的學期（null 代表預設：第一個尚未規劃的學期） */
  var adviceKey = null;

  /** 通識摘要（與通識領域卡片、畢業檢查、規劃建議共用） */
  function generalSummary() {
    var list = S.courses.map(function (c) {
      var v = S.courseView(c);
      return { name: c.name, credits: v.credits, domainCodes: c.domainCodes || [] };
    });
    return GE.summarize(list);
  }

  /**
   * v1.27：通識架構（大類 → 領域 → 學門），依淡江大學 114 學年度入學新生（日間學制）的規定。
   * 只統計帶有領域代碼的課（從開課查詢加入，或手動新增時選了領域的課）。
   */
  function renderGeneralEd() {
    var box = document.getElementById('an-general');
    if (!box || !GE) return;
    box.textContent = '';
    var g = generalSummary();
    box.appendChild(el('p', { className: 'hint', text: '依淡江大學 114 學年度入學新生（日間學制）的通識架構。只統計帶有領域代碼的課：從開課查詢加入，或手動新增時選了通識領域。' }));

    g.groups.forEach(function (grp) {
      box.appendChild(el('div', { className: 'total', style: 'margin-top:10px', text: grp.name + '：已修 ' + grp.credits + ' / ' + grp.required + ' 學分' }));
      grp.subgroups.forEach(function (s) {
        var status;
        if (s.min != null) status = s.met ? '已達至少 ' + s.min + ' 學分' : '還差 ' + (s.min - s.credits) + ' 學分（至少 ' + s.min + '）';
        else status = s.met ? '已修' : '尚未修';
        var head = el('div', { style: 'margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [
          el('span', { style: 'font-weight:700', text: s.name }),
          el('span', { className: 'tag ' + (s.met ? 'ok' : 'attn'), text: status })
        ]);
        box.appendChild(head);
        if (s.note) box.appendChild(el('div', { className: 'hint', style: 'margin:2px 0 0', text: s.note }));
        var tags = el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin-top:4px' });
        s.items.forEach(function (it) {
          var text = it.covered ? it.label + '（' + it.count + ' 科 ' + it.credits + ' 學分）' : it.label;
          tags.appendChild(el('span', { className: 'tag ' + (it.covered ? 'ok' : 'muted'), text: text }));
        });
        box.appendChild(tags);
      });
    });

    if (g.warnings.length) {
      g.warnings.forEach(function (m) {
        box.appendChild(el('div', { className: 'result danger', role: 'status', style: 'margin-top:10px' }, [iconEl('alert'), el('span', { text: m })]));
      });
    }
  }

  /** 評語語氣對應到結果樣式 */
  var TONE_CLASS = { ok: 'safe', attn: 'watch', danger: 'failed' };

  /** 等第對照表（使用者設定過就用設定值，否則用示範值） */
  function scaleOf() { return S.settings.gpaScale || GPA.DEFAULT_SCALE; }

  /** 一列進度：標籤、文字長條圖（■□）與百分比＋說明；長條圖的文字對螢幕閱讀器隱藏，百分比與說明仍可讀 */
  function tbarRow(label, percent, detail) {
    return el('div', { className: 'tbar' }, [
      el('span', { className: 'tbar-label', text: label }),
      el('span', { className: 'tbar-bar', 'aria-hidden': 'true', text: HC.barText(percent) }),
      el('span', { className: 'tbar-text', text: percent + '%　' + detail })
    ]);
  }

  /** v1.24：學期健康度（文字長條圖、平均分數評語、累計 GPA） */
  function renderHealth(r) {
    var box = document.getElementById('an-health');
    if (!box || !HC || !CG) return;
    var sc = scaleOf();
    var sums = S.courses.map(function (c) {
      var v = S.courseView(c);
      return CG.summarize({ name: c.name, credits: v.credits, grades: c.grades }, sc);
    });
    var avg = HC.weightedAverage(sums.map(function (s) { return { credits: s.credits, currentAvg: s.currentAvg }; }));
    box.textContent = '';

    var cm = HC.commentFor(avg);
    if (!cm) box.appendChild(el('div', { className: 'empty', text: '尚未輸入成績，無法給出評語。' }));
    else box.appendChild(el('div', { className: 'result ' + TONE_CLASS[cm.tone], role: 'status' }, [
      iconEl(cm.tone === 'ok' ? 'check' : 'alert'), el('span', { text: cm.text })
    ]));

    var bars = el('div', { className: 'tbars' });
    var grad = HC.graduationLine(r.total, S.settings.gradCredits || null);
    if (grad) bars.appendChild(tbarRow('畢業', grad.percent, grad.detail));
    HC.categoryLines(r.byCategory, S.settings.categoryTargets || {}).forEach(function (ln) {
      bars.appendChild(tbarRow(ln.category, ln.percent, ln.detail));
    });
    if (bars.childNodes.length) box.appendChild(bars);

    // 累計 GPA：只用已有最終成績（權重全部輸入）的課程
    var finals = sums.filter(function (s) { return s.final != null; })
      .map(function (s) { return { score: s.final, credits: s.credits }; });
    var g = GPA.gpaOf(finals, sc);
    var gpaText = g.gpa == null
      ? '累計 GPA：尚無已完成的最終成績。'
      : '累計 GPA（示範 4.3 制）：' + g.gpa + '（已計入 ' + g.count + ' 科）';
    box.appendChild(el('p', { className: 'msg', text: gpaText }));
  }

  /** v1.29：畢業條件檢查清單（達標 / 未達標 / 未設定） */
  function renderChecklist(r, general) {
    var box = document.getElementById('an-checklist');
    if (!box || !PL) return;
    box.textContent = '';
    var cl = PL.graduationChecklist({
      total: r.total,
      gradCredits: S.settings.gradCredits || null,
      byCategory: r.byCategory,
      categoryTargets: S.settings.categoryTargets || {},
      general: general
    });
    box.appendChild(el('p', { className: 'msg', text: '已達成 ' + cl.met + ' 項、未達成 ' + cl.unmet + ' 項、未設定 ' + cl.unset + ' 項（未設定的不判斷）。' }));
    var STATUS = {
      met: { cls: 'safe', icon: 'check', word: '達標' },
      unmet: { cls: 'watch', icon: 'alert', word: '未達標' },
      unset: { cls: 'no_data', icon: 'info', word: '未設定' }
    };
    cl.items.forEach(function (it) {
      var st = STATUS[it.status];
      box.appendChild(el('div', { className: 'result ' + st.cls, role: 'status' }, [
        iconEl(st.icon),
        el('span', {}, [
          el('strong', { text: st.word + '：' }), document.createTextNode(it.label + '　' + it.detail)
        ])
      ]));
    });
  }

  /**
   * v1.29：下學期規劃建議。學期預設為第一個尚未規劃的學期，可以改選；
   * 每學期建議上限優先用該學期的學分上限，沒有上限時由剩餘學分平均推算。
   */
  function renderAdvice(r, general) {
    var sel = document.getElementById('advice-term');
    var box = document.getElementById('an-advice');
    if (!sel || !box || !PL) return;
    var terms = r.terms || [];
    var defaultIdx = -1;
    terms.forEach(function (t, i) { if (defaultIdx === -1 && t.count === 0) defaultIdx = i; });
    if (defaultIdx === -1) defaultIdx = terms.length - 1;
    if (!adviceKey || !terms.some(function (t) { return t.key === adviceKey; })) {
      adviceKey = terms[defaultIdx] ? terms[defaultIdx].key : null;
    }
    sel.textContent = '';
    terms.forEach(function (t) {
      sel.appendChild(el('option', { value: t.key, text: t.label + (t.count === 0 ? '（尚未規劃）' : '') }));
    });
    sel.value = adviceKey || '';
    box.textContent = '';
    if (!adviceKey) return;

    var idx = terms.map(function (t) { return t.key; }).indexOf(adviceKey);
    var chosen = terms[idx];
    var limit = S.limitsMap()[adviceKey];
    var gradCredits = S.settings.gradCredits || null;
    var remainingTotal = gradCredits ? Math.max(0, gradCredits - r.total) : null;
    // 從選定的學期起，還有幾個尚未規劃的學期（用來平均分配剩餘學分）
    var termsLeft = terms.slice(idx).filter(function (t) { return t.count === 0; }).length;
    var capacity = limit ? Number(limit)
      : (remainingTotal !== null && termsLeft > 0 ? Math.ceil(remainingTotal / termsLeft) : null);

    var adv = PL.termAdvice({
      total: r.total,
      gradCredits: gradCredits,
      byCategory: r.byCategory,
      categoryTargets: S.settings.categoryTargets || {},
      general: general,
      capacity: capacity
    });

    var head = '規劃學期：' + chosen.label + '。';
    if (adv.capacity !== null) head += '建議這學期上限約 ' + adv.capacity + ' 學分' + (limit ? '（學期上限）' : '（剩餘學分平均）') + '。';
    if (adv.remainingTotal !== null) head += '總學分還差 ' + adv.remainingTotal + ' 學分。';
    box.appendChild(el('p', { className: 'msg', text: head }));

    if (adv.suggestions.length === 0) {
      box.appendChild(el('div', { className: 'empty', text: '目前沒有尚缺的通識或類別目標。若要看類別建議，請先在上方設定類別目標學分。' }));
    } else {
      adv.suggestions.forEach(function (s) {
        var txt = s.label + '：' + (adv.capacity !== null ? '建議這學期修 ' + s.suggested + ' 學分' : '還缺 ' + s.need + ' 學分');
        if (adv.capacity !== null) txt += '（尚缺 ' + s.need + ' 學分）';
        box.appendChild(el('div', { className: 'result ' + (s.suggested > 0 ? 'needed' : 'no_data'), role: 'status' }, [
          iconEl(s.suggested > 0 ? 'info' : 'check'), el('span', { text: txt })
        ]));
      });
      if (adv.deferred > 0) box.appendChild(el('p', { className: 'hint', text: '這學期分不完的 ' + adv.deferred + ' 學分，要延到之後的學期。' }));
    }
    adv.notes.forEach(function (n) { box.appendChild(el('p', { className: 'hint', text: n })); });
  }

  function render() {
    var r = AC.analyze(S.courses, {
      settings: S.settings,
      deptCode: S.profileDept(),
      grade: S.profileGrade(),
      limit: S.limitsMap(),
      gradCredits: S.settings.gradCredits || null,
      domains: S.LOCAL ? window.CatalogCore.domains(window.CATALOG) : []
    });

    // 學分概況
    var stats = document.getElementById('an-stats');
    stats.textContent = '';
    [
      { label: '總學分', value: r.total, note: r.unscheduledCredits ? '含未排入學期 ' + r.unscheduledCredits + ' 學分' : '全部已排入學期' },
      { label: '課程數', value: r.courseCount, note: r.unscheduledCount ? '未排入學期 ' + r.unscheduledCount + ' 門' : '全部已排入學期' },
      { label: '修課學期數', value: r.activeTermCount, note: '共 ' + r.termCount + ' 學期' },
      { label: '平均每學期', value: r.avgPerTerm, note: '只計有課的學期' }
    ].forEach(function (s) {
      stats.appendChild(el('div', { className: 'stat' }, [
        el('div', { className: 'stat-label', text: s.label }),
        el('div', { className: 'stat-value', text: String(s.value) }),
        el('div', { className: 'stat-note', text: s.note })
      ]));
    });

    // 畢業學分進度
    var gradBox = document.getElementById('an-grad-box');
    gradBox.textContent = '';
    if (r.gradCredits) {
      var pct = r.gradPercent;
      gradBox.appendChild(el('div', { className: 'total', text: '已修 ' + r.total + ' / ' + r.gradCredits + ' 學分（' + pct + '%）' }));
      gradBox.appendChild(el('div', { className: 'progress' }, [el('span', { style: 'width:' + pct + '%' })]));
      var left = r.gradCredits - r.total;
      gradBox.appendChild(el('p', { className: 'msg', text: left > 0 ? '尚差 ' + left + ' 學分。' : '已達畢業學分。' }));
    }

    // 每學期
    var termsBox = document.getElementById('an-terms');
    termsBox.textContent = '';
    // 對帳：每學期加總只含已排入學期的課，未排入學期的學分另外列出，兩者加總等於總學分
    var unplaced = r.total - r.scheduledCredits;
    termsBox.appendChild(el('p', { className: 'msg', text: '已排入學期 ' + r.scheduledCredits + ' 學分 ＋ 未排入學期 ' + unplaced + ' 學分 ＝ 總學分 ' + r.total + ' 學分' }));
    var maxCredits = Math.max(1, r.terms.reduce(function (m, t) { return Math.max(m, t.credits, t.limit || 0, t.minCredits || 0); }, 0));
    r.terms.forEach(function (t) {
      var tag;
      // 「尚未規劃」是中性狀態，不是「沒有課」的警告；只有已填入課程的學期才判斷上限與下限
      if (t.count === 0) tag = el('span', { className: 'tag muted', text: '尚未規劃' });
      else if (t.status === 'over') tag = el('span', { className: 'tag danger', text: '超過上限 ' + t.credits + '／' + t.limit });
      else if (t.belowMin) tag = el('span', { className: 'tag attn', text: '目前未達下限 ' + t.minCredits });
      else tag = el('span', { className: 'tag ok', text: '正常' });
      termsBox.appendChild(el('div', { className: 'cat-row' }, [
        el('div', { className: 'cat-name', text: t.label }),
        el('div', { className: 'bar' }, [el('span', { style: 'width:' + Math.round(t.credits / maxCredits * 100) + '%' })]),
        el('div', { className: 'cat-num' }, [document.createTextNode(t.credits + ' 學分 '), tag])
      ]));
    });

    renderGeneralEd();
    var general = generalSummary();
    renderChecklist(r, general);
    renderAdvice(r, general);

    // 提醒
    var warnBox = document.getElementById('an-warn');
    warnBox.textContent = '';
    if (r.warnings.length === 0) {
      warnBox.appendChild(el('div', { className: 'empty', text: '目前沒有提醒。' }));
    } else {
      r.warnings.forEach(function (m) {
        warnBox.appendChild(el('div', { className: 'result watch', role: 'status' }, [iconEl('alert'), el('span', { text: m })]));
      });
    }

    renderHealth(r);
  }

  function init() {
    document.getElementById('grad-form').addEventListener('submit', function (e) { e.preventDefault(); });
    document.getElementById('advice-form').addEventListener('submit', function (e) { e.preventDefault(); });
    document.getElementById('advice-term').addEventListener('change', function (e) {
      adviceKey = e.target.value || null;
      render();
    });

    // v1.24：各類別目標學分（選填），用於學期健康度的「還差幾學分」
    var tf = document.getElementById('an-target-form');
    if (tf && CC) CC.DEFAULT_CATEGORIES.forEach(function (cat) {
      var inp = el('input', { className: 'num', type: 'number', min: '1', max: '300', step: '1', 'aria-label': cat + ' 目標學分', placeholder: '未設定' });
      var cur = (S.settings.categoryTargets || {})[cat];
      if (cur) inp.value = String(cur);
      inp.addEventListener('input', function () {
        var t = S.settings.categoryTargets || {};
        var v = Number(inp.value);
        if (inp.value === '' || !isFinite(v) || v < 1) delete t[cat];
        else t[cat] = v;
        S.settings.categoryTargets = t;
        S.saveSettings();
        render();
      });
      tf.appendChild(el('label', {}, [el('span', { text: cat + '目標學分' }), inp]));
    });
    var gradInput = document.getElementById('an-grad');
    gradInput.addEventListener('input', function (e) {
      var v = Number(e.target.value);
      S.settings.gradCredits = e.target.value === '' || !isFinite(v) || v < 1 ? null : v;
      S.saveSettings();
      render();
    });
    gradInput.value = S.settings.gradCredits || '';
  }

  App.ui.overview = { init: init, render: render };
})(window.App);
