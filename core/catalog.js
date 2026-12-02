/*
 * 離線課程快照的查詢（純邏輯，不含 DOM、不含網路）
 * 對應規劃.md 的 US-007（離線版）：快照（data/catalog.json）內嵌在 HTML 後，課名與通識查詢都在本機完成。
 * 回傳格式與 API（/api/courses/search、/api/general-ed/search）相同，前端可以共用同一套顯示邏輯。
 */
(function (root) {
  'use strict';

  var StudentCore;
  if (typeof module !== 'undefined' && module.exports) {
    StudentCore = require('./student.js');
  } else {
    StudentCore = root.StudentCore;
  }

  var LIMIT = 500;

  /** 快照中的一筆記錄 → 前端使用的開課班格式（與 parser 的輸出相同欄位） */
  function toSection(rec, domainLabels) {
    var domains = (rec.domains || []).map(function (code) {
      return { code: code, label: domainLabels[code] || code };
    });
    return {
      term: rec.term || null,
      dept: rec.dept,
      deptCode: rec.deptCode,
      collegeCode: rec.collegeCode || null,
      collegeName: rec.collegeName || null,
      common: !!rec.common,
      grade: rec.grade || null,
      offeringId: rec.id,
      courseCode: rec.courseCode,
      section: rec.section,
      required: rec.required,
      credits: rec.credits,
      name: rec.name,
      remark: rec.remark || '',
      capacity: rec.capacity,
      teacher: rec.teacher,
      schedule: rec.schedule,
      subSessions: [],
      generalEd: !!rec.generalEd,
      domains: domains
    };
  }

  function labelMap(catalog) {
    var map = {};
    (catalog.domains || []).forEach(function (d) { map[d.code] = d.label; });
    return map;
  }

  function respond(catalog, matches) {
    var truncated = matches.length > LIMIT;
    var labels = labelMap(catalog);
    return {
      total: matches.length,
      truncated: truncated,
      sections: matches.slice(0, LIMIT).map(function (r) { return toSection(r, labels); }),
      fetchedAt: catalog.generatedAt,
      cached: false
    };
  }

  /**
   * @param {object} catalog data/catalog.json 的內容
   * @param {'name'|'domain'} kind 課名查詢或通識領域查詢
   * @param {string} arg 課名，或領域代碼（A02…）／'all'
   */
  function search(catalog, kind, arg, term) {
    if (!catalog || !Array.isArray(catalog.sections)) throw new Error('找不到課程快照');
    var t = term || catalog.currentTerm;
    var sections = catalog.sections.filter(function (r) { return r.term === t; });
    if (kind === 'name') {
      var q = String(arg || '').trim();
      if (!q) return respond(catalog, []);
      return respond(catalog, sections.filter(function (r) { return r.name.indexOf(q) !== -1; }));
    }
    if (kind === 'domain') {
      var code = String(arg || '').trim();
      return respond(catalog, sections.filter(function (r) {
        return r.generalEd && (code === 'all' || (r.domains || []).indexOf(code) !== -1);
      }));
    }
    throw new Error('未知的查詢種類：' + kind);
  }

  /** 通識領域清單（與 /api/general-ed/domains 相同格式） */
  function domains(catalog) {
    return (catalog && catalog.domains) || [];
  }

  /**
   * 學院清單（v1.3）：先選學院、再選系所。
   * @returns {Array<{code:string, name:string}>}
   */
  function colleges(catalog) {
    return (catalog && catalog.colleges) || [];
  }

  /**
   * 快照包含的學期（v1.4）：[{key:'115-1', label:'115-1（上學期，本學期）'}, ...]，本學期在前
   */
  function terms(catalog) {
    return (catalog && catalog.terms) || [];
  }

  /** 本學期的代碼（必修清單、學分判斷預設使用） */
  function currentTerm(catalog) {
    return (catalog && catalog.currentTerm) || null;
  }

  /**
   * 底下至少有一個大學部系所的學院（v1.12）：設定頁與初次設定的學院選單使用，
   * 避免列出只有研究所的學院（例如精準健康學院）而選了之後系所選單是空的。
   */
  function collegesWithDepts(catalog) {
    return colleges(catalog).filter(function (c) {
      return departmentsIn(catalog, c.code).length > 0;
    });
  }

  /**
   * 研究所（碩士、博士、碩專班及所屬研究所組別）：名稱含「碩」「博」，或系所代碼以 M／D／J 結尾。
   * v1.12：本專案只支援大學部，設定頁與初次設定的系所選單不列出研究所。
   * 代碼規則：M＝碩士、D＝博士、J＝碩專班（例如 TEBXM 機械系碩士班、TZHAM 健管所經營組）。
   */
  function isGraduateDept(name, deptCode) {
    return /碩|博/.test(String(name || '')) || /[MDJ]$/.test(String(deptCode || ''));
  }

  /**
   * 某學院底下的「系所」（v1.3）：不含學院共同科目、不含通識單位、不含研究所（v1.12）。
   * 同一系所的多個代碼（例如日間部、進學班）各自列出。
   * @returns {Array<{code:string, name:string}>} code 為系所代碼（deptCode）
   */
  function departmentsIn(catalog, collegeCode) {
    var map = {};
    ((catalog && catalog.sections) || []).forEach(function (r) {
      if (r.generalEd || r.common || !r.deptCode) return;
      if (r.collegeCode !== collegeCode || map[r.deptCode]) return;
      if (isGraduateDept(r.dept, r.deptCode)) return;
      map[r.deptCode] = { code: r.deptCode, name: r.dept };
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return a.name.localeCompare(b.name, 'zh-Hant'); });
  }

  /**
   * 同一門課（系所＋課號＋課名）在各年級的必選修與學分。
   * 例：機械系「工程數學」1 年級與 2 年級的必選修、學分可能不同。
   * @returns {Object<string, {required:string, credits:number, offeringId:string}>} 以年級（"1"～"4"）為 key
   */
  function gradeRequirements(catalog, deptCode, courseCode, name, term) {
    var out = {};
    var t = term || (catalog && catalog.currentTerm);
    ((catalog && catalog.sections) || []).forEach(function (r) {
      if (r.term !== t) return;
      if (r.deptCode !== deptCode || r.courseCode !== courseCode || r.name !== name) return;
      if (!r.grade || out[r.grade]) return;
      out[r.grade] = { required: r.required, credits: r.credits, offeringId: r.id };
    });
    return out;
  }

  /**
   * 某系所、某年級的「必修清單」（v1.2）：同一門課的多個開課班合併為一筆。
   * @returns {Array<{courseCode:string, name:string, credits:number, sections:number, sample:object}>}
   *   sample 是該課的第一個開課班（格式與查詢結果相同），可直接加入課程清單
   */
  function requiredCoursesFor(catalog, deptCode, grade, term) {
    var map = {};
    var t = term || (catalog && catalog.currentTerm);
    // 延長修業（5、6 年級）沿用四年級的必修清單（v1.9，假設 A-010）
    var g = StudentCore.curriculumGrade(grade);
    ((catalog && catalog.sections) || []).forEach(function (r) {
      if (r.term !== t) return;
      if (r.generalEd || r.required !== '必') return;
      if (r.deptCode !== deptCode || String(r.grade || '') !== g) return;
      var key = r.courseCode + '|' + r.name;
      if (!map[key]) {
        map[key] = {
          courseCode: r.courseCode,
          name: r.name,
          credits: r.credits,
          sections: 0,
          sample: toSection(r, labelMap(catalog))
        };
      }
      map[key].sections += 1;
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return a.name.localeCompare(b.name, 'zh-Hant'); });
  }

  var api = {
    search: search,
    domains: domains,
    colleges: colleges,
    terms: terms,
    currentTerm: currentTerm,
    departmentsIn: departmentsIn,
    isGraduateDept: isGraduateDept,
    collegesWithDepts: collegesWithDepts,
    toSection: toSection,
    gradeRequirements: gradeRequirements,
    requiredCoursesFor: requiredCoursesFor
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CatalogCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
