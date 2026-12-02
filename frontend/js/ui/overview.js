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
  }

  function init() {
    document.getElementById('grad-form').addEventListener('submit', function (e) { e.preventDefault(); });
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
