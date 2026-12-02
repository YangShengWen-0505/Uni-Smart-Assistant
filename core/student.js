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

  var api = {
    gradeOptions: gradeOptions,
    gradeLabel: gradeLabel,
    isValidGrade: isValidGrade,
    curriculumGrade: curriculumGrade,
    minCreditsFor: minCreditsFor,
    minCreditsRuleText: minCreditsRuleText
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StudentCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
