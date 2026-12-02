/*
 * 每門課的成績摘要（純邏輯，不含 DOM）（v1.24，第二階段）
 * 每門已選課程可以有自己的成績項目（course.grades = { passLine, items }），
 * 這裡把它整理成：目前平均、還需要多少分、是否已有最終成績與等第。
 * 計算規則沿用 core/grades.js（及格所需分數）與 core/gpa.js（等第與積點）。
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 */
(function (root) {
  'use strict';

  var GradeCore, GpaCore;
  if (typeof module !== 'undefined' && module.exports) {
    GradeCore = require('./grades.js');
    GpaCore = require('./gpa.js');
  } else {
    GradeCore = root.GradeCore;
    GpaCore = root.GpaCore;
  }

  var EPS = 1e-9;

  function hasScore(it) {
    return it.score !== '' && it.score !== null && it.score !== undefined;
  }

  function round1(n) { return Math.round(n * 10) / 10; }

  /**
   * 預設的成績項目（與「成績」頁的單科工具相同的權重，使用者可修改）。
   */
  function defaultGrades() {
    return {
      passLine: 60,
      items: [
        { name: '期中考', weight: 30, score: '' },
        { name: '期末考', weight: 60, score: '' },
        { name: '出席', weight: 10, score: '' }
      ]
    };
  }

  /**
   * 一門課的成績摘要。
   * @param {{name:string, credits:number, grades?:{passLine:number, items:Array}}} course
   * @param {Array} [scale] 等第對照表，預設 GpaCore.DEFAULT_SCALE
   * @returns {{
   *   name:string, credits:number, hasScores:boolean, error?:string,
   *   passLine?:number, status?:'achieved'|'needed'|'impossible',
   *   earned?:number, enteredWeight?:number, remainingWeight?:number,
   *   neededAvg?:number, currentAvg:number|null, final:number|null,
   *   letter:string|null, gp:number|null
   * }}
   */
  function summarize(course, scale) {
    var name = course && course.name ? course.name : '';
    var credits = Number(course && course.credits) || 0;
    var g = course && course.grades;
    var base = { name: name, credits: credits, hasScores: false, currentAvg: null, final: null, letter: null, gp: null };
    if (!g || !Array.isArray(g.items) || g.items.length === 0) return base;

    var err = GradeCore.validateGrades(g.items, g.passLine);
    if (err) return Object.assign(base, { error: err });

    var anyScore = g.items.some(hasScore);
    if (!anyScore) return base;

    var r = GradeCore.requiredScore(g.items, g.passLine);
    var enteredWeight = 0;
    g.items.forEach(function (it) { if (hasScore(it)) enteredWeight += Number(it.weight) || 0; });

    var out = Object.assign(base, {
      hasScores: true,
      passLine: Number(g.passLine),
      status: r.status,
      earned: r.earned,
      enteredWeight: enteredWeight,
      remainingWeight: r.remainingWeight,
      currentAvg: enteredWeight > 0 ? round1(r.earned * 100 / enteredWeight) : null
    });
    if (r.status === 'needed') out.neededAvg = r.neededAvg;

    // 權重全部輸入完成（剩餘權重為 0）才算最終成績與等第
    if (r.remainingWeight <= EPS) {
      out.final = round1(r.earned);
      var lt = GpaCore.letterFor(out.final, scale);
      if (lt) {
        out.letter = lt.letter;
        out.gp = lt.gp;
      }
    }
    return out;
  }

  /**
   * 估算用的分數：有最終成績用最終成績，否則用目前平均（只用於 GPA 與棄保模擬的估算）。
   */
  function estimatedScore(summary) {
    if (summary.final != null) return summary.final;
    return summary.currentAvg;
  }

  var api = {
    defaultGrades: defaultGrades,
    summarize: summarize,
    estimatedScore: estimatedScore
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CourseGradeCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
