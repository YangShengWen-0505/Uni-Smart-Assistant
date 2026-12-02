/*
 * 首次設定（v1.10）：第一次打開時選擇學院、系所與年級。
 * 只有離線快照可用，且之前沒有設定過（沒有 onboarded 標記、也沒有系所）時才顯示。
 */
(function (App) {
  'use strict';

  var el = App.dom.el;
  var setMsg = App.dom.setMsg;
  var S = App.state;
  var SC = window.StudentCore;

  var ob, obCollege, obDept, obGrade, obMsg;

  function fillDept(collegeCode) {
    obDept.textContent = '';
    obDept.appendChild(el('option', { value: '', text: collegeCode ? '請選擇系所' : '請先選擇學院' }));
    if (!collegeCode) return;
    window.CatalogCore.departmentsIn(window.CATALOG, collegeCode).forEach(function (d) {
      obDept.appendChild(el('option', { value: d.code, text: d.name }));
    });
  }

  function open() {
    obCollege.textContent = '';
    obCollege.appendChild(el('option', { value: '', text: '請選擇學院' }));
    window.CatalogCore.collegesWithDepts(window.CATALOG).forEach(function (c) {
      obCollege.appendChild(el('option', { value: c.code, text: c.name }));
    });
    fillDept('');
    obGrade.textContent = '';
    obGrade.appendChild(el('option', { value: '', text: '請選擇年級' }));
    SC.gradeOptions().forEach(function (g) {
      obGrade.appendChild(el('option', { value: g.value, text: g.label }));
    });
    setMsg(obMsg, '');
    ob.hidden = false;
    obCollege.focus();
  }

  function close() { ob.hidden = true; }

  /** 略過只記下已看過，之後不再自動跳出 */
  function skip() {
    S.settings.onboarded = true;
    S.saveSettings();
    close();
  }

  /** 教學播完（或略過）後才檢查是否需要首次設定，避免兩個框同時出現 */
  function maybeFirstRun() {
    if (S.LOCAL && !S.settings.onboarded && !S.settings.profileDept) open();
  }

  function init() {
    ob = document.getElementById('onboard');
    obCollege = document.getElementById('ob-college');
    obDept = document.getElementById('ob-dept');
    obGrade = document.getElementById('ob-grade');
    obMsg = document.getElementById('ob-msg');

    obCollege.addEventListener('change', function () { fillDept(obCollege.value); });
    document.getElementById('ob-skip').addEventListener('click', skip);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !ob.hidden) skip();
    });

    document.getElementById('ob-save').addEventListener('click', function () {
      if (!obCollege.value || !obDept.value || !obGrade.value) {
        setMsg(obMsg, '請依序選擇學院、系所與年級。', true);
        return;
      }
      S.settings.profileCollege = obCollege.value;
      S.settings.profileDept = obDept.value;
      S.settings.profileGrade = obGrade.value;
      S.settings.onboarded = true;
      S.saveSettings();
      close();
      App.ui.settings.fillProfile();
      S.refreshCredits();
    });
  }

  App.ui.onboarding = { init: init, open: open, maybeFirstRun: maybeFirstRun };
})(window.App);
