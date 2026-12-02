// 執行方式：npm test
// v1.2：不同系所、不同年級的必選修與學分不同
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../core/lookup.js');

const sec = (over) => Object.assign({
  dept: '機械系（日）', deptCode: 'TEBXB', offeringId: '1', courseCode: 'E0034', section: 'A',
  required: '必', credits: 3, name: '工程數學', grade: '2', generalEd: false, domains: [],
}, over);

test('同系所：依加入當時的必選修與學分', () => {
  const c = L.buildCourseFromSection(sec()).course;
  assert.equal(c.deptCode, 'TEBXB');
  assert.equal(c.grade, '2');
  assert.deepEqual(L.resolveCourse(c, {}, { deptCode: 'TEBXB' }, '2'), { category: '必修', credits: 3 });
});

test('外系課程：對本系使用者一律視為選修', () => {
  const c = L.buildCourseFromSection(sec({ deptCode: 'TLCXB', dept: '企管系（日）', required: '必' })).course;
  assert.deepEqual(L.resolveCourse(c, {}, { deptCode: 'TEBXB' }, '2'), { category: '選修', credits: 3 });
});

test('沒有提供使用者系所時，不做系所比對（向下相容）', () => {
  const c = L.buildCourseFromSection(sec({ deptCode: 'TLCXB' })).course;
  assert.equal(L.resolveCourse(c, {}, null, null).category, '必修');
});

test('同一門課在不同年級的必選修與學分不同：依學期年級判斷', () => {
  const c = L.buildCourseFromSection(sec({ grade: '3' }), {
    '3': { required: '必', credits: 1, offeringId: 'x3' },
    '4': { required: '必', credits: 2, offeringId: 'x4' },
  }).course;
  assert.deepEqual(L.resolveCourse(c, {}, { deptCode: 'TEBXB' }, '4'), { category: '必修', credits: 2 });
  assert.deepEqual(L.resolveCourse(c, {}, { deptCode: 'TEBXB' }, '3'), { category: '必修', credits: 1 });
});

test('某年級沒有對應資料時，使用加入當時的資料', () => {
  const c = L.buildCourseFromSection(sec({ grade: '2' }), { '3': { required: '選', credits: 1 } }).course;
  assert.deepEqual(L.resolveCourse(c, {}, { deptCode: 'TEBXB' }, '1'), { category: '必修', credits: 3 });
});

test('通識課不受系所與年級影響', () => {
  const c = L.buildCourseFromSection(sec({ generalEd: true, deptCode: 'TNULB', domains: [{ code: 'A02', label: 'L' }] })).course;
  assert.deepEqual(L.resolveCourse(c, {}, { deptCode: 'TEBXB' }, '1'), { category: '通識', credits: 3 });
});

test('學期代碼轉年級：2-1 → 2，1-2 → 1，空白 → null', () => {
  assert.equal(L.gradeOfTerm('2-1'), '2');
  assert.equal(L.gradeOfTerm('1-2'), '1');
  assert.equal(L.gradeOfTerm(''), null);
  assert.equal(L.gradeOfTerm('9-9'), null);
});

test('年級篩選：只保留指定年級的開課班', () => {
  const list = [sec({ grade: '1' }), sec({ grade: '2', offeringId: '2' }), sec({ grade: '2', offeringId: '3' })];
  assert.equal(L.filterSections(list, { grade: '2' }).length, 2);
  assert.equal(L.filterSections(list, { grade: '' }).length, 3);
});

test('既有行為不變：effectiveCategory 仍處理外語開關', () => {
  const eng = L.buildCourseFromSection(sec({ generalEd: true, required: '必', domains: [{ code: 'A06', label: 'Q' }] })).course;
  assert.equal(L.effectiveCategory(eng, { countForeignLanguageAsGeneralEd: true }), '通識');
  assert.equal(L.effectiveCategory(eng, { countForeignLanguageAsGeneralEd: false }), '必修');
});
