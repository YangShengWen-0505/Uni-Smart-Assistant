/*
 * 百分制 → 等第 → GPA 積點（純邏輯，不含 DOM）（v1.24）
 * 對應 US-GPA：把各科百分制成績換算成等第與積點，算出 GPA，並與門檻比對。
 *
 * 重要：DEFAULT_SCALE 與 DEFAULT_THRESHOLD 只是「示範值」，各校的等第表與門檻不同，
 * 必須以學校教務處公告為準；使用者可在頁面修改對照表與門檻。
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 */
(function (root) {
  'use strict';

  /** 示範用的 4.3 制對照表（分數下限由高到低；F 的下限為 0） */
  var DEFAULT_SCALE = [
    { letter: 'A+', min: 90, gp: 4.3 },
    { letter: 'A', min: 85, gp: 4.0 },
    { letter: 'A-', min: 80, gp: 3.7 },
    { letter: 'B+', min: 77, gp: 3.3 },
    { letter: 'B', min: 73, gp: 3.0 },
    { letter: 'B-', min: 70, gp: 2.7 },
    { letter: 'C+', min: 67, gp: 2.3 },
    { letter: 'C', min: 63, gp: 2.0 },
    { letter: 'C-', min: 60, gp: 1.7 },
    { letter: 'F', min: 0, gp: 0 }
  ];

  /** 示範門檻（例如申請交換學生），實際門檻請以申請辦法為準 */
  var DEFAULT_THRESHOLD = 3.5;

  var EPS = 1e-9;

  function round2(n) { return Math.round(n * 100) / 100; }

  /** 檢查對照表：每列需有等第、0–100 的分數下限、非負積點，且必須有分數 0 的最後一列 */
  function normalizeScale(scale) {
    if (!Array.isArray(scale) || scale.length === 0) return { error: '對照表至少需要一列' };
    var rows = [];
    for (var i = 0; i < scale.length; i++) {
      var r = scale[i] || {};
      var letter = String(r.letter == null ? '' : r.letter).trim();
      var min = Number(r.min);
      var gp = Number(r.gp);
      if (!letter) return { error: '第 ' + (i + 1) + ' 列請輸入等第' };
      if (r.min === '' || r.min == null || !isFinite(min) || min < 0 || min > 100) return { error: '「' + letter + '」的分數下限必須介於 0–100' };
      if (r.gp === '' || r.gp == null || !isFinite(gp) || gp < 0 || gp > 10) return { error: '「' + letter + '」的積點必須介於 0–10' };
      rows.push({ letter: letter, min: min, gp: gp });
    }
    rows.sort(function (a, b) { return b.min - a.min; });
    if (rows[rows.length - 1].min !== 0) return { error: '對照表必須包含分數下限 0 的一列（最低等第）' };
    return { value: rows };
  }

  /** 分數對應的等第與積點；沒有分數時回傳 null */
  function letterFor(score, scale) {
    if (score === '' || score == null) return null;
    var s = Number(score);
    if (!isFinite(s)) return null;
    var table = scale || DEFAULT_SCALE;
    for (var i = 0; i < table.length; i++) {
      if (s + EPS >= table[i].min) return { letter: table[i].letter, gp: table[i].gp };
    }
    return null;
  }

  /**
   * GPA：只計算有分數且有學分的課程，積點 × 學分 加總後除以學分總數。
   * @param {Array<{score:number|null, credits:number}>} items score 為百分制分數（已算出的最終或估算分數）
   * @returns {{gpa:number|null, credits:number, count:number}}
   */
  function gpaOf(items, scale) {
    var sumPoints = 0;
    var sumCredits = 0;
    var count = 0;
    (items || []).forEach(function (it) {
      var cr = Number(it.credits) || 0;
      var lt = letterFor(it.score, scale);
      if (!lt || cr <= 0) return;
      sumPoints += lt.gp * cr;
      sumCredits += cr;
      count += 1;
    });
    return {
      gpa: sumCredits > 0 ? round2(sumPoints / sumCredits) : null,
      credits: sumCredits,
      count: count
    };
  }

  /**
   * 與門檻比對。
   * @returns {{ok:boolean, diff:number|null}} diff 為 GPA 減去門檻（正數代表超過）；沒有 GPA 時 ok 為 false
   */
  function meetsThreshold(gpa, threshold) {
    var t = Number(threshold);
    if (gpa == null || !isFinite(t)) return { ok: false, diff: null };
    return { ok: gpa + EPS >= t, diff: round2(gpa - t) };
  }

  /** 學期代碼排序用：「1-1」→ 11；沒有學期（空字串）排在最後 */
  function termRank(term) {
    var m = /^(\d)-(\d)$/.exec(term || '');
    return m ? Number(m[1]) * 10 + Number(m[2]) : Infinity;
  }

  /**
   * 各學期的 GPA（v1.29）：依學期分組，每組用 gpaOf 計算。沒有最終成績的學期 gpa 為 null。
   * @param {Array<{term:string, score:number|null, credits:number}>} items 每門課（score 為最終分數）
   * @returns {Array<{term:string, gpa:number|null, credits:number, count:number, pending:number}>}
   *   pending：該學期尚未有最終成績的課數；依學期順序排列，未排入學期（空字串）放最後
   */
  function trendByTerm(items, scale) {
    var groups = {};
    var order = [];
    (items || []).forEach(function (it) {
      var k = it.term || '';
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(it);
    });
    order.sort(function (a, b) {
      var ra = termRank(a);
      var rb = termRank(b);
      if (ra !== rb) return ra < rb ? -1 : 1;
      return a < b ? -1 : (a > b ? 1 : 0);
    });
    return order.map(function (k) {
      var list = groups[k];
      var scored = list.filter(function (it) { return it.score !== '' && it.score != null; });
      var g = gpaOf(scored, scale);
      return { term: k, gpa: g.gpa, credits: g.credits, count: g.count, pending: list.length - scored.length };
    });
  }

  var api = {
    DEFAULT_SCALE: DEFAULT_SCALE,
    DEFAULT_THRESHOLD: DEFAULT_THRESHOLD,
    normalizeScale: normalizeScale,
    letterFor: letterFor,
    gpaOf: gpaOf,
    meetsThreshold: meetsThreshold,
    trendByTerm: trendByTerm
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.GpaCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
