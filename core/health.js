/*
 * 學期健康度報告（純邏輯，不含 DOM）（v1.24）
 * 把學分進度與成績整理成一份「體檢報告」：文字長條圖、平均分數與評語。
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 */
(function (root) {
  'use strict';

  var BAR_WIDTH = 10;

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function round1(n) { return Math.round(n * 10) / 10; }

  /**
   * 文字長條圖：百分比 → 「■■■■□□□□□□」（10 格）。
   * 例：80 → "■■■■■■■■□□"
   */
  function barText(percent, width) {
    var w = width || BAR_WIDTH;
    var p = Number(percent);
    if (!isFinite(p)) p = 0;
    var filled = Math.round(clamp(p, 0, 100) / 100 * w);
    return '■'.repeat(filled) + '□'.repeat(w - filled);
  }

  /**
   * 依平均分數給評語。
   *   85 分以上：學霸模式
   *   60–65 分：低空飛過危險區
   *   未達 60 分：未達及格線
   *   其他：表現穩定
   * @returns {{tone:string, text:string}|null} avg 為 null 時回傳 null（沒有成績，不評語）
   */
  function commentFor(avg) {
    if (avg == null || !isFinite(Number(avg))) return null;
    var a = Number(avg);
    if (a >= 85) return { tone: 'ok', text: '學霸模式：平均 ' + round1(a) + ' 分，表現亮眼，保持節奏。' };
    if (a >= 60 && a <= 65) return { tone: 'attn', text: '低空飛過危險區：平均 ' + round1(a) + ' 分，離及格線很近，建議提早加強。' };
    if (a < 60) return { tone: 'danger', text: '未達及格線：平均 ' + round1(a) + ' 分，請優先處理（參考及格風險頁）。' };
    return { tone: 'ok', text: '表現穩定：平均 ' + round1(a) + ' 分。' };
  }

  /**
   * 學分加權平均：只計有分數的課。
   * @param {Array<{credits:number, currentAvg:number|null}>} summaries
   * @returns {number|null}
   */
  function weightedAverage(summaries) {
    var sum = 0;
    var cr = 0;
    (summaries || []).forEach(function (s) {
      if (s.currentAvg == null || !(Number(s.credits) > 0)) return;
      sum += s.currentAvg * Number(s.credits);
      cr += Number(s.credits);
    });
    return cr > 0 ? round1(sum / cr) : null;
  }

  /**
   * 畢業學分進度條。
   * @returns {{percent:number, text:string, left:number}|null} gradCredits 未設定時回傳 null
   */
  function graduationLine(total, gradCredits) {
    var g = Number(gradCredits);
    if (!gradCredits || !isFinite(g) || g <= 0) return null;
    var percent = round1(clamp(total / g * 100, 0, 100));
    var left = Math.max(0, round1(g - total));
    var detail = left > 0 ? '還差 ' + left + ' 學分' : '已達畢業學分';
    return {
      percent: percent,
      left: left,
      detail: detail,
      text: barText(percent) + ' ' + percent + '%（' + detail + '）'
    };
  }

  /**
   * 各類別進度條。有設定目標學分時顯示「還差」；沒有設定時只顯示占比。
   * @param {Array<{category:string, credits:number, percent:number}>} byCategory 來自 CreditCore.summarizeCredits
   * @param {Object<string, number>} [targets] 例如 { 必修: 60, 選修: 20, 通識: 28 }
   * @returns {Array<{category:string, percent:number, text:string}>}
   */
  function categoryLines(byCategory, targets) {
    return (byCategory || []).map(function (row) {
      var t = targets ? Number(targets[row.category]) : NaN;
      if (isFinite(t) && t > 0) {
        var pct = round1(clamp(row.credits / t * 100, 0, 100));
        var left = Math.max(0, round1(t - row.credits));
        var detail = left > 0 ? '還差 ' + left + ' 學分' : '已達目標';
        return {
          category: row.category,
          percent: pct,
          detail: detail,
          text: row.category + ' ' + barText(pct) + ' ' + pct + '%（' + detail + '）'
        };
      }
      return {
        category: row.category,
        percent: row.percent,
        detail: '未設定目標',
        text: row.category + ' ' + barText(row.percent) + ' ' + row.percent + '%（未設定目標）'
      };
    });
  }

  var api = {
    barText: barText,
    commentFor: commentFor,
    weightedAverage: weightedAverage,
    graduationLine: graduationLine,
    categoryLines: categoryLines
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HealthCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
