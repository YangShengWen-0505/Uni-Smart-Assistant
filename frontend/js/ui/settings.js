/*
 * 設定頁：風險門檻（V-006-E）、入學學年與年級、外語計入通識（V-007-I）。
 * 其他設定（畢業學分、學期上限）分別在學分總覽與規劃模組中處理。
 */
(function (App) {
  'use strict';

  var el = App.dom.el;
  var setMsg = App.dom.setMsg;
  var S = App.state;
  var RK = window.RiskCore;
  var SC = window.StudentCore;

  // ---------- 風險門檻 ----------
  function initRiskThresholds() {
    var rWatch = document.getElementById('r-watch');
    var rDanger = document.getElementById('r-danger');
    rWatch.value = S.settings.riskWatch;
    rDanger.value = S.settings.riskDanger;

    function apply() {
      var msg = document.getElementById('r-msg');
      var th = { watch: rWatch.value, danger: rDanger.value };
      var err = RK.validateThresholds(th);
      if (err) { setMsg(msg, err, true); return; }
      S.settings.riskWatch = Number(th.watch);
      S.settings.riskDanger = Number(th.danger);
      S.saveSettings();
      setMsg(msg, '已儲存：需要分數超過 ' + S.settings.riskWatch + ' 為「注意」，超過 ' + S.settings.riskDanger + ' 為「警告」。');
      App.ui.risk.update();
    }

    rWatch.addEventListener('change', apply);
    rDanger.addEventListener('change', apply);
    document.getElementById('r-reset').addEventListener('click', function () {
      rWatch.value = RK.DEFAULT_THRESHOLDS.watch;
      rDanger.value = RK.DEFAULT_THRESHOLDS.danger;
      apply();
    });
  }

  // ---------- 入學學年與年級 ----------
  var pfEnroll;

  /** 依設定填入入學學年（首次設定與重新整理後都會用到） */
  function fillProfile() {
    pfEnroll.value = S.settings.enrollYear ? String(S.settings.enrollYear) : '';
  }

  /** 入學學年（民國）：有效則儲存並推算目前年級；留空則清除 */
  function saveEnroll() {
    var msg = document.getElementById('pf-msg');
    var v = pfEnroll.value.trim();
    if (v === '') {
      S.settings.enrollYear = null;
      S.settings.profileGrade = '';
    } else if (!SC.isValidEnrollYear(v, new Date())) {
      setMsg(msg, '入學學年請輸入民國年（80 以上，且不晚於目前學年），例如 114。', true);
      return;
    } else {
      S.settings.enrollYear = Number(v);
      S.syncGradeFromEnroll();
    }
    S.saveSettings();
    setMsg(msg, S.settings.enrollYear
      ? '已設定入學學年 ' + S.settings.enrollYear + '，目前為' + SC.gradeLabel(S.settings.profileGrade) + '。'
      : '尚未設定入學學年。');
    S.refreshCredits();
  }

  function initProfile() {
    pfEnroll = document.getElementById('pf-enroll');
    pfEnroll.addEventListener('change', saveEnroll);
    // 按 Enter 不要讓表單送出（否則整頁重新載入，又會跳出教學）
    document.getElementById('profile-form').addEventListener('submit', function (e) { e.preventDefault(); saveEnroll(); });
    fillProfile();
  }

  // ---------- 外語計入通識（Q-08） ----------
  function initForeignToggle() {
    var box = document.getElementById('set-foreign');
    box.checked = S.settings.countForeignLanguageAsGeneralEd !== false;
    box.addEventListener('change', function () {
      S.settings.countForeignLanguageAsGeneralEd = box.checked;
      S.saveSettings();
      S.refreshCredits();
    });
  }

  function init() {
    initRiskThresholds();
    initProfile();
    initForeignToggle();
  }

  App.ui.settings = { init: init, fillProfile: fillProfile };
})(window.App);
