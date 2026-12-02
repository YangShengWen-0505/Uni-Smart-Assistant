/*
 * 學期規劃（US-005）：每學期學分、上限狀態與提醒；設定頁的每學期上限輸入也在這裡渲染。
 * 計算來自 core/planner.js，這裡只負責顯示。
 */
(function (App) {
  'use strict';

  var el = App.dom.el;
  var setMsg = App.dom.setMsg;
  var S = App.state;
  var PC = window.PlannerCore;

  /** 學期卡片與提醒（規劃頁） */
  function render() {
    var courses = S.courses;
    var limit = S.limitsMap();
    var ctx = S.plannerCtx();

    var grid = document.getElementById('p-grid');
    grid.textContent = '';
    PC.termSummary(courses, limit, ctx).forEach(function (t) {
      var sub = t.limit === null ? '' : ' ／ 上限 ' + t.limit;
      var minTxt = t.courses.length && t.minCredits !== null ? ' ／ 下限 ' + t.minCredits : '';
      var box = el('div', { className: 'term-box' + (t.status === 'over' ? ' over' : '') }, [
        el('div', { className: 'term-title', text: t.label }),
        el('div', { className: 'term-sub', text: t.credits + ' 學分' + sub + minTxt + (t.status === 'over' ? '（超過）' : '') })
      ]);
      if (t.courses.length === 0) box.appendChild(el('div', { className: 'term-sub', text: '尚未排課' }));
      t.courses.forEach(function (c) {
        box.appendChild(el('div', { className: 'term-course', text: '・' + c.name + '（' + S.courseView(c).credits + '）' }));
      });
      grid.appendChild(box);
    });

    var warn = PC.warnings(courses, limit, ctx);
    var wbox = document.getElementById('p-warnings');
    wbox.textContent = '';
    if (warn.length === 0) {
      wbox.appendChild(el('div', { className: 'result safe', text: '目前沒有需要注意的事項。' }));
    } else {
      warn.forEach(function (m) { wbox.appendChild(el('div', { className: 'result watch', text: m })); });
    }
  }

  /** 設定頁：列出目前可用的學期，每學期一個上限輸入框（US-005，v1.20 起逐學期設定） */
  function renderLimits() {
    var grid = document.getElementById('limit-grid');
    grid.textContent = '';
    PC.termsFor(S.courses, { grade: S.profileGrade() }).forEach(function (term) {
      var cur = (S.settings.semesterLimits || {})[term.key];
      var inp = el('input', { className: 'num', type: 'number', min: '1', max: '40', step: '1', placeholder: '未設定', 'aria-label': term.label + ' 學分上限' });
      if (cur !== null && cur !== undefined) inp.value = cur;
      inp.addEventListener('input', function () {
        var parsed = PC.parseLimit(inp.value);
        if (parsed.error) { setMsg(document.getElementById('p-msg'), term.label + '：' + parsed.error, true); return; }
        S.settings.semesterLimits = S.settings.semesterLimits || {};
        S.settings.semesterLimits[term.key] = parsed.value;
        S.saveSettings();
        setMsg(document.getElementById('p-msg'), '');
        render();
        App.ui.overview.render();
      });
      grid.appendChild(el('label', { className: 'limit-cell' }, [el('span', { text: term.label }), inp]));
    });
  }

  App.ui.planner = { render: render, renderLimits: renderLimits };
})(window.App);
