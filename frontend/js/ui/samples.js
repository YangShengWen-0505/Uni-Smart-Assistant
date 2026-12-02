/*
 * 範例資料與清空（V-018-A）。範例由 core/sample.js 產生，載入後會重新整理頁面。
 */
(function (App) {
  'use strict';

  var dom = App.dom;
  var S = App.state;

  /** 載入範例（快要被當／要拿書卷獎／成績中位數的大學生）：一次填好系所、課程、成績、目標與設定，然後重新整理頁面 */
  function loadExample(persona, label) {
    if (!S.LOCAL) { alert('載入範例需要離線快照（dist 版本）。'); return; }
    var hasData = S.courses.length > 0 || !!S.settings.profileDept;
    if (hasData && !confirm('載入「' + label + '」範例會取代目前的課程、成績、目標與設定，確定嗎？')) return;
    var ex = window.SampleCore.buildExample(window.CATALOG, persona);
    if (ex.error) { alert(ex.error); return; }
    dom.save(S.KEYS.courses, ex.courses);
    dom.save(S.KEYS.grades, ex.grades);
    dom.save(S.KEYS.target, ex.target);
    dom.save(S.KEYS.settings, Object.assign(S.settings, ex.settings));
    try { sessionStorage.setItem(S.KEYS.sampleReload, '1'); } catch (e) { /* 無法暫存時，重新整理後仍可正常使用 */ }
    location.reload();
  }

  /**
   * 載入範例後會重新整理頁面：這一次不自動播放教學，直接進入首次設定檢查。
   * 讀取後立即清除旗標，只作用一次。
   */
  function consumeReloadFlag() {
    var flag = false;
    try {
      flag = sessionStorage.getItem(S.KEYS.sampleReload) === '1';
      sessionStorage.removeItem(S.KEYS.sampleReload);
    } catch (e) { /* 無法讀取時，照常播放教學 */ }
    return flag;
  }

  function init() {
    document.getElementById('clear-all').addEventListener('click', function () {
      if (!confirm('確定要清空所有資料嗎？課程、成績、目標與設定都會被刪除，無法復原。')) return;
      try {
        var keys = [];
        for (var i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
        keys.filter(function (k) { return k.indexOf('smart-assistant:') === 0; })
          .forEach(function (k) { localStorage.removeItem(k); });
      } catch (e) { /* 無法存取時仍重新整理 */ }
      location.reload();
    });

    document.querySelectorAll('#sample-group button').forEach(function (btn) {
      btn.addEventListener('click', function () { loadExample(btn.dataset.persona, btn.textContent.trim()); });
    });
  }

  App.ui.samples = { init: init, consumeReloadFlag: consumeReloadFlag };
})(window.App);
