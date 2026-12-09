/*
 * 目標分數與多方案比較（純邏輯，不含 DOM）
 * 對應規劃.md 的 US-004：角色 B 要計算達成目標分數所需的各科成績，並比較不同的分數配置方案。
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 *
 * 計算沿用 core/grades.js 的 requiredScore（把「及格線」當成「目標分數」）。
 * 權重由呼叫端傳入（整份表一組）；每個方案的分數不同，留空的項目即為要計算的目標。
 */
(function (root) {
  'use strict';

  var GradeCore = (typeof module !== 'undefined' && module.exports)
    ? require('./grades.js')
    : root.GradeCore;

  /**
   * @param {Array<{name:string, items:Array<{name:string, weight:number|string, score:number|string|null}>}>} schemes
   * @param {number|string} target 目標總分（0–100）
   * @returns {{error?:string, results?:Array<object>}}
   *   每個方案的結果：
   *     { name, error }                                    方案設定有問題（只影響該方案）
   *     { name, status: 'achieved'|'needed'|'impossible', neededAvg?, earned, remainingWeight }
   */
  function compareSchemes(schemes, target) {
    if (target === '' || target === null || target === undefined) return { error: '請輸入目標分數' };
    var t = Number(target);
    if (!isFinite(t) || t < 0 || t > 100) return { error: '目標分數必須介於 0–100' };

    var results = (schemes || []).map(function (scheme) {
      var err = GradeCore.validateGrades(scheme.items, t);
      if (err) return { name: scheme.name, error: err };
      var r = GradeCore.requiredScore(scheme.items, t);
      return {
        name: scheme.name,
        status: r.status,
        neededAvg: r.neededAvg,
        earned: r.earned,
        remainingWeight: r.remainingWeight
      };
    });
    return { results: results };
  }

  /**
   * 在可達成（needed）的方案中，找出需要分數最低的那一個（可能有多個並列）。
   * @returns {string[]} 方案名稱清單；沒有可達成方案時為空陣列
   */
  function easiestSchemes(results) {
    var candidates = (results || []).filter(function (r) { return r.status === 'needed'; });
    if (candidates.length === 0) return [];
    var min = Math.min.apply(null, candidates.map(function (r) { return r.neededAvg; }));
    return candidates.filter(function (r) { return r.neededAvg === min; }).map(function (r) { return r.name; });
  }

  var api = {
    compareSchemes: compareSchemes,
    easiestSchemes: easiestSchemes
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TargetCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
