/*
 * 四年修課規劃（純邏輯，不含 DOM）
 * 對應原始需求文件的故事 1 與角色 C：
 *   - 規劃四年修課進度（US-005）
 *   - 確認各類課程學分平衡（有沒有荒廢某一類課程）
 *   - 不超過學期學分上限（學校規定由使用者自行輸入，Q-01）
 * v1.2：每學期的學分與必選修依「該學期的年級」與「使用者系所」判斷；低修下限依年級不同。
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 */
(function (root) {
  'use strict';

  var CreditCore, LookupCore, StudentCore;
  if (typeof module !== 'undefined' && module.exports) {
    CreditCore = require('./credits.js');
    LookupCore = require('./lookup.js');
    StudentCore = require('./student.js');
  } else {
    CreditCore = root.CreditCore;
    LookupCore = root.LookupCore;
    StudentCore = root.StudentCore;
  }

  /** 基本八個學期：key 會存在課程的 term 欄位；label 顯示用 */
  var BASE_TERMS = [
    { key: '1-1', label: '一上' }, { key: '1-2', label: '一下' },
    { key: '2-1', label: '二上' }, { key: '2-2', label: '二下' },
    { key: '3-1', label: '三上' }, { key: '3-2', label: '三下' },
    { key: '4-1', label: '四上' }, { key: '4-2', label: '四下' }
  ];

  /** 延長修業的學期（v1.9）：只在使用者為五、六年級或已有課程排在這些學期時才顯示 */
  var EXTRA_TERMS = [
    { key: '5-1', label: '五上' }, { key: '5-2', label: '五下' },
    { key: '6-1', label: '六上' }, { key: '6-2', label: '六下' }
  ];

  /** 所有可能的學期（課程的 term 只會是其中之一或空白） */
  var TERMS = BASE_TERMS.concat(EXTRA_TERMS);

  var TERM_KEYS = TERMS.map(function (t) { return t.key; });
  var EXTRA_KEYS = EXTRA_TERMS.map(function (t) { return t.key; });

  /**
   * 每學期總修學分下限（低修）。來源：教務系統查詢頁「注意事項」：
   * 「每學期總修學分不可低於下限(低修)，1至3年級下限為10學分，4年級下限為9學分。」
   * 各系所頁面的文字相同（已於 2026-11-25 核對 3 個系所）。
   * v1.9：延長修業（5 年級以上）沒有對應規定，回傳 null（不做下限提醒）。
   * @param {string|number} grade
   */
  function minCreditsForGrade(grade) {
    return StudentCore.minCreditsFor(grade);
  }

  /**
   * 目前要顯示的學期（v1.9）：一至四年級只有八個學期；使用者為五、六年級，
   * 或已有課程排在延長修業的學期時，加入五、六年級的學期。
   * @param {Array} courses
   * @param {{grade?:string}} [ctx]
   * @returns {Array<{key:string,label:string}>}
   */
  function termsFor(courses, ctx) {
    var grade = ctx && ctx.grade ? String(ctx.grade) : '';
    var extended = grade === '5' || grade === '6' || (courses || []).some(function (c) {
      return EXTRA_KEYS.indexOf(c.term) !== -1;
    });
    return extended ? TERMS : BASE_TERMS;
  }

  /**
   * 學期上限的輸入檢查。留空代表「未設定」（回傳 null，不做上限判斷）。
   * @returns {{error?:string, value:number|null}}
   */
  function parseLimit(raw) {
    if (raw === '' || raw === null || raw === undefined) return { value: null };
    var n = Number(raw);
    if (!isFinite(n) || n < 1 || n > 40) return { error: '學期學分上限必須介於 1–40（留空表示不設定）', value: null };
    return { value: n };
  }

  /** 學期學分下限：空白表示不設定（沿用年級預設）；否則為 1–40 的整數 */
  function parseMin(raw) {
    if (raw === '' || raw === null || raw === undefined) return { value: null };
    var n = Number(raw);
    if (!isFinite(n) || n < 1 || n > 40) return { error: '學期學分下限必須介於 1–40（留空表示沿用年級預設）', value: null };
    return { value: n };
  }

  /** 課程在某學期（或未排時的預設年級）的年級 */
  function gradeFor(course, ctx) {
    return LookupCore.gradeOfTerm(course.term) || (ctx && ctx.grade) || course.grade || null;
  }

  /**
   * 每門課在目前設定下的類別與學分（依年級、系所）
   * @param {Array} courses
   * @param {{settings?:object, deptCode?:string, grade?:string}} ctx
   * @returns {Array<{name:string, category:string, credits:number, term:string, grade:string|null}>}
   */
  function categorize(courses, ctx) {
    var c0 = ctx || {};
    return (courses || []).map(function (c) {
      var grade = gradeFor(c, c0);
      var r = LookupCore.resolveCourse(c, c0.settings);
      return { name: c.name, category: r.category, credits: r.credits, term: c.term || '', grade: grade };
    });
  }

  /**
   * 每個學期的學分與上限狀態。
   * status：unset（未設定上限）、ok（未超過）、over（超過上限）
   * belowMin：學期有課但學分低於該年級下限
   */
  function termSummary(courses, limit, ctx) {
    var cats = categorize(courses, ctx);
    return termsFor(courses, ctx).map(function (t) {
      var list = (courses || []).filter(function (c) { return c.term === t.key; });
      var items = cats.filter(function (x) { return x.term === t.key; });
      var credits = items.reduce(function (sum, x) { return sum + (Number(x.credits) || 0); }, 0);
      var grade = LookupCore.gradeOfTerm(t.key);
      // 使用者在設定頁填的學期下限優先；未填則沿用年級預設（低修規定）
      var customMin = limitFor(ctx && ctx.settings ? ctx.settings.semesterMins : null, t.key);
      var minCredits = customMin !== null ? customMin : minCreditsForGrade(grade);
      var lim = limitFor(limit, t.key);
      var status = lim === null ? 'unset' : (credits > lim ? 'over' : 'ok');
      return {
        key: t.key,
        label: t.label,
        grade: grade,
        credits: credits,
        count: list.length,
        courses: list,
        limit: lim,
        status: status,
        minCredits: minCredits,
        minCustom: customMin !== null,
        belowMin: minCredits !== null && list.length > 0 && credits < minCredits
      };
    });
  }

  /**
   * 某學期的上限。limit 可以是單一數字（全部學期相同），或 {學期 key: 上限} 的物件（每學期各自設定）。
   * 未設定回傳 null。
   */
  function limitFor(limit, key) {
    if (limit === null || limit === undefined) return null;
    if (typeof limit === 'object') {
      var v = limit[key];
      return v === null || v === undefined || v === '' ? null : Number(v);
    }
    return Number(limit);
  }

  /** 尚未排入學期的課程（term 為空或不是八個學期之一） */
  function unscheduled(courses) {
    return (courses || []).filter(function (c) { return TERM_KEYS.indexOf(c.term) === -1; });
  }

  /**
   * 學分平衡與提醒（給使用者看的文字）
   * @param {Array} courses
   * @param {number|null} limit 學期上限
   * @param {{settings?:object, deptCode?:string, grade?:string}} [ctx]
   * @returns {string[]}
   */
  function warnings(courses, limit, ctx) {
    var out = [];
    var cats = categorize(courses, ctx);

    // 1. 荒廢某一類課程：必修、選修、通識都要有學分
    var summary = CreditCore.summarizeCredits(cats.map(function (x) {
      return { name: x.name, category: x.category, credits: x.credits };
    }));
    summary.byCategory.forEach(function (row) {
      if (row.credits === 0 && CreditCore.DEFAULT_CATEGORIES.indexOf(row.category) !== -1) {
        out.push('尚未修習任何「' + row.category + '」學分，請確認是否有規劃。');
      }
    });

    // 2. 每學期：超過上限、低於年級下限
    var terms = termSummary(courses, limit === undefined ? null : limit, ctx);
    terms.forEach(function (t) {
      if (t.status === 'over') {
        out.push(t.label + ' 學分 ' + t.credits + '，超過上限 ' + t.limit + ' 學分。');
      }
      if (t.belowMin && t.minCustom) {
        out.push(t.label + ' 學分 ' + t.credits + '，低於設定的學期下限 ' + t.minCredits + ' 學分。');
      } else if (t.belowMin) {
        out.push(t.label + ' 學分 ' + t.credits + '，低於 ' + t.grade + ' 年級下限 ' + t.minCredits +
          ' 學分（低修規定：' + StudentCore.minCreditsRuleShort() + '）。');
      }
    });

    // v1.9：延長修業沒有低修規定，有課的學期只說明一次，避免使用者以為是漏算
    var noRule = terms.some(function (t) { return t.count > 0 && t.minCredits === null; });
    if (noRule) {
      out.push('低修下限提醒：' + StudentCore.minCreditsRuleText() + '。');
    }

    // 3. 尚未排入學期
    var rest = unscheduled(courses);
    if (rest.length > 0) {
      out.push('有 ' + rest.length + ' 門課尚未排入學期。');
    }
    return out;
  }

  var api = {
    TERMS: TERMS,
    BASE_TERMS: BASE_TERMS,
    termsFor: termsFor,
    minCreditsForGrade: minCreditsForGrade,
    parseLimit: parseLimit,
    parseMin: parseMin,
    categorize: categorize,
    termSummary: termSummary,
    unscheduled: unscheduled,
    warnings: warnings
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PlannerCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
