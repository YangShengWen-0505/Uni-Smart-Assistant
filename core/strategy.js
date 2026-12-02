/*
 * 策略性棄保模擬（純邏輯，不含 DOM）（v1.24，第三階段）
 * 假設某一科「當掉」（不計學分、積點以 0 計入 GPA），試算對 GPA 與學分的影響，
 * 並依「保住優先順序」排列：學分高或必修的課優先保住，1–2 學分的通識或選修排在後面。
 *
 * 限制（需在頁面說明）：
 *   - 分數是「目前已輸入項目的平均」估算，不是最終成績。
 *   - 擋修關係（先修課）目前沒有資料，無法判斷，只能用學分與必選修當作代理指標。
 *   - 二一、退學等規定以學校公告為準，這裡不做判斷。
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 */
(function (root) {
  'use strict';

  var CourseGradeCore, GpaCore;
  if (typeof module !== 'undefined' && module.exports) {
    CourseGradeCore = require('./courseGrades.js');
    GpaCore = require('./gpa.js');
  } else {
    CourseGradeCore = root.CourseGradeCore;
    GpaCore = root.GpaCore;
  }

  function round2(n) { return Math.round(n * 100) / 100; }

  /**
   * 保住優先度：必修或 3 學分以上為「高」，其餘 2 學分為「中」，1 學分以下的非必修為「低」。
   */
  function priorityOf(category, credits) {
    if (category === '必修' || credits >= 3) return 'high';
    if (credits >= 2) return 'mid';
    return 'low';
  }

  var RANK = { high: 3, mid: 2, low: 1 };

  /**
   * @param {Array<{name:string, credits:number, category:string, grades?:object}>} courses
   * @param {Array} [scale] 等第對照表
   * @returns {{
   *   baseGpa:number|null, scoredCount:number, unscoredCount:number,
   *   rows:Array<{name:string, credits:number, category:string, score:number, letter:string|null,
   *               priority:'high'|'mid'|'low', gpaIfDropped:number|null, deltaGpa:number|null, creditsLost:number}>
   * }}
   *   rows 依「保住順序」排列：優先度高 → 學分多 → 目前分數低（較需要救的排前面）
   */
  function dropSimulation(courses, scale) {
    var scored = [];
    var unscoredCount = 0;

    (courses || []).forEach(function (c) {
      var sum = CourseGradeCore.summarize(c, scale);
      var est = CourseGradeCore.estimatedScore(sum);
      if (est == null || sum.error) { unscoredCount += 1; return; }
      scored.push({
        name: c.name,
        credits: Number(c.credits) || 0,
        category: c.category || '',
        score: est,
        letter: (GpaCore.letterFor(est, scale) || {}).letter || null
      });
    });

    // 基準 GPA：所有有分數的課
    var base = GpaCore.gpaOf(scored.map(function (x) { return { score: x.score, credits: x.credits }; }), scale);
    var totalCredits = scored.reduce(function (n, x) { return n + x.credits; }, 0);

    var rows = scored.map(function (target) {
      // 當掉：該課不計學分，積點以 0 計入（分母仍含該課學分）
      var points = 0;
      scored.forEach(function (x) {
        if (x === target) return;
        var lt = GpaCore.letterFor(x.score, scale);
        if (lt) points += lt.gp * x.credits;
      });
      var gpaIf = totalCredits > 0 ? round2(points / totalCredits) : null;
      var priority = priorityOf(target.category, target.credits);
      return {
        name: target.name,
        credits: target.credits,
        category: target.category,
        score: target.score,
        letter: target.letter,
        priority: priority,
        gpaIfDropped: gpaIf,
        deltaGpa: (base.gpa != null && gpaIf != null) ? round2(base.gpa - gpaIf) : null,
        creditsLost: target.credits
      };
    });

    rows.sort(function (a, b) {
      return (RANK[b.priority] - RANK[a.priority]) ||
        (b.credits - a.credits) ||
        (a.score - b.score) ||
        a.name.localeCompare(b.name, 'zh-Hant');
    });

    return {
      baseGpa: base.gpa,
      scoredCount: scored.length,
      unscoredCount: unscoredCount,
      rows: rows
    };
  }

  var api = {
    priorityOf: priorityOf,
    dropSimulation: dropSimulation
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StrategyCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
