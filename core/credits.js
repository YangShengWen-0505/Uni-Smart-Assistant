/*
 * 學分統計（純邏輯，不含 DOM）
 * 對應規劃.md 的 US-001（學分分類加總）、US-002（百分比）
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 */
(function (root) {
  'use strict';

  var DEFAULT_CATEGORIES = ['必修', '選修', '通識'];

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  /**
   * 檢查單一課程資料，回傳 null 表示有效，否則回傳錯誤訊息。
   * @param {{name:string, category:string, credits:number|string}} course
   */
  function validateCourse(course) {
    if (!course || !String(course.name || '').trim()) return '請輸入課程名稱';
    var credits = Number(course.credits);
    if (course.credits === '' || course.credits === null || !isFinite(credits)) return '學分必須是數字';
    if (credits < 0) return '學分不可為負數';
    return null;
  }

  /**
   * 依類別加總學分並計算百分比。
   * - 沒有課程時總計為 0，百分比皆為 0（不報錯，對應 V-001-B）
   * - 固定顯示的類別即使沒有課程也會列出（顯示 0 學分與 0%）
   * @param {Array<{name:string, category:string, credits:number}>} courses
   * @param {string[]} [categories] 固定顯示的類別清單，預設 DEFAULT_CATEGORIES
   * @returns {{total:number, byCategory:Array<{category:string, credits:number, percent:number}>}}
   */
  function summarizeCredits(courses, categories) {
    var cats = (categories || DEFAULT_CATEGORIES).slice();
    var sums = {};
    cats.forEach(function (c) { sums[c] = 0; });

    var total = 0;
    (courses || []).forEach(function (course) {
      var credits = Number(course.credits);
      if (!isFinite(credits) || credits < 0) return; // 無效資料略過，由 validateCourse 負責提示
      var cat = course.category || '其他';
      if (!Object.prototype.hasOwnProperty.call(sums, cat)) {
        sums[cat] = 0;
        cats.push(cat);
      }
      sums[cat] += credits;
      total += credits;
    });

    var byCategory = cats.map(function (c) {
      return {
        category: c,
        credits: sums[c],
        percent: total > 0 ? round1((sums[c] / total) * 100) : 0
      };
    });

    return { total: total, byCategory: byCategory };
  }

  var api = {
    DEFAULT_CATEGORIES: DEFAULT_CATEGORIES,
    validateCourse: validateCourse,
    summarizeCredits: summarizeCredits
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CreditCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
