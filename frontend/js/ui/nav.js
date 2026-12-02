/*
 * 導覽：4 個主頁（學分總覽、修課、成績、設定）；修課與成績內有子頁。
 * section 以 data-group / data-sub 對應，切換時只改 class 與 aria-current。
 */
(function (App) {
  'use strict';

  var el = App.dom.el;

  /** 各主頁的子頁：[key, 按鈕文字] */
  var SUBS = {
    courses: [['courses', '已選課程'], ['plan', '學期規劃']],
    grades: [['risk', '及格風險'], ['target', '目標與方案'], ['gradebook', '各科成績']]
  };
  /** 每個主頁目前選到的子頁 */
  var subCurrent = { courses: 'courses', grades: 'risk' };
  var subNav = null;

  /** 顯示某個主頁（與其目前的子頁） */
  function show(group) {
    var sub = subCurrent[group] || null;
    document.querySelectorAll('.side-nav button').forEach(function (b) {
      if (b.dataset.tab === group) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    document.querySelectorAll('section.panel').forEach(function (p) {
      var on = p.dataset.group === group && (!p.dataset.sub || p.dataset.sub === sub);
      p.classList.toggle('active', on);
    });
    var list = SUBS[group];
    subNav.innerHTML = '';
    subNav.hidden = !list;
    if (list) list.forEach(function (pair) {
      var b = el('button', { type: 'button', text: pair[1] });
      if (pair[0] === sub) b.setAttribute('aria-current', 'page');
      b.addEventListener('click', function () { subCurrent[group] = pair[0]; show(group); });
      subNav.appendChild(b);
    });
  }

  function init() {
    subNav = document.getElementById('sub-nav');

    document.querySelectorAll('.side-nav button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        show(btn.dataset.tab);
        // 手機橫向導覽列：把目前的功能捲到可見範圍（block: nearest 不會捲動整個頁面）
        btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        window.scrollTo(0, 0);
      });
    });

    // 頁面內的「前往設定」等按鈕：觸發對應的導覽按鈕
    document.querySelectorAll('[data-goto]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nav = document.querySelector('.side-nav button[data-tab="' + btn.dataset.goto + '"]');
        if (nav) nav.click();
      });
    });
  }

  App.ui.nav = { init: init, show: show };
})(window.App);
