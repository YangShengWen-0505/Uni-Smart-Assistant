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

  /**
   * 設定頁：依年級列出各學期的學分下限與上限（寫入 S.settings.semesterMins / semesterLimits，key 為「年-學期」）。
   * 空白表示未設定（下限沿用年級預設，上限不限制）。
   */
  function renderTermTable() {
    var box = document.getElementById('term-table');
    box.textContent = '';
    var years = {};
    PC.termsFor(S.courses, { grade: S.profileGrade() }).forEach(function (t) {
      years[t.key.split('-')[0]] = true;
    });

    ['年級', '上學期下限', '上學期上限', '下學期下限', '下學期上限'].forEach(function (h) {
      box.appendChild(el('div', { className: 'term-th', text: h }));
    });

    Object.keys(years).sort().forEach(function (year) {
      var yearName = window.StudentCore.gradeLabel(year);
      box.appendChild(el('div', { className: 'term-year', text: yearName }));
      ['1', '2'].forEach(function (sem) {
        var key = year + '-' + sem;
        var semName = sem === '1' ? '上學期' : '下學期';
        box.appendChild(termInput(key, 'semesterMins', PC.parseMin, yearName + semName + '學分下限'));
        box.appendChild(termInput(key, 'semesterLimits', PC.parseLimit, yearName + semName + '學分上限'));
      });
    });
  }

  /** 一個學期的輸入框（空白為未設定） */
  function termInput(key, storeKey, parse, ariaLabel) {
    var cur = (S.settings[storeKey] || {})[key];
    var inp = el('input', { className: 'num', type: 'number', min: '1', max: '40', step: '1', placeholder: '未設定', 'aria-label': ariaLabel });
    if (cur !== null && cur !== undefined) inp.value = cur;
    inp.addEventListener('input', function () {
      var parsed = parse(inp.value);
      if (parsed.error) { setMsg(document.getElementById('p-msg'), ariaLabel + '：' + parsed.error, true); return; }
      S.settings[storeKey] = S.settings[storeKey] || {};
      S.settings[storeKey][key] = parsed.value;
      S.saveSettings();
      setMsg(document.getElementById('p-msg'), '');
      render();
      App.ui.overview.render();
    });
    return inp;
  }

  App.ui.planner = { render: render, renderTermTable: renderTermTable };
})(window.App);
