/*
 * 教學與示範影片的數字（純邏輯，不含 DOM）
 * 對應規劃.md 的 US-009：每次開啟網站時先播放的教學與示範影片。
 * 同時供瀏覽器（frontend/js/tutorial.js）與 Node 測試（tests/）使用。
 *
 * 影片裡出現的數字一律由這裡的函式算出（沿用 grades / risk / targets / credits / 規則），
 * 因此影片與實際功能不會不一致；tests/core/demo.test.js 會對照驗證條件確認這些數字。
 */
(function (root) {
  'use strict';

  var GradeCore = (typeof module !== 'undefined' && module.exports)
    ? require('./grades.js')
    : root.GradeCore;
  var RiskCore = (typeof module !== 'undefined' && module.exports)
    ? require('./risk.js')
    : root.RiskCore;
  var TargetCore = (typeof module !== 'undefined' && module.exports)
    ? require('./targets.js')
    : root.TargetCore;
  var CreditCore = (typeof module !== 'undefined' && module.exports)
    ? require('./credits.js')
    : root.CreditCore;

  /** 示範用的及格線與風險門檻（與頁面預設值相同） */
  var PASS_LINE = 60;
  var THRESHOLDS = { watch: 70, danger: 85 };

  /** 示範用的成績項目與權重（規劃.md 的 A-003：僅為示範值） */
  var ITEM_NAMES = ['期中考', '期末考', '出席'];
  var DEMO_WEIGHTS = [30, 60, 10];

  /** 角色 B：三種權重方案（期中 80、出席 100 為共用分數，期末尚未考） */
  var SCHEME_SCORES = [80, '', 100];
  var SCHEMES = [
    { name: '方案 A', weights: [30, 60, 10] },
    { name: '方案 B', weights: [40, 50, 10] },
    { name: '方案 C', weights: [20, 70, 10] }
  ];

  /**
   * 影片範例：資工系（日）（教務系統的系所名稱，代碼 TEIXB）。
   * 課程名稱、年級、必修與學分都取自 data/catalog.json（115-1），測試會逐一比對。
   */
  var EXAMPLE_DEPT = '資工系（日）';
  var EXAMPLE_COLLEGE = '工學院';
  var EXAMPLE_COURSES = {
    calculus: { name: '微積分', grade: '1', required: '必', credits: 3 },
    dataStructure: { name: '資料結構', grade: '2', required: '必', credits: 3 },
    programming: { name: '程式語言(一)', grade: '1', required: '必', credits: 4 },
    intro: { name: '計算機概論', grade: '1', required: '必', credits: 3 },
    lab: { name: '計算機實驗', grade: '1', required: '必', credits: 1 },
    philosophy: { name: '哲學概論', grade: '', required: '通識', credits: 2 }
  };

  /** 驗證條件 V-001-A：微積分（必修 3）、資料結構（必修 3）、哲學概論（通識 2） */
  var CREDIT_EXAMPLE = [
    { name: EXAMPLE_COURSES.calculus.name, category: '必修', credits: 3 },
    { name: EXAMPLE_COURSES.dataStructure.name, category: '必修', credits: 3 },
    { name: EXAMPLE_COURSES.philosophy.name, category: '通識', credits: 2 }
  ];

  /** 角色 C 的學分總覽示範：必修多、沒有選修 */
  var CATEGORY_COURSES = [
    { name: EXAMPLE_COURSES.calculus.name, category: '必修', credits: 3 },
    { name: EXAMPLE_COURSES.dataStructure.name, category: '必修', credits: 3 },
    { name: EXAMPLE_COURSES.programming.name, category: '必修', credits: 4 },
    { name: EXAMPLE_COURSES.philosophy.name, category: '通識', credits: 2 }
  ];

  /** 角色 C 的學期規劃示範：一上 7 學分（超過上限 5）、一下 4 學分 */
  var TERMS = ['一上', '一下', '二上', '二下', '三上', '三下', '四上', '四下'];
  var PLAN_COURSES = [
    { name: EXAMPLE_COURSES.calculus.name, credits: 3, term: '一上' },
    { name: EXAMPLE_COURSES.programming.name, credits: 4, term: '一上' },
    { name: EXAMPLE_COURSES.intro.name, credits: 3, term: '一下' },
    { name: EXAMPLE_COURSES.lab.name, credits: 1, term: '一下' }
  ];

  /** 把示範的權重與分數轉成 GradeCore 使用的項目格式 */
  function items(weights, scores) {
    return ITEM_NAMES.map(function (name, i) {
      return { name: name, weight: weights[i], score: scores[i] };
    });
  }

  /**
   * 角色 A：一組成績在指定及格線下的結果。
   * @returns {{error:string|null, level:string, status:string, neededAvg:number|null, message:string}}
   */
  function gradeStep(weights, scores, passLine) {
    var pass = passLine === undefined ? PASS_LINE : passLine;
    var list = items(weights, scores);
    var error = GradeCore.validateGrades(list, pass);
    if (error) return { error: error, level: 'invalid', status: null, neededAvg: null, message: error };
    var risk = RiskCore.assessRisk(list, pass, THRESHOLDS);
    var req = GradeCore.requiredScore(list, pass);
    return {
      error: null,
      level: risk.level,
      status: req.status,
      neededAvg: req.neededAvg === undefined ? null : req.neededAvg,
      message: risk.message
    };
  }

  /**
   * 角色 B：目標分數下的三種方案比較。
   * @returns {{error?:string, results?:Array<object>, easiest?:string[]}}
   */
  function compareSchemes(target) {
    var r = TargetCore.compareSchemes(SCHEMES.map(function (s) {
      return { name: s.name, items: items(s.weights, SCHEME_SCORES) };
    }), target);
    if (r.error) return { error: r.error };
    return { results: r.results, easiest: TargetCore.easiestSchemes(r.results) };
  }

  /**
   * 角色 C：每學期學分與上限狀態。
   * status：none（沒有課）、over（超過上限）、ok（正常）
   */
  function planTerms(courses, limit) {
    return TERMS.map(function (term) {
      var list = (courses || []).filter(function (c) { return c.term === term; });
      var credits = list.reduce(function (sum, c) { return sum + Number(c.credits || 0); }, 0);
      var status = 'none';
      if (list.length > 0) status = limit !== null && credits > limit ? 'over' : 'ok';
      return { term: term, credits: credits, count: list.length, limit: limit, status: status };
    });
  }

  /**
   * 影片中要對照的數字（供測試使用，也是影片旁白所引用的值）。
   */
  function figures() {
    var a1 = gradeStep(DEMO_WEIGHTS, [60, '', 100]);
    var a2 = gradeStep(DEMO_WEIGHTS, [20, '', 100]);
    var a3 = gradeStep(DEMO_WEIGHTS, [20, '', 0]);
    var b = compareSchemes(90);
    return {
      A: {
        finalNeeded: a1.neededAvg,
        finalLevel: a1.level,
        watchNeeded: a2.neededAvg,
        watchLevel: a2.level,
        dangerNeeded: a3.neededAvg,
        dangerLevel: a3.level
      },
      B: {
        results: b.results,
        easiest: b.easiest
      },
      credits: CreditCore.summarizeCredits(CREDIT_EXAMPLE),
      creditsNoGeneralEd: CreditCore.summarizeCredits(CREDIT_EXAMPLE.slice(0, 2))
    };
  }

  var api = {
    PASS_LINE: PASS_LINE,
    THRESHOLDS: THRESHOLDS,
    ITEM_NAMES: ITEM_NAMES,
    DEMO_WEIGHTS: DEMO_WEIGHTS,
    SCHEMES: SCHEMES,
    SCHEME_SCORES: SCHEME_SCORES,
    EXAMPLE_DEPT: EXAMPLE_DEPT,
    EXAMPLE_COLLEGE: EXAMPLE_COLLEGE,
    EXAMPLE_COURSES: EXAMPLE_COURSES,
    CREDIT_EXAMPLE: CREDIT_EXAMPLE,
    CATEGORY_COURSES: CATEGORY_COURSES,
    TERMS: TERMS,
    PLAN_COURSES: PLAN_COURSES,
    items: items,
    gradeStep: gradeStep,
    compareSchemes: compareSchemes,
    planTerms: planTerms,
    figures: figures
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DemoCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
