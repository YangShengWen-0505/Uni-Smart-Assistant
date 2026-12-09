/*
 * 學分總覽的分析（純邏輯，不含 DOM）（v1.8）
 * 提供：學分概況、每學期學分與下限、本系所本年級必修完成度、通識領域覆蓋、提醒。
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 */
(function (root) {
  'use strict';

  var CreditCore, LookupCore, PlannerCore;
  if (typeof module !== 'undefined' && module.exports) {
    CreditCore = require('./credits.js');
    LookupCore = require('./lookup.js');
    PlannerCore = require('./planner.js');
  } else {
    CreditCore = root.CreditCore;
    LookupCore = root.LookupCore;
    PlannerCore = root.PlannerCore;
  }

  function sum(list, fn) {
    return (list || []).reduce(function (n, x) { return n + (Number(fn(x)) || 0); }, 0);
  }

  function round1(n) { return Math.round(n * 10) / 10; }

  /**
   * @param {Array} courses 已選課程
   * @param {object} [ctx]
   * @param {object} [ctx.settings] 外語開關等設定
   * @param {string} [ctx.deptCode] 使用者系所
   * @param {string} [ctx.grade] 使用者年級
   * @param {number|null} [ctx.limit] 每學期學分上限（未設定為 null）
   * @param {number|null} [ctx.gradCredits] 畢業學分（未設定為 null）
   * @param {Array<{courseCode:string,name:string,credits:number,sample:object}>} [ctx.requiredList] 本系所本年級必修清單
   * @param {Array<{code:string,label:string}>} [ctx.domains] 通識領域清單
   */
  function analyze(courses, ctx) {
    var c = ctx || {};
    var list = courses || [];
    var pctx = { settings: c.settings, deptCode: c.deptCode, grade: c.grade };
    var limit = c.limit === undefined ? null : c.limit;

    // 1. 學分概況（依目前設定換算的類別與學分）
    var cats = PlannerCore.categorize(list, pctx);
    var summary = CreditCore.summarizeCredits(cats.map(function (x) {
      return { name: x.name, category: x.category, credits: x.credits };
    }));
    var total = summary.total;
    var unscheduled = PlannerCore.unscheduled(list);

    // 2. 每學期學分與下限
    var terms = PlannerCore.termSummary(list, limit, pctx).map(function (t) {
      return {
        key: t.key,
        label: t.label,
        grade: t.grade,
        count: t.count,
        credits: t.credits,
        limit: t.limit,
        minCredits: t.minCredits,
        belowMin: t.belowMin,
        status: t.status
      };
    });
    var activeTerms = terms.filter(function (t) { return t.count > 0; });
    var avgPerTerm = activeTerms.length ? round1(sum(activeTerms, function (t) { return t.credits; }) / activeTerms.length) : 0;

    // 3. 本系所本年級必修完成度（以課程的 lookupKey 比對）
    var requiredList = c.requiredList || [];
    var doneKeys = {};
    list.forEach(function (x) { if (x.lookupKey) doneKeys[x.lookupKey] = true; });
    var reqDone = [];
    var reqMissing = [];
    requiredList.forEach(function (item) {
      var key = item.sample ? LookupCore.courseKey(item.sample) : null;
      var row = { courseCode: item.courseCode, name: item.name, credits: item.credits };
      if (key && doneKeys[key]) reqDone.push(row); else reqMissing.push(row);
    });

    // 4. 通識領域覆蓋（以已選課程的 domainCodes 判斷）
    var domains = c.domains || [];
    var covered = {};
    list.forEach(function (x) {
      (x.domainCodes || []).forEach(function (code) { covered[code] = true; });
    });
    var coveredDomains = domains.filter(function (d) { return covered[d.code]; });
    var missingDomains = domains.filter(function (d) { return !covered[d.code]; });

    // 5. 提醒（沿用規劃核心的提醒文字）
    var warnings = PlannerCore.warnings(list, limit, pctx);

    var grad = c.gradCredits === undefined ? null : c.gradCredits;
    return {
      total: total,
      courseCount: list.length,
      byCategory: summary.byCategory,
      unscheduledCredits: sum(unscheduled, function (x) { return x.credits; }),
      unscheduledCount: unscheduled.length,
      // v1.22：「每學期」只加總已排入學期的課，這裡給頁面對帳用（已排入 + 未排入 = 總學分）
      scheduledCredits: sum(terms, function (t) { return t.credits; }),
      terms: terms,
      termCount: terms.length,
      activeTermCount: activeTerms.length,
      avgPerTerm: avgPerTerm,
      limit: limit,
      gradCredits: grad,
      gradPercent: grad ? Math.min(100, round1((total / grad) * 100)) : null,
      required: {
        total: requiredList.length,
        done: reqDone.length,
        missing: reqMissing,
        hasProfile: !!(c.deptCode && c.grade)
      },
      generalEd: {
        total: domains.length,
        covered: coveredDomains.map(function (d) { return d.label; }),
        missing: missingDomains.map(function (d) { return d.label; })
      },
      warnings: warnings
    };
  }

  var api = { analyze: analyze };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AnalysisCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
