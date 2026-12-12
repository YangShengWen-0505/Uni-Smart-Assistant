/*
 * 範例資料（純邏輯，不含 DOM）
 * 「載入範例」按下後，產生一整組可直接查看的資料：已選課程（含學期）、每門課的成績、
 * 目標方案與設定（學分上下限、類別目標、畢業學分、GPA 門檻等全部設定）。
 * 四個範例的時間基準相同：都是二年級、目前在大二上（2-1），一年級兩學期已修完，大二上的課是目前在修的課。
 * 由上到下從最差到最好（側欄順序：D、A、C、B），總學分、課程數、通識、基本知能、通識核心、成績與提醒數都依此遞增：
 *   D 極端範例：37 學分、成績很低，提醒最多（沒有選修、通識在兩個學門超過每學門至多兩科四學分）。
 *   A 快要被當：40 學分、成績偏低，沒有選修（一則提醒）。
 *   C 成績中位數：44 學分、成績中等，各類別都有，沒有提醒。
 *   B 要拿書卷獎：54 學分、成績高、通識最完整，沒有提醒。
 * 必修學分不作為排序依據（必修由課程規定決定，D 因為每學期至少 12 學分而必修較多）。
 * 學期規則：每個有課的學期，學分都落在該年級的下限（1–3 年級 12、4 年級 9）與上限（25）之間，
 * 學校不會讓學生違反這個範圍，所以範例不示範違規。
 * 入學學年依目前日期推算，讓範例維持二年級。
 * 課程名稱與學分為示範用資料（開課快照已不在 repo），只有快照中有的課才帶 lookupKey。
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
   * 四種角色的範例資料（由上到下從最差到最好）。
   *   D 極端範例：一上 12 學分（下限）、只有必修與通識、沒有選修；
   *     三門 A11（哲學與宗教）與兩門 A02（文學經典）的通識超過「每學門至多兩科四學分」。
   *   A 快要被當：一上 12、一下 13 學分，沒有選修；成績偏低（期中、期末多在 50–60 分）。
   *   C 成績中位數：三學期共 38 學分，各類別都有；成績 60–75 分。
   *   B 要拿書卷獎：三學期共 45 學分，成績 80–95 分，通識涵蓋最完整。
   */
  var PERSONAS = {
    "D": {
      "label": "極端範例的大學生",
      "courses": [
        C('微積分', '必修', 3, '1-1', ['30', '35', '100'], { key: 'TEIXB|S0325|微積分' }),
        C('計算機實驗', '必修', 1, '1-1', ['40', '50', '100'], { key: 'TEIXB|E3996|計算機實驗' }),
        C('計算機概論', '必修', 3, '1-1', ['35', '40', '100'], { key: 'TEIXB|E1173|計算機概論' }),
        C('哲學入門', '通識', 1, '1-1', ['45', '40', '100'], { domains: ['A11'] }),
        C('宗教與人生', '通識', 1, '1-1', ['40', '42', '100'], { domains: ['A11'] }),
        C('倫理工作坊', '通識', 1, '1-1', ['38', '35', '100'], { domains: ['A11'] }),
        C('文學經典導讀', '通識', 1, '1-1', ['45', '40', '100'], { domains: ['A02'] }),
        C('現代小說', '通識', 1, '1-1', ['50', '48', '100'], { domains: ['A02'] }),
        C('詩歌賞析', '通識', 1, '1-1', ['42', '38', '100'], { domains: ['A02'] }),
        C('程式語言(一)', '必修', 4, '1-2', ['40', '42', '100'], { key: 'TEIXB|E3635|程式語言(一)' }),
        C('程式語言(二)', '必修', 4, '1-2', ['38', '40', '100'], { key: 'TEIXB|E3636|程式語言(二)' }),
        C('資料結構', '必修', 4, '1-2', ['35', '38', '100'], { key: 'TEIXB|E0650|資料結構' }),
        C('離散數學', '必修', 3, '2-1', ['40', '', ''], { key: 'TEIXB|S0487|離散數學' }),
        C('作業系統', '必修', 3, '2-1', ['42', '', ''], { key: 'TEIXB|E0175|作業系統' }),
        C('統計學習', '必修', 2, '2-1', ['38', '', ''], { key: 'TEIXB|S0951|統計學習' }),
        C('數位邏輯', '必修', 4, '2-1', ['45', '', ''], {})
      ],
      "grades": gradesOf('15'),
      "target": targetOf(60, '15'),
      "gpaThreshold": 2
    },
    "A": {
      "label": "快要被當的大學生",
      "courses": [
        C('微積分', '必修', 3, '1-1', ['35', '58', '100'], { key: 'TEIXB|S0325|微積分' }),
        C('程式語言(一)', '必修', 4, '1-1', ['50', '55', '100'], { key: 'TEIXB|E3635|程式語言(一)' }),
        C('計算機實驗', '必修', 1, '1-1', ['70', '65', '100'], { key: 'TEIXB|E3996|計算機實驗' }),
        C('哲學概論', '通識', 2, '1-1', ['75', '72', '100'], { domains: ['A11'], key: 'TNUVB|T0100|哲學概論' }),
        C('英文（一）', '通識', 2, '1-1', ['60', '60', '100'], { domains: ['A06'], key: 'TGAEB|T0466|英文（一）' }),
        C('計算機概論', '必修', 3, '1-2', ['58', '52', '100'], { key: 'TEIXB|E1173|計算機概論' }),
        C('程式語言(二)', '必修', 4, '1-2', ['60', '55', '100'], { key: 'TEIXB|E3636|程式語言(二)' }),
        C('大學學習', '通識', 1, '1-2', ['100', '100', '100'], { domains: ['A18'] }),
        C('社團學習與實作', '通識', 1, '1-2', ['100', '100', '100'], { domains: ['A15'] }),
        C('文學經典導讀', '通識', 2, '1-2', ['55', '50', '100'], { domains: ['A02'] }),
        C('歷史與文化', '通識', 2, '1-2', ['58', '54', '100'], { domains: ['A05'] }),
        C('全球視野', '通識', 2, '1-2', ['52', '48', '100'], { domains: ['A09'] }),
        C('資料結構', '必修', 3, '2-1', ['40', '', ''], { key: 'TEIXB|E0650|資料結構' }),
        C('離散數學', '必修', 3, '2-1', ['55', '', ''], { key: 'TEIXB|S0487|離散數學' }),
        C('統計學習', '必修', 2, '2-1', ['48', '', ''], { key: 'TEIXB|S0951|統計學習' }),
        C('作業系統', '必修', 3, '2-1', ['50', '', ''], { key: 'TEIXB|E0175|作業系統' }),
        C('英文（二）', '通識', 2, '2-1', ['60', '', ''], { domains: ['A06'] })
      ],
      "grades": gradesOf('20'),
      "target": targetOf(60, '20'),
      "gpaThreshold": 2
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
        C('英文（二）', '通識', 2, '1-2', ['68', '64', '100'], { domains: ['A06'] }),
        C('中國語文能力表達', '通識', 2, '1-2', ['72', '66', '100'], { domains: ['A04'] }),
        C('大學學習', '通識', 1, '1-2', ['100', '100', '100'], { domains: ['A18'] }),
        C('社團學習與實作', '通識', 1, '1-2', ['100', '100', '100'], { domains: ['A15'] }),
        C('資料結構', '必修', 3, '2-1', ['70', '', ''], { key: 'TEIXB|E0650|資料結構' }),
        C('離散數學', '必修', 3, '2-1', ['68', '', ''], { key: 'TEIXB|S0487|離散數學' }),
        C('作業系統', '必修', 3, '2-1', ['66', '', ''], { key: 'TEIXB|E0175|作業系統' }),
        C('社會分析', '通識', 2, '2-1', ['74', '', ''], { domains: ['A12'] }),
        C('自然科學導論', '通識', 2, '2-1', ['71', '', ''], { domains: ['A10'] }),
        C('人工智慧導論', '通識', 1, '2-1', ['75', '', ''], { domains: ['A16'] }),
        C('歷史與文化', '通識', 2, '2-1', ['70', '', ''], { domains: ['A05'] })
      ],
      "grades": gradesOf('60'),
      "target": targetOf(70, '60'),
      "gpaThreshold": 2.5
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
        C('自然科學導論', '通識', 2, '2-1', ['86', '', ''], { domains: ['A10'] }),
        C('英文（三）', '通識', 2, '2-1', ['88', '', ''], { domains: ['A06'] }),
        C('英文（四）', '通識', 2, '2-1', ['84', '', ''], { domains: ['A06'] }),
        C('歷史與文化', '通識', 2, '2-1', ['90', '', ''], { domains: ['A05'] }),
        C('機器學習', '選修', 3, '2-1', ['86', '', ''], {})
      ],
      "grades": gradesOf('80'),
      "target": targetOf(90, '80'),
      "gpaThreshold": 3.5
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
   * @param {'A'|'B'|'C'|'D'} persona 角色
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
