/*
 * 畢業條件檢查與下學期規劃建議（純邏輯，不含 DOM）（v1.29）
 *   - graduationChecklist：逐項檢查畢業總學分、各類別目標、通識架構是否達標
 *   - termAdvice：依剩餘學分與各類別、通識的缺口，建議下一個學期優先修哪些類別
 * 注意：只涵蓋本系統已知的規則（總學分、類別目標、通識日間學制）。
 *       體育、服務學習、系所必修清單等規定未收錄，檢查清單不會判斷這些項目。
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 */
(function (root) {
  'use strict';

  var GE, CC;
  if (typeof module !== 'undefined' && module.exports) {
    GE = require('./general-ed.js');
    CC = require('./credits.js');
  } else {
    GE = root.GeneralEdCore;
    CC = root.CreditCore;
  }

  /**
   * 通識中「每個領域代碼至少要修的學分」（與 general-ed.js 的 GROUPS 一致；
   * 人文、社會、科學三個領域的最低學分在 GROUPS 的 subgroups.min 已有定義）。
   */
  var CODE_REQUIREMENTS = [
    { code: 'A04', min: 2, group: '基本知能', label: '中國語文能力表達（中國語文 2 學分）' },
    { code: 'A06', min: 8, group: '基本知能', label: '外國語文（8 學分）' },
    { code: 'A18', min: 1, group: '基本知能', label: '大學學習（1 學分）' },
    { code: 'A15', min: 1, group: '基本知能', label: '社團學習與實作（1 學分）' },
    { code: 'A16', min: 1, group: '通識核心', label: '人工智慧導論（1 學分）' },
    { code: 'A17', min: 1, group: '通識核心', label: '探索永續（1 學分）' }
  ];

  function num(n) { return Number(n) || 0; }

  /** 在通識摘要中找出某個領域代碼的項目（找不到時回傳 null） */
  function findItem(general, code) {
    var found = null;
    (general && general.groups || []).forEach(function (g) {
      g.subgroups.forEach(function (s) {
        s.items.forEach(function (it) { if (!found && it.code === code) found = it; });
      });
    });
    return found;
  }

  function findGroup(general, name) {
    return (general && general.groups || []).filter(function (g) { return g.name === name; })[0] || null;
  }

  function categoryCredits(byCategory, cat) {
    var row = (byCategory || []).filter(function (r) { return r.category === cat; })[0];
    return row ? num(row.credits) : 0;
  }

  /**
   * 畢業條件檢查清單。
   * @param {object} input
   * @param {number} input.total 已修總學分
   * @param {number|null} input.gradCredits 畢業學分（未設定為 null）
   * @param {Array<{category:string,credits:number}>} input.byCategory 各類別學分（來自 CreditCore.summarizeCredits）
   * @param {Object<string,number>} [input.categoryTargets] 各類別目標學分（未設定的類別不列入判斷）
   * @param {object|null} [input.general] 通識摘要（來自 GeneralEdCore.summarize）；沒有時略過通識項目
   * @returns {{items:Array<{label:string,status:'met'|'unmet'|'unset',detail:string}>, met:number, unmet:number, unset:number, warnings:string[]}}
   */
  function graduationChecklist(input) {
    var inp = input || {};
    var total = num(inp.total);
    var grad = inp.gradCredits === null || inp.gradCredits === undefined ? null : num(inp.gradCredits);
    var targets = inp.categoryTargets || {};
    var rows = [];
    function add(label, status, detail) { rows.push({ label: label, status: status, detail: detail }); }

    // 1. 畢業總學分
    if (!grad) add('畢業總學分', 'unset', '尚未設定畢業學分（總覽的「畢業學分」）');
    else add('畢業總學分', total >= grad ? 'met' : 'unmet',
      total >= grad ? '已修 ' + total + ' / ' + grad + ' 學分' : '已修 ' + total + ' / ' + grad + ' 學分，還差 ' + (grad - total) + ' 學分');

    // 2. 各類別目標（只檢查有設定目標的類別）
    CC.DEFAULT_CATEGORIES.forEach(function (cat) {
      var t = num(targets[cat]);
      var cr = categoryCredits(inp.byCategory, cat);
      if (!(t > 0)) add(cat + '學分目標', 'unset', '未設定目標（總覽的「設定類別目標學分」）');
      else add(cat + '學分目標', cr >= t ? 'met' : 'unmet', cr >= t ? '已修 ' + cr + ' / ' + t + ' 學分' : '已修 ' + cr + ' / ' + t + ' 學分，還差 ' + (t - cr));
    });

    // 3. 通識架構（需要通識摘要）
    var general = inp.general || null;
    if (general) {
      CODE_REQUIREMENTS.forEach(function (req) {
        var it = findItem(general, req.code);
        var cr = it ? num(it.credits) : 0;
        add('通識：' + req.label, cr >= req.min ? 'met' : 'unmet', '已修 ' + cr + ' / ' + req.min + ' 學分');
      });
      (general.groups || []).forEach(function (g) {
        g.subgroups.forEach(function (s) {
          if (s.min == null) return;
          add('通識：' + s.name + '（至少 ' + s.min + ' 學分）', s.credits >= s.min ? 'met' : 'unmet',
            '已修 ' + s.credits + ' / ' + s.min + ' 學分');
        });
      });
      var core = findGroup(general, '通識核心');
      if (core) add('通識核心總學分', core.credits >= core.required ? 'met' : 'unmet',
        '已修 ' + core.credits + ' / ' + core.required + ' 學分');
      var base = findGroup(general, '基本知能');
      if (base) add('通識基本知能總學分', base.credits >= base.required ? 'met' : 'unmet',
        '已修 ' + base.credits + ' / ' + base.required + ' 學分');
    }

    var counts = { met: 0, unmet: 0, unset: 0 };
    rows.forEach(function (r) { counts[r.status] += 1; });
    return {
      items: rows,
      met: counts.met,
      unmet: counts.unmet,
      unset: counts.unset,
      warnings: general && general.warnings ? general.warnings.slice() : []
    };
  }

  /**
   * 下學期規劃建議：列出尚缺的學分需求，並依每學期建議上限分配到這一學期。
   * @param {object} input 參數同 graduationChecklist，另加：
   * @param {number|null} [input.capacity] 這一學期最多可修的學分（學期上限或由剩餘學分推算；未知為 null）
   * @returns {{
   *   remainingTotal:number|null,
   *   capacity:number|null,
   *   suggestions:Array<{label:string, need:number, suggested:number, kind:'general'|'category'}>,
   *   deferred:number,
   *   notes:string[]
   * }}
   */
  function termAdvice(input) {
    var inp = input || {};
    var total = num(inp.total);
    var grad = inp.gradCredits === null || inp.gradCredits === undefined ? null : num(inp.gradCredits);
    var targets = inp.categoryTargets || {};
    var general = inp.general || null;
    var notes = [];
    var needs = [];

    // 1. 通識的具體缺口（先於類別缺口，因為這些是規定而非目標）
    if (general) {
      CODE_REQUIREMENTS.forEach(function (req) {
        var it = findItem(general, req.code);
        var cr = it ? num(it.credits) : 0;
        if (cr < req.min) needs.push({ label: '通識：' + req.label, need: req.min - cr, kind: 'general', group: req.group });
      });
      (general.groups || []).forEach(function (g) {
        g.subgroups.forEach(function (s) {
          if (s.min != null && s.credits < s.min) {
            needs.push({ label: '通識：' + s.name, need: s.min - s.credits, kind: 'general', group: g.name });
          }
        });
      });
      // 通識核心的其餘學分（未指定學門）：只扣掉通識核心內的具體缺口
      var core = findGroup(general, '通識核心');
      if (core) {
        var coreSpecific = needs.reduce(function (n, x) { return n + (x.group === '通識核心' ? x.need : 0); }, 0);
        var free = Math.max(0, core.required - core.credits - coreSpecific);
        if (free > 0) needs.push({ label: '通識核心（未指定學門的學分）', need: free, kind: 'general', group: '通識核心' });
      }
    }

    // 2. 類別目標缺口（有通識摘要時，「通識」類別已由上面的具體缺口涵蓋，不重複計算）
    CC.DEFAULT_CATEGORIES.forEach(function (cat) {
      if (general && cat === '通識') return;
      var t = num(targets[cat]);
      if (!(t > 0)) return;
      var gap = t - categoryCredits(inp.byCategory, cat);
      if (gap > 0) needs.push({ label: cat + '（類別目標）', need: gap, kind: 'category' });
    });

    // 3. 分配到這一學期：通識優先，其次類別缺口較大者
    var remainingTotal = grad === null ? null : Math.max(0, grad - total);
    var capacity = inp.capacity === null || inp.capacity === undefined ? null : num(inp.capacity);
    var left = capacity;
    var ordered = needs.filter(function (n) { return n.kind === 'general'; })
      .concat(needs.filter(function (n) { return n.kind === 'category'; })
        .sort(function (a, b) { return b.need - a.need; }));
    var deferred = 0;
    var suggestions = ordered.map(function (n) {
      var s;
      if (left === null) s = n.need;
      else {
        s = Math.min(n.need, Math.max(0, left));
        left -= s;
      }
      deferred += n.need - s;
      return { label: n.label, need: n.need, suggested: s, kind: n.kind };
    });
    if (capacity === null) notes.push('尚未設定每學期學分上限，這裡列出的是各項還缺的學分，未分配到特定學期。');
    if (grad === null) notes.push('尚未設定畢業學分，無法計算總學分還差多少。');
    if (!general) notes.push('通識檢查需要從開課查詢加入課程（帶有領域代碼）；手動新增的通識課無法判斷領域。');
    notes.push('體育、服務學習與系所必修清單未收錄，建議另外對照學校規定。');

    return {
      remainingTotal: remainingTotal,
      capacity: capacity,
      suggestions: suggestions,
      deferred: deferred,
      notes: notes
    };
  }

  var api = {
    CODE_REQUIREMENTS: CODE_REQUIREMENTS,
    graduationChecklist: graduationChecklist,
    termAdvice: termAdvice
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PlanningCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
