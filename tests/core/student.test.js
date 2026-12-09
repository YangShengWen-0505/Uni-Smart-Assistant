// 執行方式：npm test
// v1.9：大學部各年級（一至四、延長修業五、六年級）都能使用所有功能
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../../core/student.js');
const P = require('../../core/planner.js');
const L = require('../../core/lookup.js');
const C = require('../../core/catalog.js');
const A = require('../../core/analysis.js');

test('年級選項：一至四年級與延長修業的五、六年級', () => {
  assert.deepEqual(S.gradeOptions().map((g) => g.value), ['1', '2', '3', '4', '5', '6']);
  assert.equal(S.gradeLabel('5'), '五年級（延長修業）');
  assert.equal(S.gradeLabel('2'), '二年級');
  assert.equal(S.gradeLabel(''), '未設定');
});

test('年級有效性：清單內的年級與空白為有效，其他值為無效', () => {
  assert.equal(S.isValidGrade('6'), true);
  assert.equal(S.isValidGrade(''), true);
  assert.equal(S.isValidGrade('7'), false);
});

test('課程年級對應：5、6 年級沿用四年級，其他年級不變', () => {
  assert.equal(S.curriculumGrade('5'), '4');
  assert.equal(S.curriculumGrade('6'), '4');
  assert.equal(S.curriculumGrade('2'), '2');
  assert.equal(S.curriculumGrade(2), '2');
  assert.equal(S.curriculumGrade(null), null);
  assert.equal(S.curriculumGrade(''), null);
});

test('低修下限：1–3 年級 10、4 年級 9；延長修業為 null（不提醒）', () => {
  assert.equal(S.minCreditsFor('1'), 10);
  assert.equal(S.minCreditsFor('3'), 10);
  assert.equal(S.minCreditsFor('4'), 9);
  assert.equal(S.minCreditsFor('5'), null);
  assert.equal(S.minCreditsFor('6'), null);
});

test('學期代碼可解析到六年級（五、六年級為延長修業）', () => {
  assert.equal(L.gradeOfTerm('5-1'), '5');
  assert.equal(L.gradeOfTerm('6-2'), '6');
  assert.equal(L.gradeOfTerm('7-1'), null);
});

test('延長修業的課程沿用四年級的必選修與學分', () => {
  const c = { name: '某課', category: '選修', credits: 2, deptCode: 'TEBXB', byGrade: { '4': { required: '必', credits: 3 } } };
  assert.deepEqual(L.resolveCourse(c, {}, { deptCode: 'TEBXB' }, '5'), { category: '必修', credits: 3 });
  assert.deepEqual(L.resolveCourse(c, {}, { deptCode: 'TEBXB' }, '6'), { category: '必修', credits: 3 });
});

test('課程查詢的年級篩選：5 年級以上沿用四年級的開課資料', () => {
  const sections = [
    { name: 'A', grade: '4', required: '必', deptCode: 'X', dept: '某系' },
    { name: 'B', grade: '2', required: '必', deptCode: 'X', dept: '某系' }
  ];
  assert.deepEqual(L.filterSections(sections, { grade: '5' }).map((s) => s.name), ['A']);
  assert.deepEqual(L.filterSections(sections, { grade: '2' }).map((s) => s.name), ['B']);
  assert.equal(L.filterSections(sections, { grade: '' }).length, 2);
});

test('必修清單：5 年級以上列出四年級的必修，不會變成空白', () => {
  const catalog = {
    currentTerm: '115-1',
    sections: [
      { id: '1', term: '115-1', deptCode: 'X', courseCode: 'C1', name: '四年級必修', required: '必', grade: '4', credits: 3, domains: [], generalEd: false },
      { id: '2', term: '115-1', deptCode: 'X', courseCode: 'C2', name: '一年級必修', required: '必', grade: '1', credits: 2, domains: [], generalEd: false }
    ]
  };
  assert.deepEqual(C.requiredCoursesFor(catalog, 'X', '5').map((r) => r.name), ['四年級必修']);
  assert.deepEqual(C.requiredCoursesFor(catalog, 'X', '1').map((r) => r.name), ['一年級必修']);
  assert.deepEqual(C.requiredCoursesFor(catalog, 'X', null), []);
});

test('學期清單：一至四年級維持八個學期；五、六年級或已有延長修業課程時加入五、六年級學期', () => {
  assert.equal(P.termsFor([], { grade: '2' }).length, 8);
  assert.equal(P.termsFor([], { grade: '5' }).length, 12);
  assert.equal(P.termsFor([], { grade: '6' }).length, 12);
  assert.equal(P.termsFor([{ term: '5-2' }], { grade: '' }).length, 12);
  assert.equal(P.termsFor([{ term: '3-1' }], { grade: '4' }).length, 8);
});

