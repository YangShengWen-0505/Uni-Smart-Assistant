/*
 * 年級規則（純邏輯，不含 DOM、不含網路）（v1.9）
 * 讓大學部各年級都能順利使用所有功能：
 *   - 一至四年級：維持原本規則（低修下限 1–3 年級 10 學分、4 年級 9 學分）
 *   - 延長修業（五年級以上）：沒有對應的開課資料，沿用四年級的必修與開課資料（假設 A-010）；
 *     低修下限在教務系統「注意事項」中沒有規定，因此不做下限提醒
 * 只支援大學部（研究所不在範圍內）。
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 */
(function (root) {
  'use strict';

  /** 大學部年級：5、6 為延長修業 */
  var GRADES = [
    { value: '1', label: '一年級' },
    { value: '2', label: '二年級' },
    { value: '3', label: '三年級' },
    { value: '4', label: '四年級' },
    { value: '5', label: '五年級（延長修業）' },
    { value: '6', label: '六年級以上（延長修業）' }
  ];

  /** 延長修業的年級沿用四年級的課程資料 */
  var EXTENDED_GRADES = { '5': true, '6': true };

  /** 年級選項（下拉選單使用，不含「未設定」） */
  function gradeOptions() {
    return GRADES.map(function (g) { return { value: g.value, label: g.label }; });
  }

  /** 年級的顯示文字；不在清單中時退回「N 年級」 */
  function gradeLabel(grade) {
    var hit = GRADES.filter(function (g) { return g.value === String(grade); })[0];
    return hit ? hit.label : (grade ? grade + ' 年級' : '未設定');
  }

  /** 空白（未設定）或清單中的年級為有效 */
  function isValidGrade(grade) {
    if (grade === '' || grade === null || grade === undefined) return true;
    return GRADES.some(function (g) { return g.value === String(grade); });
  }

  /** 延長修業（5、6）對應到的課程年級（四年級）；其他年級不變；沒有年級時回傳 null */
  function curriculumGrade(grade) {
    if (grade === '' || grade === null || grade === undefined) return null;
    var g = String(grade);
    return EXTENDED_GRADES[g] ? '4' : g;
  }

  /**
   * 每學期總修學分下限（低修）。來源：教務系統查詢頁「注意事項」：
   * 「每學期總修學分不可低於下限(低修)，1至3年級下限為10學分，4年級下限為9學分。」
   * 延長修業（5 年級以上）沒有對應規定，回傳 null（不做下限提醒）。
   */
  function minCreditsFor(grade) {
    var g = String(grade);
    if (g === '1' || g === '2' || g === '3') return 10;
    if (g === '4') return 9;
    return null;
  }

  /** 低修規定的說明文字（給使用者看） */
  function minCreditsRuleText() {
    return '1–3 年級 10 學分、4 年級 9 學分；延長修業（5 年級以上）尚未收錄規定';
  }

  /**
   * 學年（民國）：8 月起算為新學年，因此 2026/12 屬 115 學年、2027/3 也屬 115 學年。
   * @param {Date} date
   */
  function academicYearOf(date) {
    var y = date.getFullYear();
    var m = date.getMonth() + 1;
    return (m >= 8 ? y : y - 1) - 1911;
  }

  /** 學期：8 月至隔年 1 月為上學期（'1'），2 月至 7 月為下學期（'2'） */
  function semesterOf(date) {
    var m = date.getMonth() + 1;
    return (m >= 8 || m === 1) ? '1' : '2';
  }

  /**
   * 入學學年（民國，例如 114）是否有效：整數、不早於 80 學年、不晚於目前學年。
   * 空白回傳 false（由呼叫端決定是否允許未設定）。
   */
  function isValidEnrollYear(enrollYear, date) {
    if (enrollYear === '' || enrollYear === null || enrollYear === undefined) return false;
    var n = Number(enrollYear);
    return Number.isInteger(n) && n >= 80 && n <= academicYearOf(date);
  }

  /**
   * 由入學學年推算目前年級：目前學年 − 入學學年 + 1。
   * 六年級以上一律視為「六年級」（與 GRADES 清單一致）。無效入學學年回傳 null。
   */
  function gradeFromEnrollYear(enrollYear, date) {
    if (!isValidEnrollYear(enrollYear, date)) return null;
    var g = academicYearOf(date) - Number(enrollYear) + 1;
    return String(Math.min(Math.max(g, 1), 6));
  }

  /** 目前學期的代碼（與課程的 term 相同格式，例如 '2-1'）；無效入學學年回傳 null */
  function currentTermKey(enrollYear, date) {
    var g = gradeFromEnrollYear(enrollYear, date);
    return g ? g + '-' + semesterOf(date) : null;
  }

  var api = {
    gradeOptions: gradeOptions,
    gradeLabel: gradeLabel,
    isValidGrade: isValidGrade,
    curriculumGrade: curriculumGrade,
    minCreditsFor: minCreditsFor,
    minCreditsRuleText: minCreditsRuleText,
    academicYearOf: academicYearOf,
    semesterOf: semesterOf,
    isValidEnrollYear: isValidEnrollYear,
    gradeFromEnrollYear: gradeFromEnrollYear,
    currentTermKey: currentTermKey
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StudentCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
