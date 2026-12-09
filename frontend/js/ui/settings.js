/*
 * 設定頁：風險門檻（V-006-E）、我的學院／系所／年級（v1.2、v1.3）、外語計入通識（V-007-I）。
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

  // ---------- 我的學院、系所與年級 ----------
  var pfCollege, pfDept, pfEnroll;

  function hasOption(sel, value) {
    return Array.prototype.some.call(sel.options, function (o) { return o.value === value; });
  }

  /** 系所選單：只列出所選學院的系所（不含學院共同科目） */
  function fillDeptOptions(collegeCode) {
    pfDept.textContent = '';
    if (!collegeCode) {
      pfDept.appendChild(el('option', { value: '', text: '請先選擇學院' }));
      return;
    }
    pfDept.appendChild(el('option', { value: '', text: '未設定' }));
    if (!S.LOCAL) return;
    window.CatalogCore.departmentsIn(window.CATALOG, collegeCode).forEach(function (d) {
      pfDept.appendChild(el('option', { value: d.code, text: d.name }));
    });
    pfDept.value = hasOption(pfDept, S.settings.profileDept) ? S.settings.profileDept : '';
  }

  /** v1.9：延長修業的補充說明（沿用的課程資料、低修規定未收錄） */
  function renderProfileNote() {
    var notes = [];
    if (S.profileGrade() === '5' || S.profileGrade() === '6') {
      notes.push('五、六年級沿用四年級的課程資料。');
    }
    document.getElementById('pf-note').textContent = notes.join(' ');
  }

  /** 依設定填入學院、系所、年級三個選單（首次設定與重新整理後都會用到） */
  function fillProfile() {
    // v1.2 存的設定只有系所沒有學院：由系所回推學院（只做一次）
    if (S.LOCAL && !S.settings.profileCollege && S.settings.profileDept) {
      var hit = window.CATALOG.sections.filter(function (s) { return s.deptCode === S.settings.profileDept && s.collegeCode; })[0];
      if (hit) {
        S.settings.profileCollege = hit.collegeCode;
        S.saveSettings();
      }
    }
    pfCollege.textContent = '';
    pfCollege.appendChild(el('option', { value: '', text: '未設定' }));
    if (S.LOCAL) {
      window.CatalogCore.collegesWithDepts(window.CATALOG).forEach(function (c) {
        pfCollege.appendChild(el('option', { value: c.code, text: c.name }));
      });
    }
    pfCollege.value = hasOption(pfCollege, S.settings.profileCollege) ? S.settings.profileCollege : '';
    fillDeptOptions(pfCollege.value);
    if (!S.LOCAL) {
      pfDept.textContent = '';
      pfDept.appendChild(el('option', { value: '', text: '（需要離線版才能選擇學院與系所）' }));
    }
    pfEnroll.value = S.settings.enrollYear ? String(S.settings.enrollYear) : '';
    renderProfileNote();
  }

  function saveProfile() {
    if (pfCollege.value !== S.settings.profileCollege) {
      // 換學院時，原本的系所不屬於新學院，清除
      S.settings.profileCollege = pfCollege.value;
      S.settings.profileDept = '';
      fillDeptOptions(S.settings.profileCollege);
    }
    S.settings.profileDept = pfDept.value;
    S.saveSettings();
    setMsg(document.getElementById('pf-msg'),
      (S.settings.profileCollege ? '已設定學院' : '尚未設定學院') + '，' +
      (S.settings.profileDept ? '已設定系所' : '尚未設定系所') + '。');
    renderProfileNote();
    S.refreshCredits();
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
    renderProfileNote();
    S.refreshCredits();
  }

  function initProfile() {
    pfCollege = document.getElementById('pf-college');
    pfDept = document.getElementById('pf-dept');
    pfEnroll = document.getElementById('pf-enroll');
    pfCollege.addEventListener('change', saveProfile);
    pfDept.addEventListener('change', saveProfile);
    pfEnroll.addEventListener('change', saveEnroll);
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