test('延長修業學期的低修下限不提醒，但有課的學期會說明原因', () => {
  const courses = [{ name: '課', category: '必修', credits: 1, term: '5-1', deptCode: 'X' }];
  const t = P.termSummary(courses, null, { grade: '5' }).find((x) => x.key === '5-1');
  assert.equal(t.minCredits, null);
  assert.equal(t.belowMin, false);
  const w = P.warnings(courses, null, { grade: '5' });
  assert.ok(w.some((m) => m.includes('延長修業') && m.includes('尚未收錄')));
  assert.ok(!w.some((m) => m.includes('低於')));
});

test('大學部一年級學分不足仍會提醒（既有規則不受影響）', () => {
  const courses = [{ name: '課', category: '必修', credits: 3, term: '1-1', deptCode: 'X' }];
  const w = P.warnings(courses, null, { grade: '1' });
  assert.ok(w.some((m) => m.includes('低於 1 年級下限 10 學分')));
});

test('學分總覽：修課學期數與學期總數依實際顯示的學期計算', () => {
  const courses = [{ name: '課', category: '必修', credits: 3, term: '5-1', deptCode: 'X' }];
  const r = A.analyze(courses, { grade: '5', deptCode: 'X' });
  assert.equal(r.termCount, 12);
  assert.equal(r.activeTermCount, 1);
  const r2 = A.analyze([], { grade: '2' });
  assert.equal(r2.termCount, 8);
});

test('學年與學期：8 月起為新學年，1 月屬上學期、2–7 月為下學期', () => {
  assert.equal(S.academicYearOf(new Date(2026, 11, 9)), 115); // 2026/12 → 115 學年
  assert.equal(S.academicYearOf(new Date(2027, 2, 1)), 115);  // 2027/3 → 仍是 115 學年
  assert.equal(S.academicYearOf(new Date(2026, 6, 31)), 114); // 2026/7 → 114 學年（下學期）
  assert.equal(S.semesterOf(new Date(2026, 11, 9)), '1');
  assert.equal(S.semesterOf(new Date(2027, 0, 15)), '1');
  assert.equal(S.semesterOf(new Date(2027, 2, 1)), '2');
  assert.equal(S.semesterOf(new Date(2026, 7, 1)), '1');
});

test('入學學年有效性：整數、80 以上、不晚於目前學年；空白與未來學年無效', () => {
  const d = new Date(2026, 11, 9); // 115 學年
  assert.equal(S.isValidEnrollYear(114, d), true);
  assert.equal(S.isValidEnrollYear('114', d), true);
  assert.equal(S.isValidEnrollYear(115, d), true);
  assert.equal(S.isValidEnrollYear(116, d), false);
  assert.equal(S.isValidEnrollYear(79, d), false);
  assert.equal(S.isValidEnrollYear(114.5, d), false);
  assert.equal(S.isValidEnrollYear('', d), false);
  assert.equal(S.isValidEnrollYear(null, d), false);
  assert.equal(S.isValidEnrollYear('abc', d), false);
});

test('由入學學年推算年級：115 學年入學為一年級，114 學年入學為二年級，六年級以上封頂為六年級', () => {
  const d = new Date(2026, 11, 9); // 115 學年
  assert.equal(S.gradeFromEnrollYear(115, d), '1');
  assert.equal(S.gradeFromEnrollYear(114, d), '2');
  assert.equal(S.gradeFromEnrollYear(112, d), '4');
  assert.equal(S.gradeFromEnrollYear(108, d), '6');
  assert.equal(S.gradeFromEnrollYear(100, d), '6');
  assert.equal(S.gradeFromEnrollYear(116, d), null);
  assert.equal(S.gradeFromEnrollYear('', d), null);
});

test('目前學期代碼：依入學學年與日期組出 年級-學期（與課程 term 相同格式）', () => {
  assert.equal(S.currentTermKey(114, new Date(2026, 11, 9)), '2-1'); // 2026/12，二年級上學期
  assert.equal(S.currentTermKey(114, new Date(2027, 3, 1)), '2-2');  // 2027/4，二年級下學期
  assert.equal(S.currentTermKey(115, new Date(2027, 0, 15)), '1-1'); // 2027/1，仍是 115 學年的一年級上學期
  assert.equal(S.currentTermKey(null, new Date(2026, 11, 9)), null);
});
