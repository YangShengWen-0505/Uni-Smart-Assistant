/*
 * 學分總覽（v1.8）：學分概況、畢業學分進度、每學期狀態、通識領域與提醒。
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

  /** 評語語氣對應到結果樣式 */
  var TONE_CLASS = { ok: 'safe', attn: 'watch', danger: 'failed' };

  /** 等第對照表（使用者設定過就用設定值，否則用示範值） */
  function scaleOf() { return S.settings.gpaScale || GPA.DEFAULT_SCALE; }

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

    var grad = HC.graduationLine(r.total, S.settings.gradCredits || null);
    if (grad) box.appendChild(el('div', { style: 'font-family:monospace;white-space:pre-wrap;margin-top:8px', text: '畢業進度 ' + grad.text }));
    HC.categoryLines(r.byCategory, S.settings.categoryTargets || {}).forEach(function (ln) {
      box.appendChild(el('div', { style: 'font-family:monospace;white-space:pre-wrap;margin-top:6px', text: ln.text }));
    });

    // 累計 GPA：只用已有最終成績（權重全部輸入）的課程
    var finals = sums.filter(function (s) { return s.final != null; })
      .map(function (s) { return { score: s.final, credits: s.credits }; });
    var g = GPA.gpaOf(finals, sc);
    var gpaText = g.gpa == null
      ? '累計 GPA：尚無已完成的最終成績。'
      : '累計 GPA（示範 4.3 制）：' + g.gpa + '（已計入 ' + g.count + ' 科）';
    box.appendChild(el('p', { className: 'msg', text: gpaText }));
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

    // 通識領域
    var geBox = document.getElementById('an-general');
    geBox.textContent = '';
    if (r.generalEd.total === 0) {
      geBox.appendChild(el('div', { className: 'empty', text: '快照中沒有通識領域資料。' }));
    } else {
      geBox.appendChild(el('div', { className: 'total', text: '已涵蓋 ' + r.generalEd.covered.length + ' / ' + r.generalEd.total + ' 個領域' }));
      var geTags = el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' });
      r.generalEd.covered.forEach(function (l) { geTags.appendChild(el('span', { className: 'tag ok', text: l })); });
      r.generalEd.missing.forEach(function (l) { geTags.appendChild(el('span', { className: 'tag muted', text: l })); });
      geBox.appendChild(geTags);
    }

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
