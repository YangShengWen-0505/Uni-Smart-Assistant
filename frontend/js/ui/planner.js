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
   * 設定頁：每學期一個輸入框，寫入 S.settings[storeKey][學期 key]（US-005，v1.20 起逐學期設定）
   * @param {string} gridId 容器 id
   * @param {string} storeKey 設定欄位名稱
   * @param {function} parse 解析輸入值（PC.parseLimit 或 PC.parseMin）
   * @param {string} suffix aria-label 後綴
   * @param {function} placeholderFor 學期 key → 空白時顯示的文字
   */
  function renderTermGrid(gridId, storeKey, parse, suffix, placeholderFor) {
    var grid = document.getElementById(gridId);
    grid.textContent = '';
    PC.termsFor(S.courses, { grade: S.profileGrade() }).forEach(function (term) {
      var cur = (S.settings[storeKey] || {})[term.key];
      var inp = el('input', { className: 'num', type: 'number', min: '1', max: '40', step: '1', placeholder: placeholderFor(term.key), 'aria-label': term.label + suffix });
      if (cur !== null && cur !== undefined) inp.value = cur;
      inp.addEventListener('input', function () {
        var parsed = parse(inp.value);
        if (parsed.error) { setMsg(document.getElementById('p-msg'), term.label + '：' + parsed.error, true); return; }
        S.settings[storeKey] = S.settings[storeKey] || {};
        S.settings[storeKey][term.key] = parsed.value;
        S.saveSettings();
        setMsg(document.getElementById('p-msg'), '');
        render();
        App.ui.overview.render();
      });
      grid.appendChild(el('label', { className: 'limit-cell' }, [el('span', { text: term.label }), inp]));
    });
  }

  function renderLimits() {
    renderTermGrid('limit-grid', 'semesterLimits', PC.parseLimit, ' 學分上限', function () { return '未設定'; });
  }

  function renderMins() {
    renderTermGrid('min-grid', 'semesterMins', PC.parseMin, ' 學分下限', function (key) {
      var g = PC.minCreditsForGrade(key.split('-')[0]);
      return g === null ? '未設定' : '預設 ' + g;
    });
  }

  App.ui.planner = { render: render, renderLimits: renderLimits, renderMins: renderMins };
})(window.App);
