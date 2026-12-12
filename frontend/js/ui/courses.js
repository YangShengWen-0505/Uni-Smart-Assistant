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
  var SC = window.StudentCore;
  var GE = window.GeneralEdCore;

  /** 通識領域代碼（A01…A18）→ 學門名稱；找不到時回傳代碼本身 */
  function domainLabel(code) {
    return GE ? GE.labelOf(code) : code;
  }

  /** 目前篩選的學年（'1'…'6'）與學期（'1' 上、'2' 下）；學年為 'none' 時代表「未排入學期」 */
  var viewGrade = '1';
  var viewSem = '1';

  /** 課程是否屬於目前篩選的學年學期 */
  function inView(c) {
    if (viewGrade === 'none') return !window.LookupCore.gradeOfTerm(c.term);
    return c.term === viewGrade + '-' + viewSem;
  }

  /**
   * 已選課程清單：只列出篩選的學年學期（不一次列出全部）；只提供刪除，不提供編輯。
   * 列表以原本的課程索引刪除，因此篩選後仍能正確刪除。
   */
  function render() {
    var list = document.getElementById('course-list');
    var summary = document.getElementById('course-summary');
    list.textContent = '';
    summary.textContent = '';
    if (S.courses.length === 0) {
      list.appendChild(el('div', { className: 'empty', text: '尚未新增課程。' }));
      return;
    }

    var shown = [];
    S.courses.forEach(function (c, i) { if (inView(c)) shown.push({ c: c, i: i }); });

    var label = viewGrade === 'none'
      ? '未排入學期'
      : SC.gradeLabel(viewGrade) + (viewSem === '1' ? '上學期' : '下學期');
    var total = 0;
    shown.forEach(function (x) { total += Number(S.courseView(x.c).credits) || 0; });
    summary.textContent = label + '：共 ' + shown.length + ' 門，' + total + ' 學分';

    if (shown.length === 0) {
      list.appendChild(el('div', { className: 'empty', text: '這個學年學期尚無課程。' }));
      return;
    }

    var tbody = el('tbody');
    shown.forEach(function (x) {
      var c = x.c;
      var delBtn = el('button', { className: 'btn danger small', type: 'button', text: '刪除' });
      delBtn.addEventListener('click', function () {
        // 刪除無法復原，先確認（v1.28）
        if (!confirm('確定要刪除「' + c.name + '」嗎？刪除後無法復原。')) return;
        S.courses.splice(x.i, 1);
        S.saveCourses();
        S.refreshCredits();
      });
      var view = S.courseView(c);
      // v1.29：手動新增的通識課可選領域；有領域代碼的課（開課查詢加入）也會顯示領域
      var domainText = (c.domainCodes && c.domainCodes.length) ? '（' + domainLabel(c.domainCodes[0]) + '）' : '';
      tbody.appendChild(el('tr', {}, [
        el('td', { text: c.name }),
        el('td', { text: view.category + domainText }),
        el('td', { className: 'num', text: String(view.credits) }),
        el('td', { className: 'num' }, [delBtn])
      ]));
    });
    list.appendChild(el('table', {}, [
      el('thead', {}, [el('tr', {}, [
        el('th', { text: '課程' }), el('th', { text: '類別' }),
        el('th', { className: 'num', text: '學分' }), el('th', { className: 'num', text: '' })
      ])]),
      tbody
    ]));
  }

  function init() {
    // 類別選單
    var catSelect = document.getElementById('c-cat');
    CC.DEFAULT_CATEGORIES.forEach(function (c) {
      catSelect.appendChild(el('option', { value: c, text: c }));
    });

    // 通識：先選領域（基本知能、通識核心的各領域），再選學門（A01…A18，與開課查詢的領域代碼相同）
    var areaSelect = document.getElementById('c-area');
    var domainSelect = document.getElementById('c-domain');
    var areaLabel = document.getElementById('c-area-label');
    var domainLabel = document.getElementById('c-domain-label');
    var areaCodes = {};
    areaSelect.appendChild(el('option', { value: '', text: '不指定' }));
    if (GE) GE.GROUPS.forEach(function (g) {
      g.subgroups.forEach(function (sg) {
        areaCodes[sg.name] = sg.codes;
        areaSelect.appendChild(el('option', { value: sg.name, text: sg.name }));
      });
    });
    function fillDomains(areaName) {
      domainSelect.textContent = '';
      domainSelect.appendChild(el('option', { value: '', text: '不指定' }));
      (areaCodes[areaName] || []).forEach(function (code) {
        domainSelect.appendChild(el('option', { value: code, text: code + ' ' + GE.LABELS[code] }));
      });
      // 選了領域才顯示學門
      domainLabel.style.display = areaName ? '' : 'none';
    }
    areaSelect.addEventListener('change', function () { fillDomains(areaSelect.value); });
    fillDomains('');

    // 新增課程彈出框：右上角「新增」開啟，關閉按鈕、遮罩點擊或 Esc 關閉
    var modal = document.getElementById('add-modal');
    function openAdd() {
      // 新增時的學年學期預設為目前篩選的學年學期（未排入學期時用目前學期）
      var now = SC.currentTermKey(S.settings.enrollYear, new Date()) || '';
      var parts = viewGrade !== 'none' ? [viewGrade, viewSem] : now.split('-');
      if (parts[0]) document.getElementById('c-grade').value = parts[0];
      if (parts[1]) document.getElementById('c-sem').value = parts[1];
      modal.hidden = false;
      document.getElementById('c-name').focus();
    }
    function closeAdd() {
      modal.hidden = true;
      document.getElementById('open-add').focus();
    }
    document.getElementById('open-add').addEventListener('click', openAdd);
    document.getElementById('add-close').addEventListener('click', closeAdd);
    modal.addEventListener('click', function (e) { if (e.target === modal) closeAdd(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) closeAdd();
    });

    // 通識相關欄位只在類別為「通識」時出現；切換類別時清掉已選的領域與學門
    function syncDomainField() {
      var isGE = catSelect.value === '通識';
      areaLabel.style.display = isGE ? '' : 'none';
      if (!isGE) {
        areaSelect.value = '';
        fillDomains('');
      }
      domainLabel.style.display = isGE && areaSelect.value ? '' : 'none';
    }
    catSelect.addEventListener('change', syncDomainField);
    syncDomainField();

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
      // 防呆：課程一定要排入學年與學期（「未排入學期」只允許既有資料，不允許新增）
      var term = document.getElementById('c-grade').value + '-' + document.getElementById('c-sem').value;
      if (!window.LookupCore.gradeOfTerm(term)) {
        setMsg(msg, '請選擇學年與學期，課程必須排入學期才會計入學期學分。', true);
        return;
      }
      S.courses.push({
        name: course.name,
        category: course.category,
        credits: Number(course.credits),
        term: term,
        domainCodes: domain ? [domain] : []
      });
      domainSelect.value = '';
      S.saveCourses();
      document.getElementById('c-name').value = '';
      setMsg(msg, '已新增「' + course.name + '」');
      S.refreshCredits();
    });

    // 新增課程的年級選單（預設為目前學年，見 openAdd）
    var gradeSel = document.getElementById('c-grade');
    for (var g = 1; g <= 6; g++) gradeSel.appendChild(el('option', { value: String(g), text: g + ' 年級' }));
    gradeSel.value = S.profileGrade() || '1';

    // 已選課程的學年／學期篩選：預設為目前的學年與學期（由入學學年推算）
    var now = new Date();
    var cur = SC.currentTermKey(S.settings.enrollYear, now);
    var parts = cur ? cur.split('-') : [S.profileGrade() || '1', SC.semesterOf(now)];
    viewGrade = parts[0];
    viewSem = parts[1];
    var fGrade = document.getElementById('f-grade');
    var fSem = document.getElementById('f-sem');
    for (var y = 1; y <= 6; y++) fGrade.appendChild(el('option', { value: String(y), text: y + ' 年級' }));
    fGrade.appendChild(el('option', { value: 'none', text: '未排入學期' }));
    fGrade.value = viewGrade;
    fSem.value = viewSem;
    fSem.disabled = viewGrade === 'none';
    fGrade.addEventListener('change', function () {
      viewGrade = fGrade.value;
      fSem.disabled = viewGrade === 'none';
      render();
    });
    fSem.addEventListener('change', function () {
      viewSem = fSem.value;
      render();
    });

    // 清空課程
    document.getElementById('clear-courses').addEventListener('click', function () {
      if (!S.courses.length) return;
      if (!confirm('確定要清空所有課程嗎？此動作無法復原。')) return;
      S.courses = [];
      S.saveCourses();
      S.refreshCredits();
    });
  }

  App.ui.courses = { init: init, render: render };
})(window.App);
