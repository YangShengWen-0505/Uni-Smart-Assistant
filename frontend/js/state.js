/*
 * 共用狀態與跨頁的計算輔助。
 *   - 資料一律從這裡讀寫（localStorage 的 key 不變，既有使用者資料不會遺失）
 *   - 計算規則呼叫 core/*.js，這裡不重寫規則
 *   - 任何頁面要用的資料都透過 App.state 取得，不快取成區域變數（載入範例或清空時會整批替換）
 */
(function (App) {
  'use strict';

  var dom = App.dom;
  var LK = window.LookupCore;
  var RK = window.RiskCore;

  /** localStorage 的 key。改名會讓既有資料失效，請勿變更 */
  var KEYS = {
    courses: 'smart-assistant:courses',
    grades: 'smart-assistant:grades',
    target: 'smart-assistant:target',
    settings: 'smart-assistant:settings',
    sampleReload: 'smart-assistant:sample-reload'
  };

  /** 離線快照（window.CATALOG）是否已內嵌；dist 版本為 true，開發版為 false */
  var LOCAL = typeof window.CATALOG !== 'undefined' && window.CATALOG !== null;

  function saveSettings() { dom.save(KEYS.settings, S.settings); }
  function saveCourses() { dom.save(KEYS.courses, S.courses); }
  function saveGrades() { dom.save(KEYS.grades, S.grades); }
  function saveTarget() { dom.save(KEYS.target, S.target); }

  /** 目前使用的風險門檻；若儲存的值無效（例如被手動改壞），退回預設值 */
  function riskThresholds() {
    var th = { watch: S.settings.riskWatch, danger: S.settings.riskDanger };
    return RK.validateThresholds(th) ? RK.DEFAULT_THRESHOLDS : th;
  }

  /** 使用者的學院、系所與年級（未設定時為空字串） */
  function profileCollege() { return S.settings.profileCollege || ''; }
  function profileDept() { return S.settings.profileDept || ''; }
  function profileGrade() { return S.settings.profileGrade || ''; }

  function plannerCtx() {
    return { settings: S.settings, deptCode: profileDept(), grade: profileGrade() };
  }

  /** 課程在其學期（未排時為使用者年級）下的類別與學分（外語開關等設定會即時生效） */
  function courseView(c) {
    var g = LK.gradeOfTerm(c.term) || profileGrade() || c.grade || null;
    return LK.resolveCourse(c, S.settings, { deptCode: profileDept() }, g);
  }

  /** 目前的各學期上限：{學期 key: 上限}（回傳複本，避免直接改到設定） */
  function limitsMap() {
    var src = S.settings.semesterLimits || {};
    var out = {};
    Object.keys(src).forEach(function (k) { out[k] = src[k]; });
    return out;
  }

  /**
   * 課程、學分、規劃、學分總覽與課表彼此相關，任何一處改變時整體重畫。
   * 透過 App.ui 在呼叫時才取得模組，因此與載入順序無關。
   */
  function refreshCredits() {
    var ui = App.ui;
    ui.courses.render();
    ui.courses.renderBars();
    ui.planner.renderLimits();
    ui.planner.render();
    ui.overview.render();
    ui.timetable.render();
    if (ui.gradebook) ui.gradebook.render();
  }

  var S = App.state = {
    KEYS: KEYS,
    LOCAL: LOCAL,

    settings: Object.assign(
      { countForeignLanguageAsGeneralEd: true, riskWatch: 70, riskDanger: 85, profileCollege: '', profileDept: '', profileGrade: '' },
      dom.load(KEYS.settings, {})
    ),
    courses: dom.load(KEYS.courses, []),
    grades: dom.load(KEYS.grades, null) || {
      passLine: 60,
      items: [
        { name: '期中考', weight: 30, score: '' },
        { name: '期末考', weight: 60, score: '' },
        { name: '出席', weight: 10, score: '' }
      ]
    },
    target: dom.load(KEYS.target, null) || {
      target: 90,
      schemeNames: ['方案 A', '方案 B', '方案 C'],
      items: [
        { name: '期中考', score: '', weights: [30, 40, 20] },
        { name: '期末考', score: '', weights: [60, 50, 70] },
        { name: '出席', score: '', weights: [10, 10, 10] }
      ]
    },

    saveSettings: saveSettings,
    saveCourses: saveCourses,
    saveGrades: saveGrades,
    saveTarget: saveTarget,

    riskThresholds: riskThresholds,
    profileCollege: profileCollege,
    profileDept: profileDept,
    profileGrade: profileGrade,
    plannerCtx: plannerCtx,
    courseView: courseView,
    limitsMap: limitsMap,
    refreshCredits: refreshCredits
  };
})(window.App);
