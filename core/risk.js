/*
 * 及格風險預警（純邏輯，不含 DOM）
 * 對應規劃.md 的 US-006：當無法及格或所需分數過高時，及早提醒快要被當的大學生（角色 A）
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 *
 * 風險等級（假設 A-005，門檻待確認）：
 *   no_data   尚未輸入任何分數，不評估（避免沒資料就誤報）
 *   achieved  已達及格線
 *   safe      剩餘項目平均需要分數 ≤ watch 門檻
 *   watch     剩餘項目平均需要分數 > watch 門檻（預設 70）
 *   danger    剩餘項目平均需要分數 > danger 門檻（預設 85）
 *   failed    即使剩餘項目都拿 100 分也無法及格
 */
(function (root) {
  'use strict';

  var GradeCore = (typeof module !== 'undefined' && module.exports)
    ? require('./grades.js')
    : root.GradeCore;

  var DEFAULT_THRESHOLDS = { watch: 70, danger: 85 };

  function hasAnyScore(items) {
    return (items || []).some(function (it) {
      return it.score !== '' && it.score !== null && it.score !== undefined;
    });
  }

  /**
   * @param {Array<{name:string, weight:number|string, score:number|string|null}>} items
   * @param {number|string} passLine 及格線
   * @param {{watch?:number, danger?:number}} [thresholds]
   * @returns {{level:string, message:string, earned?:number, remainingWeight?:number, neededAvg?:number}}
   */
  function assessRisk(items, passLine, thresholds) {
    var th = Object.assign({}, DEFAULT_THRESHOLDS, thresholds || {});

    var err = GradeCore.validateGrades(items, passLine);
    if (err) return { level: 'invalid', message: err };

    if (!hasAnyScore(items)) {
      return { level: 'no_data', message: '尚未輸入任何分數，無法評估風險。' };
    }

    var r = GradeCore.requiredScore(items, passLine);
    var base = { earned: r.earned, remainingWeight: r.remainingWeight };

    if (r.status === 'achieved') {
      return Object.assign(base, { level: 'achieved', message: '目前已達及格線。' });
    }
    if (r.status === 'impossible') {
      return Object.assign(base, {
        level: 'failed',
        message: '危險：即使剩餘項目都拿 100 分，仍無法及格（目前 ' + r.earned + ' 分）。'
      });
    }

    var avg = r.neededAvg;
    if (avg > th.danger) {
      return Object.assign(base, {
        level: 'danger',
        neededAvg: avg,
        message: '警告：剩餘項目平均需要 ' + avg + ' 分（超過 ' + th.danger + ' 分），及格風險高，請盡快準備。'
      });
    }
    if (avg > th.watch) {
      return Object.assign(base, {
        level: 'watch',
        neededAvg: avg,
        message: '注意：剩餘項目平均需要 ' + avg + ' 分（超過 ' + th.watch + ' 分），建議提早加強。'
      });
    }
    return Object.assign(base, {
      level: 'safe',
      neededAvg: avg,
      message: '目前狀況穩定：剩餘項目平均需要 ' + avg + ' 分。'
    });
  }

  /**
   * 檢查風險門檻：兩者都必須是 0–100 的數字，且 watch < danger。
   * @returns {string|null} 錯誤訊息，或 null 表示有效
   */
  function validateThresholds(thresholds) {
    var w = Number(thresholds && thresholds.watch);
    var d = Number(thresholds && thresholds.danger);
    if (thresholds.watch === '' || thresholds.watch === null || !isFinite(w) || w < 0 || w > 100) {
      return '「注意」門檻必須介於 0–100';
    }
    if (thresholds.danger === '' || thresholds.danger === null || !isFinite(d) || d < 0 || d > 100) {
      return '「警告」門檻必須介於 0–100';
    }
    if (w >= d) return '「注意」門檻必須小於「警告」門檻';
    return null;
  }

  /** 無法及格時的停修建議（v1.24）：只給方向，不判斷學生是否符合停修條件，日期與規定以教務處為準 */
  var WITHDRAW_ADVICE = '建議評估是否辦理期中停修（二退）。請以教務處公告的期限與規定為準。';

  /** 風險等級為 failed（即使剩餘項目都 100 分仍無法及格）時回傳停修建議，其他等級回傳 null */
  function withdrawalAdvice(level) {
    return level === 'failed' ? WITHDRAW_ADVICE : null;
  }

  /**
   * 要達到某個目標分數（例如 A+ 為 90 分），剩餘項目平均需要多少分（v1.24）。
   * @returns {{status:'achieved'|'needed'|'impossible', earned?:number, neededAvg?:number}|{error:string}}
   */
  function targetRequirement(items, target) {
    var err = GradeCore.validateGrades(items, target);
    if (err) return { error: err };
    var r = GradeCore.requiredScore(items, target);
    var out = { status: r.status, earned: r.earned };
    if (r.status === 'needed') out.neededAvg = r.neededAvg;
    return out;
  }

  var api = {
    assessRisk: assessRisk,
    validateThresholds: validateThresholds,
    withdrawalAdvice: withdrawalAdvice,
    targetRequirement: targetRequirement,
    WITHDRAW_ADVICE: WITHDRAW_ADVICE,
    DEFAULT_THRESHOLDS: DEFAULT_THRESHOLDS
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RiskCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
