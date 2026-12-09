/*
 * 首次設定（v1.10）：第一次打開時輸入入學學年（年級由入學學年推算）。
 * 之前沒有設定過（沒有 onboarded 標記）時才顯示。
 */
(function (App) {
  'use strict';

  var setMsg = App.dom.setMsg;
  var S = App.state;
  var SC = window.StudentCore;

  var ob, obEnroll, obMsg;

  function open() {
    obEnroll.value = '';
    setMsg(obMsg, '');
    ob.hidden = false;
    obEnroll.focus();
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
    if (!S.settings.onboarded) open();
  }

  function init() {
    ob = document.getElementById('onboard');
    obEnroll = document.getElementById('ob-enroll');
    obMsg = document.getElementById('ob-msg');

    document.getElementById('ob-skip').addEventListener('click', skip);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !ob.hidden) skip();
    });

    document.getElementById('ob-save').addEventListener('click', function () {
      if (!SC.isValidEnrollYear(obEnroll.value.trim(), new Date())) {
        setMsg(obMsg, '請輸入入學學年（民國年，80 以上，且不晚於目前學年），例如 114。', true);
        return;
      }
      S.settings.enrollYear = Number(obEnroll.value.trim());
      S.syncGradeFromEnroll();
      S.settings.onboarded = true;
      S.saveSettings();
      close();
      App.ui.settings.fillProfile();
      S.refreshCredits();
    });
  }

  App.ui.onboarding = { init: init, open: open, maybeFirstRun: maybeFirstRun };
})(window.App);
