/*
 * 修課：已選課程清單、新增課程表單、各類別學分占比（US-001、US-002）。
 * 學期與年級的選單也在這裡（每門課可指定學期）。
 */
(function (App) {
  'use strict';

  var el = App.dom.el;
  var setMsg = App.dom.setMsg;
  var S = App.state;
  var CC = window.CreditCore;
  var PC = window.PlannerCore;
  var GE = window.GeneralEdCore;

  /** 通識領域代碼（A01…A18）→ 學門名稱；找不到時回傳代碼本身 */
  function domainLabel(code) {
    return GE ? GE.labelOf(code) : code;
  }

  /** 已選課程清單（表格）；每門課可指定學期，刪除會立即重畫 */
  function render() {
    var list = document.getElementById('course-list');
    var courses = S.courses;
    list.textContent = '';
    if (courses.length === 0) {
      list.appendChild(el('div', { className: 'empty', text: '尚未新增課程。' }));
      return;
    }
    var tbody = el('tbody');
    courses.forEach(function (c, i) {
      var delBtn = el('button', { className: 'btn danger small', type: 'button', text: '刪除' });
      delBtn.addEventListener('click', function () {
        // 刪除無法復原，先確認（v1.28）
        if (!confirm('確定要刪除「' + c.name + '」嗎？刪除後無法復原。')) return;
        S.courses.splice(i, 1);
        S.saveCourses();
        S.refreshCredits();
      });
      // US-005：每門課可以指定學期（未排、一上…四下）；五、六年級的學期只在需要時才列出（v1.9）
      var termSel = el('select', { 'aria-label': '學期' });
      termSel.appendChild(el('option', { value: '', text: '未排' }));
      PC.termsFor(courses, { grade: S.profileGrade() }).forEach(function (t) {
        termSel.appendChild(el('option', { value: t.key, text: t.label }));
      });
      termSel.value = c.term || '';
      termSel.addEventListener('change', function () {
        c.term = termSel.value;
        S.saveCourses();
        // 學期改變會影響學分總覽與成績頁，因此整體重畫
        S.refreshCredits();
      });
      var view = S.courseView(c);
      // v1.29：手動新增的通識課可選領域；有領域代碼的課（開課查詢加入）也會顯示領域
      var domainText = (c.domainCodes && c.domainCodes.length) ? '（' + domainLabel(c.domainCodes[0]) + '）' : '';
      tbody.appendChild(el('tr', {}, [
        el('td', { text: c.name }),
        el('td', { text: view.category + domainText }),
        el('td', { className: 'num', text: String(view.credits) }),
        el('td', {}, [termSel]),
        el('td', {}, [delBtn])
      ]));
    });
    list.appendChild(el('table', {}, [
      el('thead', {}, [el('tr', {}, [
        el('th', { text: '課程' }), el('th', { text: '類別' }),
        el('th', { className: 'num', text: '學分' }), el('th', { text: '學期' }), el('th', { text: '' })
      ])]),
      tbody
    ]));
  }

  /** 各類別學分占比（學分占比依「外語計入通識」設定歸類，Q-08） */
  function renderBars() {
    var s = CC.summarizeCredits(S.courses.map(function (c) {
      var v = S.courseView(c);
      return { name: c.name, credits: v.credits, category: v.category };
    }));
    document.getElementById('total-line').textContent = '總計 ' + s.total + ' 學分';
    var box = document.getElementById('category-bars');
    box.textContent = '';
    s.byCategory.forEach(function (row) {
      box.appendChild(el('div', { className: 'cat-row' }, [
        el('div', { className: 'cat-name', text: row.category }),
        el('div', { className: 'bar', role: 'img', 'aria-label': row.category + ' ' + row.percent + '%' }, [
          el('span', { style: 'width:' + row.percent + '%' })
        ]),
        el('div', { className: 'cat-num', text: row.credits + ' 學分 · ' + row.percent + '%' })
      ]));
    });
  }

  function init() {
    // 類別選單
    var catSelect = document.getElementById('c-cat');
    CC.DEFAULT_CATEGORIES.forEach(function (c) {
      catSelect.appendChild(el('option', { value: c, text: c }));
    });

    // v1.29：通識領域選單（A01…A18，與開課查詢的領域代碼相同）
    var domainSelect = document.getElementById('c-domain');
    domainSelect.appendChild(el('option', { value: '', text: '不指定' }));
    if (GE) Object.keys(GE.LABELS).sort().forEach(function (code) {
      domainSelect.appendChild(el('option', { value: code, text: code + ' ' + GE.LABELS[code] }));
    });

    // 新增課程
    document.getElementById('course-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = document.getElementById('c-msg');
      var course = {
        name: document.getElementById('c-name').value.trim(),
        category: catSelect.value,
        credits: document.getElementById('c-credits').value
      };
      var err = CC.validateCourse(course);
      if (err) { setMsg(msg, err, true); return; }
      var domain = domainSelect.value;
      if (domain && course.category !== '通識') {
        setMsg(msg, '通識領域只適用於類別為「通識」的課程', true);
        return;
      }
      S.courses.push({
        name: course.name,
        category: course.category,
        credits: Number(course.credits),
        term: document.getElementById('c-grade').value + '-' + document.getElementById('c-sem').value,
        domainCodes: domain ? [domain] : []
      });
      domainSelect.value = '';
      S.saveCourses();
      document.getElementById('c-name').value = '';
      setMsg(msg, '已新增「' + course.name + '」');
      S.refreshCredits();
    });

    // 新增課程的年級選單（預設為設定的年級）
    var gradeSel = document.getElementById('c-grade');
    for (var g = 1; g <= 6; g++) gradeSel.appendChild(el('option', { value: String(g), text: g + ' 年級' }));
    gradeSel.value = S.profileGrade() || '1';

    // 清空課程
    document.getElementById('clear-courses').addEventListener('click', function () {
      if (!S.courses.length) return;
      if (!confirm('確定要清空所有課程嗎？此動作無法復原。')) return;
      S.courses = [];
      S.saveCourses();
      S.refreshCredits();
    });
  }

  App.ui.courses = { init: init, render: render, renderBars: renderBars };
})(window.App);
