/*
 * 課程清單的類別與學分判斷（純邏輯，不含 DOM）
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 *
 * 規則：
 *   - 必選修與學分使用加入課程時填寫的值（系所與課程資料來源已移除）
 *   - 「必」→「必修」、「選」→「選修」；其他值不自動猜測，歸為「其他」（V-007-E）
 *   - 學分為空的開課班不可加入（資料不完整）
 *   - 同一門課（課名）只能加入一次（V-007-F）
 *   - 通識課程歸為「通識」；外語領域是否計入通識由開關決定（Q-08）
 */
(function (root) {
  'use strict';

  var REQUIRED_TO_CATEGORY = { '必': '必修', '選': '選修' };

  /** 外語領域（英文課）的領域代碼（頁面上的「外國語文(含實習課)學門」） */
  var FOREIGN_LANGUAGE_DOMAIN = 'A06';

  /** 學期代碼：一至六年級（五、六年級為延長修業，v1.9） */
  var TERM_RE = /^([1-6])-[12]$/;

  function requiredToCategory(required) {
    return Object.prototype.hasOwnProperty.call(REQUIRED_TO_CATEGORY, required)
      ? REQUIRED_TO_CATEGORY[required]
      : '其他';
  }

  /** 同一門課的識別鍵（不含班次，因為 A、B 班是同一門課） */
  function courseKey(section) {
    return [section.deptCode || '', section.courseCode || '', section.name || ''].join('|');
  }

  function isAlreadyAdded(courses, section) {
    var key = courseKey(section);
    return (courses || []).some(function (c) { return c.lookupKey === key; });
  }

  /** 學期代碼（例如 "2-1"）對應的年級（"2"）；沒有學期時回傳 null */
  function gradeOfTerm(term) {
    var m = TERM_RE.exec(term || '');
    return m ? m[1] : null;
  }

  /**
   * 課程的「類別」與「學分」（通識依外語開關決定是否歸為通識；其他依加入時的必選修與學分）。
   * @param {object} course 課程清單中的一筆
   * @param {object} settings 含 countForeignLanguageAsGeneralEd
   * @returns {{category:string, credits:number}}
   */
  function resolveCourse(course, settings) {
    if (!course) return { category: '其他', credits: 0 };
    var s = settings || {};
    var credits = Number(course.credits) || 0;

    if (course.generalEd) {
      var countForeign = s.countForeignLanguageAsGeneralEd !== false;
      var codes = course.domainCodes || [];
      var onlyForeign = codes.length > 0 && codes.every(function (code) { return code === FOREIGN_LANGUAGE_DOMAIN; });
      if (onlyForeign && !countForeign) {
        return { category: requiredToCategory(course.required), credits: credits };
      }
      return { category: '通識', credits: credits };
    }

    return { category: course.category, credits: credits };
  }

  /** 舊介面：只看通識外語開關（不考慮系所與年級） */
  function effectiveCategory(course, settings) {
    return resolveCourse(course, settings).category;
  }

  var api = {
    requiredToCategory: requiredToCategory,
    courseKey: courseKey,
    isAlreadyAdded: isAlreadyAdded,
    gradeOfTerm: gradeOfTerm,
    resolveCourse: resolveCourse,
    effectiveCategory: effectiveCategory,
    FOREIGN_LANGUAGE_DOMAIN: FOREIGN_LANGUAGE_DOMAIN
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LookupCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
