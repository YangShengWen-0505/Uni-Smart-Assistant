/*
 * 課程查詢結果的整理邏輯（純邏輯，不含 DOM、不含網路）
 * 對應規劃.md 的 US-007b：把查詢結果轉成可加入課程清單的資料
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 *
 * 規則：
 *   - 必選修與學分依「系所」與「年級」而不同（v1.2）：
 *       · 課程的系所不是使用者的系所 → 視為「選修」（外系課程）
 *       · 同一門課在某年級有獨立的必選修與學分（byGrade）時，依該年級判斷
 *       · 否則使用加入當時的必選修與學分
 *   - 「必」→「必修」、「選」→「選修」；其他值不自動猜測，歸為「其他」（V-007-E）
 *   - 學分為空的開課班不可加入（資料不完整）
 *   - 同一門課（系所代碼 + 課號 + 課名）只能加入一次，即使有 A、B 班（V-007-F）
 *   - 通識課程歸為「通識」；外語領域是否計入通識由開關決定（Q-08）
 */
(function (root) {
  'use strict';

  var StudentCore;
  if (typeof module !== 'undefined' && module.exports) {
    StudentCore = require('./student.js');
  } else {
    StudentCore = root.StudentCore;
  }

  var REQUIRED_TO_CATEGORY = { '必': '必修', '選': '選修' };

  /** 外語領域（英文課）的領域代碼（頁面上的「外國語文(含實習課)學門」） */
  var FOREIGN_LANGUAGE_DOMAIN = 'A06';
  /** v1.3：學院共同科目不算系所，下拉選單以此代碼表示「學院共同科目」 */
  var COMMON_UNIT = '__common__';
  var COMMON_LABEL = '學院共同科目（非系所）';

  /** 學期代碼：一至六年級（五、六年級為延長修業，v1.9） */
  var TERM_RE = /^([1-6])-[12]$/;

  function requiredToCategory(required) {
    return Object.prototype.hasOwnProperty.call(REQUIRED_TO_CATEGORY, required)
      ? REQUIRED_TO_CATEGORY[required]
      : '其他';
  }

  /** 同一門課的識別鍵（不含班次，因為 A、B 班是同一門課） */
  function courseKey(section) {
    return [section.deptCode || '', section.courseCode || '', section.name || ''].join('|');
  }

  function isAlreadyAdded(courses, section) {
    var key = courseKey(section);
    return (courses || []).some(function (c) { return c.lookupKey === key; });
  }

  /** 學期代碼（例如 "2-1"）對應的年級（"2"）；沒有學期時回傳 null */
  function gradeOfTerm(term) {
    var m = TERM_RE.exec(term || '');
    return m ? m[1] : null;
  }

  /**
   * 把開課班轉成課程清單的一筆資料。
   * @param {object} section 查詢結果的一筆開課班
   * @param {object} [byGrade] 同一門課在各年級的必選修與學分（來自 gradeRequirements）
   * @returns {{course:object}|{error:string}}
   */
  function buildCourseFromSection(section, byGrade) {
    if (!section || !section.name) return { error: '缺少課名' };
    var credits = section.credits;
    if (typeof credits !== 'number' || !isFinite(credits) || credits < 0) {
      return { error: '「' + section.name + '」缺少學分資料，無法加入' };
    }
    // 通識領域的課程預設歸入「通識」（Q-06）；外語開關由 effectiveCategory 決定
    var category = section.generalEd ? '通識' : requiredToCategory(section.required);
    return {
      course: {
        name: section.name,
        category: category,
        credits: credits,
        lookupKey: courseKey(section),
        offeringId: section.offeringId,
        courseCode: section.courseCode,
        dept: section.dept,
        deptCode: section.deptCode || '',
        grade: section.grade || '',
        source: 'esquery',
        generalEd: !!section.generalEd,
        required: section.required || '',
        schedule: section.schedule || '',
        domainCodes: (section.domains || []).map(function (d) { return d.code; }),
        byGrade: byGrade || {}
      }
    };
  }

  /**
   * 課程在某個年級、某個使用者系所下的「類別」與「學分」。
   * @param {object} course 課程清單中的一筆
   * @param {object} settings 含 countForeignLanguageAsGeneralEd
   * @param {{deptCode?:string}} [ctx] 使用者的系所代碼；沒有提供時不做系所比對
   * @param {string|null} [grade] 年級（"1"～"6"）；沒有提供時使用課程自己的年級資訊
   * @returns {{category:string, credits:number}}
   */
  function resolveCourse(course, settings, ctx, grade) {
    if (!course) return { category: '其他', credits: 0 };
    var s = settings || {};
    var c = ctx || {};
    var g = grade || course.grade || null;
    var credits = Number(course.credits) || 0;

    if (course.generalEd) {
      var countForeign = s.countForeignLanguageAsGeneralEd !== false;
      var codes = course.domainCodes || [];
      var onlyForeign = codes.length > 0 && codes.every(function (code) { return code === FOREIGN_LANGUAGE_DOMAIN; });
      if (onlyForeign && !countForeign) {
        return { category: requiredToCategory(course.required), credits: credits };
      }
      return { category: '通識', credits: credits };
    }

    // 外系課程：對這個使用者而言是選修
    if (c.deptCode && course.deptCode && course.deptCode !== c.deptCode) {
      return { category: '選修', credits: credits };
    }

    // 同一門課在該年級有獨立的必選修與學分（延長修業的年級沿用四年級，v1.9）
    var reqGrade = StudentCore.curriculumGrade(g);
    var req = reqGrade && course.byGrade ? course.byGrade[reqGrade] : null;
    if (req) {
      return { category: requiredToCategory(req.required), credits: Number(req.credits) || 0 };
    }

    return { category: course.category, credits: credits };
  }

  /** 舊介面：只看通識外語開關（不考慮系所與年級） */
  function effectiveCategory(course, settings) {
    return resolveCourse(course, settings, null, null).category;
  }

  /**
   * 依系所與年級篩選。
   * dept 可為系所代碼（TEBXB）或名稱的一部分（機械）；grade 為 "1"～"6"（5、6 沿用四年級）；必選為 必／選。空字串代表不過濾。
   */
  function filterSections(sections, options) {
    var opt = options || {};
    var out = sections || [];
    if (opt.college) {
      out = out.filter(function (s) { return s.collegeCode === opt.college; });
    }
    if (opt.dept === COMMON_UNIT) {
      out = out.filter(function (s) { return !!s.common; });
    } else if (opt.dept) {
      var q = String(opt.dept).trim().toLowerCase();
      out = out.filter(function (s) {
        return (s.deptCode || '').toLowerCase() === q || (s.dept || '').toLowerCase().indexOf(q) !== -1;
      });
    }
    if (opt.grade) {
      // 延長修業（5、6 年級）沒有獨立的開課資料，沿用四年級（v1.9）
      var grade = StudentCore.curriculumGrade(opt.grade);
      out = out.filter(function (s) { return String(s.grade || '') === grade; });
    }
    if (opt.required === '必' || opt.required === '選') {
      out = out.filter(function (s) { return s.required === opt.required; });
    }
    return out;
  }

  /**
   * 查詢結果中出現的系所，供下拉選單使用（依名稱排序）。
   * v1.3：先選學院再選系所。學院共同科目不算系所，合併成一個選項（COMMON_UNIT），放在最後。
   * @param {Array} sections
   * @param {string} [collegeCode] 有指定時只列出該學院的系所
   */
  function deptOptions(sections, collegeCode) {
    var map = {};
    var common = null;
    (sections || []).forEach(function (s) {
      if (collegeCode && s.collegeCode !== collegeCode) return;
      if (s.common) {
        if (!common) common = { code: COMMON_UNIT, name: COMMON_LABEL, count: 0 };
        common.count += 1;
        return;
      }
      var code = s.deptCode || '';
      if (!map[code]) map[code] = { code: code, name: s.dept || code, count: 0 };
      map[code].count += 1;
    });
    var list = Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return a.name.localeCompare(b.name, 'zh-Hant'); });
    return common ? list.concat([common]) : list;
  }

  /**
   * 查詢結果中出現的學院（v1.3）。傳入 catalog 的學院清單時依其順序排列，只列出結果中有的學院。
   * @param {Array} sections
   * @param {Array<{code:string,name:string}>} [colleges]
   */
  function collegeOptions(sections, colleges) {
    var seen = {};
    (sections || []).forEach(function (s) {
      if (s.collegeCode && !seen[s.collegeCode]) seen[s.collegeCode] = s.collegeName || s.collegeCode;
    });
    if (colleges && colleges.length) {
      return colleges.filter(function (c) { return seen[c.code]; })
        .map(function (c) { return { code: c.code, name: c.name || seen[c.code] }; });
    }
    return Object.keys(seen).map(function (k) { return { code: k, name: seen[k] }; });
  }

  var api = {
    requiredToCategory: requiredToCategory,
    courseKey: courseKey,
    isAlreadyAdded: isAlreadyAdded,
    gradeOfTerm: gradeOfTerm,
    buildCourseFromSection: buildCourseFromSection,
    resolveCourse: resolveCourse,
    effectiveCategory: effectiveCategory,
    FOREIGN_LANGUAGE_DOMAIN: FOREIGN_LANGUAGE_DOMAIN,
    filterSections: filterSections,
    deptOptions: deptOptions,
    collegeOptions: collegeOptions,
    COMMON_UNIT: COMMON_UNIT
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LookupCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
