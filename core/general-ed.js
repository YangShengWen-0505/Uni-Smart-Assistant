/*
 * 通識課程架構與統計（純邏輯，不含 DOM）（v1.27）
 * 依淡江大學「114 學年度入學新生起適用通識課程架構」（日間學制學士班）：
 *   基本知能（12 學分）：語文表達（中國語文能力表達 2、外國語文 8）、學習與發展（大學學習 1）、
 *                        課外活動與團隊發展（社團學習與實作 1）
 *   通識核心（12 學分）：大一必修（人工智慧導論 1、探索永續 1），
 *                        人文、社會、科學三個領域各至少 2 學分；
 *                        同一科目不得重複，且每學門至多修習兩科四學分。
 * 課程的領域代碼（domainCodes）來自開課查詢的快照（A01…A18）。
 * 注意：進修學士班的架構不同（基本知能 10、通識核心 10），本模組只涵蓋日間學制。
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 */
(function (root) {
  'use strict';

  /** 快照中的領域代碼 → 學門名稱（與 114 學年度架構的名稱一致） */
  var LABELS = {
    A04: '中國語文能力表達', A06: '外國語文',
    A18: '大學學習', A15: '社團學習與實作',
    A16: '人工智慧導論', A17: '探索永續',
    A02: '文學經典', A05: '歷史與文化', A11: '哲學與宗教', A03: '藝術欣賞與創作',
    A09: '全球視野', A08: '未來學', A12: '社會分析', A07: '公民社會與參與',
    A01: '資訊教育', A14: '全球科技革命', A10: '自然科學'
  };

  /**
   * 架構（日間學制）。
   *   required：大類的必修學分；min：領域至少要修的學分；cap：是否套用「每學門至多兩科四學分」
   */
  var GROUPS = [
    {
      name: '基本知能', required: 12,
      subgroups: [
        { name: '語文表達', codes: ['A04', 'A06'], note: '中國語文 2、外國語文 8' },
        { name: '學習與發展', codes: ['A18'] },
        { name: '課外活動與團隊發展', codes: ['A15'] }
      ]
    },
    {
      name: '通識核心', required: 12,
      subgroups: [
        { name: '大一必修', codes: ['A16', 'A17'] },
        { name: '人文領域', min: 2, cap: true, codes: ['A02', 'A05', 'A11', 'A03'] },
        { name: '社會領域', min: 2, cap: true, codes: ['A09', 'A08', 'A12', 'A07'] },
        { name: '科學領域', min: 2, cap: true, codes: ['A01', 'A14', 'A10'] }
      ]
    }
  ];

  var CAP_COUNT = 2;     // 每學門至多兩科
  var CAP_CREDITS = 4;   // 每學門至多四學分

  function sum(list, fn) {
    return list.reduce(function (n, x) { return n + (Number(fn(x)) || 0); }, 0);
  }

  function hasAny(course, codes) {
    return (course.domainCodes || []).some(function (c) { return codes.indexOf(c) !== -1; });
  }

  /** 單一學門（代碼）的統計 */
  function itemOf(code, list) {
    var cs = list.filter(function (c) { return (c.domainCodes || []).indexOf(code) !== -1; });
    return {
      code: code,
      label: LABELS[code] || code,
      count: cs.length,
      credits: sum(cs, function (c) { return c.credits; }),
      covered: cs.length > 0,
      courses: cs.map(function (c) { return c.name; })
    };
  }

  /**
   * 統計通識課程架構。
   * @param {Array<{name:string, credits:number, domainCodes?:string[]}>} courses 已選課程（只計入有領域代碼的課）
   * @returns {{
   *   groups:Array<{name:string, required:number, credits:number,
   *     subgroups:Array<{name:string, note?:string, min?:number, credits:number, count:number, met:boolean,
   *       items:Array<{code:string,label:string,count:number,credits:number,covered:boolean,courses:string[]}>,
   *       over:boolean}>}>,
   *   warnings:string[]
   * }}
   */
  function summarize(courses) {
    var list = (courses || []).filter(function (c) { return Array.isArray(c.domainCodes) && c.domainCodes.length > 0; });
    var warnings = [];

    var groups = GROUPS.map(function (g) {
      var groupCourses = list.filter(function (c) {
        return g.subgroups.some(function (s) { return hasAny(c, s.codes); });
      });
      var subgroups = g.subgroups.map(function (s) {
        var sCourses = list.filter(function (c) { return hasAny(c, s.codes); });
        var items = s.codes.map(function (code) { return itemOf(code, list); });
        var credits = sum(sCourses, function (c) { return c.credits; });
        var over = false;
        if (s.cap) {
          items.forEach(function (it) {
            if (it.count > CAP_COUNT || it.credits > CAP_CREDITS) {
              over = true;
              warnings.push(it.label + ' 已修 ' + it.count + ' 科 ' + it.credits + ' 學分，超過「每學門至多兩科四學分」的規定。');
            }
          });
        }
        var met = s.min != null ? credits >= s.min : items.some(function (it) { return it.covered; });
        return {
          name: s.name,
          note: s.note || '',
          min: s.min,
          credits: credits,
          count: sCourses.length,
          met: met,
          items: items,
          over: over
        };
      });
      return {
        name: g.name,
        required: g.required,
        credits: sum(groupCourses, function (c) { return c.credits; }),
        subgroups: subgroups
      };
    });

    return { groups: groups, warnings: warnings };
  }

  /** 快照中的領域代碼對應的學門名稱（找不到時回傳代碼本身） */
  function labelOf(code) {
    return LABELS[code] || code;
  }

  var api = {
    GROUPS: GROUPS,
    LABELS: LABELS,
    CAP_COUNT: CAP_COUNT,
    CAP_CREDITS: CAP_CREDITS,
    summarize: summarize,
    labelOf: labelOf
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.GeneralEdCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
