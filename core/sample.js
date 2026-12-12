/*
 * 範例資料（純邏輯，不含 DOM）
 * 「載入範例」按下後，產生一整組可直接查看的資料：已選課程（含學期）、每門課的成績、
 * 目標方案與設定（學分上下限、類別目標、畢業學分、GPA 門檻等全部設定）。
 * 三個範例對應規劃.md 的三種角色（A 快要被當、B 要拿書卷獎、C 成績中位數）。
 * 入學學年依目前日期推算，讓範例維持二年級（一、二上已修，二上進行中）。
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 */
(function (root) {
  'use strict';

  var SC = (typeof module !== 'undefined' && module.exports)
    ? require('./student.js')
    : root.StudentCore;

  /** 範例年級：二年級，入學學年由目前日期推算 */
  var EXAMPLE_GRADE = '2';

  /**
   * 建立一門課的範例資料。
   * @param {string} name 課名
   * @param {string} category 必修／選修／通識
   * @param {number} credits 學分
   * @param {string} term 學期 key（年級-學期，例如 1-1 為一上）
   * @param {Array<string>} sc [期中, 期末, 出席]；留空字串表示尚未考
   * @param {object} [opt] domains：通識領域代碼；key：開課快照的 lookupKey（只有快照中有的課才填）
   */
  function C(name, category, credits, term, sc, opt) {
    var o = opt || {};
    var gen = category === '通識';
    var course = {
      name: name,
      category: category,
      credits: credits,
      term: term,
      grade: term.split('-')[0],
      generalEd: gen,
      required: (gen || category === '必修') ? '必' : '選',
      domainCodes: o.domains || [],
      grades: {
        passLine: 60,
        items: [
          { name: '期中考', weight: 30, score: sc[0] },
          { name: '期末考', weight: 60, score: sc[1] },
          { name: '出席', weight: 10, score: sc[2] }
        ]
      }
    };
    if (o.key) course.lookupKey = o.key;
    return course;
  }

  /** 目標頁資料：權重一組、三個方案各自的已知分數（期中）；期末留空，讓方案比較算出需要的分數 */
  function targetOf(target, mid) {
    return {
      target: target,
      schemeNames: ['方案 A', '方案 B', '方案 C'],
      items: [
        { name: '期中考', weight: 30, scores: [mid, mid, mid] },
        { name: '期末考', weight: 60, scores: ['', '', ''] },
        { name: '出席', weight: 10, scores: ['100', '100', '100'] }
      ]
    };
  }

  /** 風險頁的成績（全域）：及格線與三個項目 */
  function gradesOf(mid) {
    return {
      passLine: 60,
      items: [
        { name: '期中考', weight: 30, score: mid },
        { name: '期末考', weight: 60, score: '' },
        { name: '出席', weight: 10, score: '100' }
      ]
    };
  }

  /**
   * 三種角色的範例資料。
   * 規則：每個有課的學期，學分都落在該年級的下限（1–3 年級 12、4 年級 9）與上限（25）之間。
   * 通識領域：每位角色都有通識課，領域代碼與 core/general-ed.js 的學門代碼一致（A01…A18）。
   *
   *   A 快要被當：一上、一下、二上（進行中）各 12–13 學分；成績偏低，期中與期末多數低於 60；
   *     通識只完成哲學、中文與大學學習，外語、通識核心與社會、科學領域尚未達標。
   *   B 要拿書卷獎：一上、一下已完成、二上進行中；成績高，通識大致達標，通識核心與基本知能仍有缺口。
   *   C 成績中位數：一上、一下已完成（各 12 學分），成績在 60–70 分之間，二上尚未規劃。
   *   D 極端範例：提醒全部出現的示範。學期學分仍在範圍內，提醒來自：沒有任何選修學分、
   *     有一門課（英文（三））尚未排入學期。這兩種提醒是學生實際可能遇到的情況。
   */
  var PERSONAS = {
    "A": {
      "label": "快要被當的大學生",
      "courses": [
        C('微積分', '必修', 3, '1-1', ['35', '58', '100'], { key: 'TEIXB|S0325|微積分' }),
        C('哲學概論', '通識', 2, '1-1', ['75', '72', '100'], { domains: ['A11'], key: 'TNUVB|T0100|哲學概論' }),
        C('程式語言(一)', '必修', 4, '1-1', ['50', '55', '100'], { key: 'TEIXB|E3635|程式語言(一)' }),
        C('計算機實驗', '必修', 1, '1-1', ['70', '65', '100'], { key: 'TEIXB|E3996|計算機實驗' }),
        C('英文（一）', '通識', 2, '1-1', ['60', '60', '100'], { domains: ['A06'], key: 'TGAEB|T0466|英文（一）' }),
        C('計算機概論', '必修', 3, '1-2', ['58', '52', '100'], { key: 'TEIXB|E1173|計算機概論' }),
        C('程式語言(二)', '必修', 4, '1-2', ['60', '55', '100'], { key: 'TEIXB|E3636|程式語言(二)' }),
        C('工程數學', '選修', 3, '1-2', ['45', '50', '100'], { key: 'TEIXB|E0034|工程數學' }),
        C('英文（二）', '通識', 2, '1-2', ['70', '66', '100'], { domains: ['A06'] }),
        C('大學學習', '通識', 1, '1-2', ['100', '100', '100'], { domains: ['A18'] }),
        C('資料結構', '必修', 3, '2-1', ['40', '', ''], { key: 'TEIXB|E0650|資料結構' }),
        C('離散數學', '必修', 3, '2-1', ['55', '', ''], { key: 'TEIXB|S0487|離散數學' }),
        C('作業系統', '必修', 3, '2-1', ['48', '', ''], { key: 'TEIXB|E0175|作業系統' }),
        C('社團學習與實作', '通識', 1, '2-1', ['80', '', ''], { domains: ['A15'] }),
        C('中國語文能力表達', '通識', 2, '2-1', ['65', '', ''], { domains: ['A04'] })
      ],
      "grades": gradesOf('20'),
      "target": targetOf(60, '20'),
      "gpaThreshold": 2
    },
    "B": {
      "label": "要拿書卷獎的大學生",
      "courses": [
        C('微積分', '必修', 3, '1-1', ['92', '88', '100'], { key: 'TEIXB|S0325|微積分' }),
        C('程式語言(一)', '必修', 4, '1-1', ['90', '85', '100'], { key: 'TEIXB|E3635|程式語言(一)' }),
        C('計算機實驗', '必修', 1, '1-1', ['95', '90', '100'], { key: 'TEIXB|E3996|計算機實驗' }),
        C('哲學概論', '通識', 2, '1-1', ['85', '80', '100'], { domains: ['A11'], key: 'TNUVB|T0100|哲學概論' }),
        C('英文（一）', '通識', 2, '1-1', ['84', '78', '100'], { domains: ['A06'], key: 'TGAEB|T0466|英文（一）' }),
        C('計算機概論', '必修', 3, '1-2', ['88', '84', '100'], { key: 'TEIXB|E1173|計算機概論' }),
        C('程式語言(二)', '必修', 4, '1-2', ['90', '92', '100'], { key: 'TEIXB|E3636|程式語言(二)' }),
        C('工程數學', '選修', 3, '1-2', ['86', '80', '100'], { key: 'TEIXB|E0034|工程數學' }),
        C('英文（二）', '通識', 2, '1-2', ['88', '82', '100'], { domains: ['A06'] }),
        C('人工智慧導論', '通識', 1, '1-2', ['95', '90', '100'], { domains: ['A16'] }),
        C('大學學習', '通識', 1, '1-2', ['100', '100', '100'], { domains: ['A18'] }),
        C('社團學習與實作', '通識', 1, '1-2', ['100', '100', '100'], { domains: ['A15'] }),
        C('中國語文能力表達', '通識', 2, '1-2', ['84', '80', '100'], { domains: ['A04'] }),
        C('探索永續', '通識', 1, '1-2', ['92', '88', '100'], { domains: ['A17'] }),
        C('資料結構', '必修', 3, '2-1', ['80', '', ''], { key: 'TEIXB|E0650|資料結構' }),
        C('離散數學', '必修', 3, '2-1', ['78', '', ''], { key: 'TEIXB|S0487|離散數學' }),
        C('統計學習', '必修', 2, '2-1', ['82', '', ''], { key: 'TEIXB|S0951|統計學習' }),
        C('作業系統', '必修', 3, '2-1', ['76', '', ''], { key: 'TEIXB|E0175|作業系統' }),
        C('社會分析', '通識', 2, '2-1', ['88', '', ''], { domains: ['A12'] }),
        C('自然科學導論', '通識', 2, '2-1', ['86', '', ''], { domains: ['A10'] })
      ],
      "grades": gradesOf('80'),
      "target": targetOf(90, '80'),
      "gpaThreshold": 3.5
    },
    "C": {
      "label": "成績中位數的大學生",
      "courses": [
        C('微積分', '必修', 3, '1-1', ['65', '70', '100'], { key: 'TEIXB|S0325|微積分' }),
        C('程式語言(一)', '必修', 4, '1-1', ['60', '62', '100'], { key: 'TEIXB|E3635|程式語言(一)' }),
        C('計算機實驗', '必修', 1, '1-1', ['70', '68', '100'], { key: 'TEIXB|E3996|計算機實驗' }),
        C('哲學概論', '通識', 2, '1-1', ['72', '66', '100'], { domains: ['A11'], key: 'TNUVB|T0100|哲學概論' }),
        C('英文（一）', '通識', 2, '1-1', ['66', '60', '100'], { domains: ['A06'], key: 'TGAEB|T0466|英文（一）' }),
        C('計算機概論', '必修', 3, '1-2', ['58', '60', '100'], { key: 'TEIXB|E1173|計算機概論' }),
        C('程式語言(二)', '必修', 4, '1-2', ['62', '60', '100'], { key: 'TEIXB|E3636|程式語言(二)' }),
        C('工程數學', '選修', 3, '1-2', ['70', '64', '100'], { key: 'TEIXB|E0034|工程數學' }),
        C('大學學習', '通識', 1, '1-2', ['100', '100', '100'], { domains: ['A18'] }),
        C('社團學習與實作', '通識', 1, '1-2', ['100', '100', '100'], { domains: ['A15'] })
      ],
      "grades": gradesOf('60'),
      "target": targetOf(70, '60'),
      "gpaThreshold": 2.5
    },
    "D": {
      "label": "極端範例的大學生",
      "courses": [
        C('微積分', '必修', 3, '1-1', ['70', '62', '100'], { key: 'TEIXB|S0325|微積分' }),
        C('程式語言(一)', '必修', 4, '1-1', ['66', '64', '100'], { key: 'TEIXB|E3635|程式語言(一)' }),
        C('計算機實驗', '必修', 1, '1-1', ['80', '75', '100'], { key: 'TEIXB|E3996|計算機實驗' }),
        C('哲學概論', '通識', 2, '1-1', ['78', '70', '100'], { domains: ['A11'], key: 'TNUVB|T0100|哲學概論' }),
        C('英文（一）', '通識', 2, '1-1', ['72', '68', '100'], { domains: ['A06'], key: 'TGAEB|T0466|英文（一）' }),
        C('計算機概論', '必修', 3, '1-2', ['55', '50', '100'], { key: 'TEIXB|E1173|計算機概論' }),
        C('程式語言(二)', '必修', 4, '1-2', ['60', '58', '100'], { key: 'TEIXB|E3636|程式語言(二)' }),
        C('英文（二）', '通識', 2, '1-2', ['65', '60', '100'], { domains: ['A06'] }),
        C('大學學習', '通識', 1, '1-2', ['100', '100', '100'], { domains: ['A18'] }),
        C('社團學習與實作', '通識', 1, '1-2', ['100', '100', '100'], { domains: ['A15'] }),
        C('中國語文能力表達', '通識', 2, '1-2', ['70', '66', '100'], { domains: ['A04'] }),
        C('資料結構', '必修', 3, '2-1', ['40', '', ''], { key: 'TEIXB|E0650|資料結構' }),
        C('離散數學', '必修', 3, '2-1', ['50', '', ''], { key: 'TEIXB|S0487|離散數學' }),
        C('作業系統', '必修', 3, '2-1', ['45', '', ''], { key: 'TEIXB|E0175|作業系統' }),
        C('統計學習', '必修', 2, '2-1', ['60', '', ''], { key: 'TEIXB|S0951|統計學習' }),
        C('人工智慧導論', '通識', 1, '2-1', ['80', '', ''], { domains: ['A16'] }),
        C('英文（三）', '通識', 2, '', ['', '', ''], { domains: ['A06'] })
      ],
      "grades": gradesOf('50'),
      "target": targetOf(60, '50'),
      "gpaThreshold": 2.2
    }
  };

  /** 範例入學學年：讓範例維持二年級（目前學年 − 1） */
  function exampleEnrollYear(date) {
    return SC.academicYearOf(date) - (Number(EXAMPLE_GRADE) - 1);
  }

  /**
   * 建立範例資料（深拷貝，避免改到範例本身）。
   * settings 會一次填好所有設定項目（對應「設定」頁）：入學學年、畢業學分、每學期上下限、
   * 類別學分目標、外語計入通識、風險門檻、GPA 門檻與等第對照表（使用預設）。
   * @param {'A'|'B'|'C'} persona 角色
   * @param {Date} [date] 推算入學學年用的日期，預設今天
   * @returns {{error?:string, courses?:Array<object>, grades?:object, target?:object, settings?:object}}
   */
  function buildExample(persona, date) {
    var p = PERSONAS[persona];
    if (!p) return { error: '未知的範例角色：' + persona };
    var copy = JSON.parse(JSON.stringify(p));
    return {
      courses: copy.courses,
      grades: copy.grades,
      target: copy.target,
      settings: {
        profileGrade: EXAMPLE_GRADE,
        enrollYear: exampleEnrollYear(date || new Date()),
        onboarded: true,
        gradCredits: SC.DEFAULT_GRAD_CREDITS,
        semesterLimits: SC.defaultSemesterLimits(),
        semesterMins: SC.defaultSemesterMins(),
        categoryTargets: { '必修': 70, '選修': 34, '通識': 24 },
        countForeignLanguageAsGeneralEd: true,
        riskWatch: 70,
        riskDanger: 85,
        gpaThreshold: copy.gpaThreshold,
        gpaScale: null
      }
    };
  }

  var api = {
    EXAMPLE_GRADE: EXAMPLE_GRADE,
    PERSONAS: PERSONAS,
    buildExample: buildExample
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SampleCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
