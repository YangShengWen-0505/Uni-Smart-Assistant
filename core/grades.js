/*
 * 及格所需分數計算（純邏輯，不含 DOM）
 * 對應規劃.md 的 US-003（輸入考試與出席成績，算出剩餘項目需要的分數）
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 *
 * 假設（規劃.md 的 A-002）：
 *   - 每個項目的權重為百分比，所有項目權重加總需為 100
 *   - 尚未輸入的項目，以「相同的平均分數」計算所需分數（簡化假設）
 */
(function (root) {
  'use strict';

  var EPS = 1e-9;

  /**
   * 檢查項目設定，回傳 null 表示有效，否則回傳錯誤訊息。
   * @param {Array<{name:string, weight:number|string, score:number|string|null}>} items
   * @param {number|string} passLine
   */
  function validateGrades(items, passLine) {
    var pass = Number(passLine);
    if (passLine === '' || !isFinite(pass) || pass < 0 || pass > 100) return '及格線必須介於 0–100';
    if (!items || items.length === 0) return '請至少新增一個成績項目';

    var weightSum = 0;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var w = Number(it.weight);
      if (!String(it.name || '').trim()) return '第 ' + (i + 1) + ' 列請輸入項目名稱';
      if (it.weight === '' || !isFinite(w) || w <= 0 || w > 100) return '「' + it.name + '」的權重必須介於 0–100';
      if (it.score !== '' && it.score !== null && it.score !== undefined) {
        var s = Number(it.score);
        if (!isFinite(s) || s < 0 || s > 100) return '「' + it.name + '」的分數必須介於 0–100';
      }
      weightSum += w;
    }
    if (weightSum > 100 + EPS) return '權重加總為 ' + weightSum + '%，不可超過 100%';
    return null;
  }

  /**
   * 計算及格狀態。
   * @returns {{status:'achieved'|'needed'|'impossible', earned:number, remainingWeight:number, neededAvg?:number}}
   *   achieved   已達及格線（earned 已 ≥ 及格線）
   *   needed     剩餘項目平均需要 neededAvg 分（整數，無條件進位）
   *   impossible 即使剩餘項目皆 100 分也無法及格
   */
  function requiredScore(items, passLine) {
    var earned = 0;
    var remainingWeight = 0;

    (items || []).forEach(function (it) {
      var w = Number(it.weight);
      var hasScore = it.score !== '' && it.score !== null && it.score !== undefined;
      if (hasScore) {
        earned += Number(it.score) * w / 100;
      } else {
        remainingWeight += w;
      }
    });

    earned = Math.round(earned * 1e6) / 1e6;
    var pass = Number(passLine);

    if (earned + EPS >= pass) {
      return { status: 'achieved', earned: earned, remainingWeight: remainingWeight };
    }
    if (remainingWeight <= EPS) {
      return { status: 'impossible', earned: earned, remainingWeight: 0 };
    }

    var raw = (pass - earned) / (remainingWeight / 100);
    raw = Math.round(raw * 1e6) / 1e6; // 去除浮點誤差，避免 100.0000001 被誤判成 101
    if (raw > 100 + EPS) {
      return { status: 'impossible', earned: earned, remainingWeight: remainingWeight, neededAvg: raw };
    }
    return {
      status: 'needed',
      earned: earned,
      remainingWeight: remainingWeight,
      neededAvg: Math.max(0, Math.ceil(raw - EPS))
    };
  }

  /**
   * 每個尚未輸入的項目「個別」需要多少分（原始故事 2：考試與出席各要多少才不會被當）。
   * 假設：其他尚未輸入的項目都拿 assumedOthers 分，計算這一項需要的分數。
   * @returns {{error?:string, status?:'achieved'|'needed', earned?:number, remainingWeight?:number,
   *            items?:Array<{name:string, weight:number, neededScore:number|null, impossible:boolean}>}}
   */
  function perItemRequired(items, passLine, assumedOthers) {
    var X = Number(assumedOthers);
    if (assumedOthers === '' || assumedOthers === null || assumedOthers === undefined || !isFinite(X) || X < 0 || X > 100) {
      return { error: '其他項目的假設分數必須介於 0–100' };
    }
    var err = validateGrades(items, passLine);
    if (err) return { error: err };

    var pass = Number(passLine);
    var earned = 0;
    var remainingWeight = 0;
    var unentered = [];
    items.forEach(function (it) {
      var w = Number(it.weight);
      if (it.score !== '' && it.score !== null && it.score !== undefined) {
        earned += Number(it.score) * w / 100;
      } else {
        remainingWeight += w;
        unentered.push({ name: it.name, weight: w });
      }
    });
    earned = Math.round(earned * 1e6) / 1e6;

    if (earned + EPS >= pass) {
      return { status: 'achieved', earned: earned, remainingWeight: remainingWeight, items: [] };
    }

    var rows = unentered.map(function (it) {
      var othersWeight = remainingWeight - it.weight;
      var raw = (pass - earned - X * othersWeight / 100) / (it.weight / 100);
      raw = Math.round(raw * 1e6) / 1e6;
      var impossible = raw > 100 + EPS;
      return {
        name: it.name,
        weight: it.weight,
        neededScore: impossible ? null : Math.max(0, Math.ceil(raw - EPS)),
        impossible: impossible
      };
    });
    return { status: 'needed', earned: earned, remainingWeight: remainingWeight, items: rows };
  }

  var api = {
    validateGrades: validateGrades,
    requiredScore: requiredScore,
    perItemRequired: perItemRequired
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.GradeCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
