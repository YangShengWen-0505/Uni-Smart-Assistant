/*
 * 週課表（v1.8）：資料來自 core/timetable.js，這裡只負責顯示與年級、學期選單。
 */
(function (App) {
  'use strict';

  var el = App.dom.el;
  var iconEl = App.dom.iconEl;
  var S = App.state;
  var TT = window.TimetableCore;

  var PERIOD_LABEL = {
    1: '第 1 節', 2: '第 2 節', 3: '第 3 節', 4: '第 4 節', 5: '第 5 節', 6: '第 6 節', 7: '第 7 節',
    8: '第 8 節', 9: '第 9 節', 10: '第 10 節', 11: '第 11 節', 12: '第 12 節', 13: '第 13 節', 14: '第 14 節'
  };

  /** 依選定的年級與學期排入週課表，衝堂的格子標示，沒有時段的課列在下方 */
  function render() {
    var termKey = document.getElementById('tt-grade').value + '-' + document.getElementById('tt-sem').value;
    var t = TT.buildTimetable(S.courses.filter(function (c) { return c.term === termKey; }));
    var grid = document.getElementById('tt-grid');
    grid.textContent = '';

    // 只顯示有課的節次（至少到第 9 節，方便對照）
    var maxPeriod = 9;
    Object.keys(t.cells).forEach(function (k) { maxPeriod = Math.max(maxPeriod, Number(k.split('-')[1])); });
    var headRow = [el('th', { text: '節次' })].concat(t.days.map(function (d) { return el('th', { text: '週' + d }); }));
    var tbody = el('tbody');
    for (var p = 1; p <= maxPeriod; p++) {
      var row = [el('td', { className: 'tt-period', text: PERIOD_LABEL[p] })];
      t.days.forEach(function (d) {
        var key = d + '-' + p;
        var items = t.cells[key] || [];
        var conflict = items.length > 1;
        var cell = el('td', { className: 'tt-cell' + (conflict ? ' conflict' : '') + (items.length ? ' filled' : '') });
        items.forEach(function (it) {
          cell.appendChild(el('div', { className: 'tt-name', text: it.name }));
          if (it.room) cell.appendChild(el('div', { className: 'tt-room', text: it.room }));
        });
        row.push(cell);
      });
      tbody.appendChild(el('tr', {}, row));
    }
    grid.appendChild(el('table', { className: 'tt' }, [el('thead', {}, [el('tr', {}, headRow)]), tbody]));

    var conflictBox = document.getElementById('tt-conflicts');
    conflictBox.textContent = '';
    t.conflicts.forEach(function (c) {
      conflictBox.appendChild(el('div', { className: 'result danger', role: 'status' }, [
        iconEl('alert'),
        el('span', { text: '週' + c.day + ' ' + PERIOD_LABEL[c.period] + ' 衝堂：' + c.names.join('、') })
      ]));
    });

    var rest = document.getElementById('tt-unscheduled');
    rest.textContent = '';
    if (t.unscheduled.length) {
      rest.appendChild(el('div', { className: 'hint', text: '沒有時段的課程（' + t.unscheduled.length + ' 門）：請到「已選課程」的「時段」欄填入，例如 五 / 8,9 / T 404' }));
      var tags = el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' });
      t.unscheduled.forEach(function (n) { tags.appendChild(el('span', { className: 'tag muted', text: n })); });
      rest.appendChild(tags);
    }
  }

  function init() {
    var sel = document.getElementById('tt-grade');
    for (var g = 1; g <= 6; g++) sel.appendChild(el('option', { value: String(g), text: g + ' 年級' }));
    sel.value = S.profileGrade() || '1';
    sel.addEventListener('change', function () { render(); });
    document.getElementById('tt-sem').addEventListener('change', function () { render(); });
  }

  App.ui.timetable = { init: init, render: render };
})(window.App);
