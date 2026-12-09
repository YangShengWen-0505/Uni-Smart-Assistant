/*
 * 範例資料（純邏輯，不含 DOM）
 * 「載入範例 A／B／C」按下後，用離線快照產生一整組可直接查看的資料：
 * 系所與年級、已選課程（含學期）、每門課的成績（v1.26）、成績頁的單科成績、目標方案與學分設定。
 * 三個範例對應規劃.md 的三種角色。課程數、學分、學期上限與成績都不同，
 * 讓學分總覽、學期規劃、各科成績與各角色的功能都看得出差異。
 * 課程一律取自快照中的真實開課班，因此必選修與學分都與查詢結果一致。
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 */
(function (root) {
  'use strict';

  var LK = (typeof module !== 'undefined' && module.exports)
    ? require('./lookup.js')
    : root.LookupCore;
  var CT = (typeof module !== 'undefined' && module.exports)
    ? require('./catalog.js')
    : root.CatalogCore;
  var SC = (typeof module !== 'undefined' && module.exports)
    ? require('./student.js')
    : root.StudentCore;

  /** 範例系所：資工系（日），代碼 TEIXB（教務系統的系所代碼） */
  var EXAMPLE_DEPT_CODE = 'TEIXB';
  var EXAMPLE_GRADE = '2';

  /** 範例的入學學年：讓範例維持二年級（目前學年 − 1），與範例課程的學期對齊 */
  function exampleEnrollYear() {
    return SC.academicYearOf(new Date()) - (Number(EXAMPLE_GRADE) - 1);
  }

  /**
   * 三種角色的範例（對應規劃.md 的角色 A、B、C）。
   * courses 內每門課的 term 為學期 key（與 core/planner.js 相同：年級-學期，例如 1-1 為一上）。
   * general 為 true 表示通識課，依快照中的通識領域班次取得。
   * g 為該課的成績 [期中, 期末, 出席]（v1.26）：三項都有分數的課視為已完成，可算等第與 GPA；空字串代表尚未考。
   *   A 快要被當：修課少（3 門、8 學分），一上、一下都低於年級下限；期中考偏低，只有一門通識已完成。
   *   B 要拿書卷獎：修滿三學期（12 門、33 學分），一上、一下已完成、二上進行中；成績高，GPA 高。
   *   C 成績中位數：一上 10 學分超過學期上限 8，一下只修 3 學分；一上已完成、成績中等。
   * 學期上限為示範值（學校規定尚待確認，Q-01）。
   */
  var PERSONAS = {
    A: {
      label: '快要被當的大學生',
      midterm: '20', final: '', attendance: '100', target: 60, semesterLimit: 20,
      courses: [
        { name: '微積分', term: '1-1', g: ['35', '', '100'] },
        { name: '哲學概論', term: '1-1', general: true, g: ['75', '72', '100'] },
        { name: '計算機概論', term: '1-2', g: ['50', '', '100'] }
      ]
    },
    B: {
      label: '要拿書卷獎的大學生',
      midterm: '80', final: '', attendance: '100', target: 90, semesterLimit: 20,
      courses: [
        { name: '微積分', term: '1-1', g: ['92', '88', '100'] },
        { name: '程式語言(一)', term: '1-1', g: ['90', '85', '100'] },
        { name: '計算機實驗', term: '1-1', g: ['95', '90', '100'] },
        { name: '哲學概論', term: '1-1', general: true, g: ['85', '80', '100'] },
        { name: '計算機概論', term: '1-2', g: ['88', '84', '100'] },
        { name: '程式語言(二)', term: '1-2', g: ['90', '92', '100'] },
        { name: '工程數學', term: '1-2', g: ['86', '80', '100'] },
        { name: '英文（一）', term: '1-2', general: true, g: ['84', '78', '100'] },
        { name: '資料結構', term: '2-1', g: ['80', '', '100'] },
        { name: '離散數學', term: '2-1', g: ['78', '', '100'] },
        { name: '統計學習', term: '2-1', g: ['82', '', '100'] },
        { name: '作業系統', term: '2-1', g: ['76', '', '100'] }
      ]
    },
    C: {
      label: '成績中位數的大學生',
      midterm: '60', final: '', attendance: '100', target: 70, semesterLimit: 8,
      courses: [
        { name: '微積分', term: '1-1', g: ['65', '70', '100'] },
        { name: '程式語言(一)', term: '1-1', g: ['60', '62', '100'] },
        { name: '計算機實驗', term: '1-1', g: ['70', '68', '100'] },
        { name: '哲學概論', term: '1-1', general: true, g: ['72', '66', '100'] },
        { name: '計算機概論', term: '1-2', g: ['58', '', '100'] }
      ]
    }
  };

  /** 範例成績：依角色的期中、出席分數；期末尚未考 */
  function exampleGrades(p) {
    return {
      passLine: 60,
      items: [
        { name: '期中考', weight: 30, score: p.midterm },
        { name: '期末考', weight: 60, score: p.final },
        { name: '出席', weight: 10, score: p.attendance }
      ]
    };
  }

  /** 每門課的成績（v1.26）：與 core/courseGrades.js 的項目相同（期中 30、期末 60、出席 10） */
  function courseGrades(g) {
    return {
      passLine: 60,
      items: [
        { name: '期中考', weight: 30, score: g[0] },
        { name: '期末考', weight: 60, score: g[1] },
        { name: '出席', weight: 10, score: g[2] }
      ]
    };
  }

  /**
   * 範例目標：角色的目標分數，三種權重方案。
   * 已取得分數與成績頁相同（期中、出席），讓同一組範例在各頁的數字一致。
   */
  function exampleTarget(p) {
    // 權重一組（與成績頁的預設一致）；範例的已知分數三個方案相同，期末留空為要計算的項目
    return {
      target: p.target,
      schemeNames: ['方案 A', '方案 B', '方案 C'],
      items: [
        { name: '期中考', weight: 30, scores: [p.midterm, p.midterm, p.midterm] },
        { name: '期末考', weight: 60, scores: ['', '', ''] },
        { name: '出席', weight: 10, scores: [p.attendance, p.attendance, p.attendance] }
      ]
    };
  }

  /** 每個學期使用同一個上限（示範用；學校規定尚待確認） */
  function limitsFor(value) {
    var out = {};
    ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '4-1', '4-2'].forEach(function (k) { out[k] = value; });
    return out;
  }

  /**
   * 依快照與角色建立範例資料。
   * @param {object} catalog 離線快照（data/catalog.json 的內容）
   * @param {'A'|'B'|'C'} persona 角色
   * @returns {{error?:string, courses?:Array<object>, grades?:object, target?:object, settings?:object}}
   */
  function buildExample(catalog, persona) {
    var p = PERSONAS[persona];
    if (!p) return { error: '未知的範例角色：' + persona };
    if (!catalog || !catalog.sections) return { error: '沒有離線快照，無法載入範例。' };

    var sections = catalog.sections;
    var anchor = sections.filter(function (s) { return s.deptCode === EXAMPLE_DEPT_CODE; })[0];
    if (!anchor) return { error: '快照中找不到範例系所（' + EXAMPLE_DEPT_CODE + '）。' };

    var courses = [];
    for (var i = 0; i < p.courses.length; i++) {
      var ex = p.courses[i];
      var section = sections.filter(function (s) {
        return s.name === ex.name && (ex.general ? !!s.generalEd : s.deptCode === EXAMPLE_DEPT_CODE);
      })[0];
      if (!section) return { error: '快照中找不到範例課程「' + ex.name + '」。' };

      var byGrade = CT.gradeRequirements(catalog, section.deptCode, section.courseCode, section.name, section.term);
      var built = LK.buildCourseFromSection(section, byGrade);
      if (built.error) return { error: built.error };
      built.course.term = ex.term;
      built.course.grades = courseGrades(ex.g);
      courses.push(built.course);
    }

    return {
      courses: courses,
      grades: exampleGrades(p),
      target: exampleTarget(p),
      settings: {
        profileCollege: anchor.collegeCode,
        profileDept: EXAMPLE_DEPT_CODE,
        profileGrade: EXAMPLE_GRADE,
        enrollYear: exampleEnrollYear(),
        onboarded: true,
        gradCredits: 128,
        semesterLimits: limitsFor(p.semesterLimit)
      }
    };
  }

  var api = {
    EXAMPLE_DEPT_CODE: EXAMPLE_DEPT_CODE,
    PERSONAS: PERSONAS,
    buildExample: buildExample
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SampleCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
