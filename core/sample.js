/*
 * 範例資料（純邏輯，不含 DOM）
 * 「載入範例 A／B／C」按下後，用離線快照產生一整組可直接查看的資料：
 * 系所與年級、已選課程（含學期）、成績、目標方案與學分設定。
 * 三個範例對應規劃.md 的三種角色。課程數、學分、學期上限與成績都不同，
 * 讓學分總覽、學期規劃與各角色的功能都看得出差異。
 * 課程一律取自快照中的真實開課班，因此課表、必選修與學分都與查詢結果一致。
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

  /** 範例系所：資工系（日），代碼 TEIXB（教務系統的系所代碼） */
  var EXAMPLE_DEPT_CODE = 'TEIXB';
  var EXAMPLE_GRADE = '2';

  /**
   * 三種角色的範例（對應規劃.md 的角色 A、B、C）。
   * courses 內每門課的 term 為學期 key（與 core/planner.js 相同：年級-學期，例如 1-1 為一上）。
   * general 為 true 表示通識課，依快照中的通識領域班次取得。
   *   A 快要被當：修課少（3 門、8 學分），一上、一下都低於年級下限；期中考偏低，期末需要分數進入「注意」等級。
   *   B 要拿書卷獎：修滿三學期（12 門、33 學分），每學期都在下限與上限之間，通識涵蓋兩個領域；期中考表現好，目標分數的計算與方案比較有意義。
   *   C 成績中位數：一上 10 學分超過學期上限 8，一下只修 3 學分；成績穩定。
   * 學期上限為示範值（學校規定尚待確認，Q-01）。
   */
  var PERSONAS = {
    A: {
      label: '快要被當的大學生',
      midterm: '20', final: '', attendance: '100', target: 60, semesterLimit: 20,
      courses: [
        { name: '微積分', term: '1-1' },
        { name: '哲學概論', term: '1-1', general: true },
        { name: '計算機概論', term: '1-2' }
      ]
    },
    B: {
      label: '要拿書卷獎的大學生',
      midterm: '80', final: '', attendance: '100', target: 90, semesterLimit: 20,
      courses: [
        { name: '微積分', term: '1-1' },
        { name: '程式語言(一)', term: '1-1' },
        { name: '計算機實驗', term: '1-1' },
        { name: '哲學概論', term: '1-1', general: true },
        { name: '計算機概論', term: '1-2' },
        { name: '程式語言(二)', term: '1-2' },
        { name: '工程數學', term: '1-2' },
        { name: '英文（一）', term: '1-2', general: true },
        { name: '資料結構', term: '2-1' },
        { name: '離散數學', term: '2-1' },
        { name: '統計學習', term: '2-1' },
        { name: '作業系統', term: '2-1' }
      ]
    },
    C: {
      label: '成績中位數的大學生',
      midterm: '60', final: '', attendance: '100', target: 70, semesterLimit: 8,
      courses: [
        { name: '微積分', term: '1-1' },
        { name: '程式語言(一)', term: '1-1' },
        { name: '計算機實驗', term: '1-1' },
        { name: '哲學概論', term: '1-1', general: true },
        { name: '計算機概論', term: '1-2' }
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

  /**
   * 範例目標：角色的目標分數，三種權重方案。
   * 已取得分數與成績頁相同（期中、出席），讓同一組範例在各頁的數字一致。
   */
  function exampleTarget(p) {
    return {
      target: p.target,
      schemeNames: ['方案 A', '方案 B', '方案 C'],
      items: [
        { name: '期中考', score: p.midterm, weights: [30, 40, 20] },
        { name: '期末考', score: '', weights: [60, 50, 70] },
        { name: '出席', score: p.attendance, weights: [10, 10, 10] }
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
