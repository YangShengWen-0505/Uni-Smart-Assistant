// 執行方式：npm test
// v1.2：學期年級決定必選修與學分；低修下限依年級；外系課程為選修
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../../core/planner.js');
const L = require('../../core/lookup.js');

const mk = (name, deptCode, term, opts = {}) => Object.assign({
  name, deptCode, category: '必修', credits: 3, term, lookupKey: deptCode + '|' + name, grade: '',
}, opts);

test('低修下限：1–3 年級 10 學分、4 年級 9 學分', () => {
  assert.equal(P.minCreditsForGrade('1'), 10);
  assert.equal(P.minCreditsForGrade('3'), 10);
  assert.equal(P.minCreditsForGrade('4'), 9);
});

test('低修提醒：某學期有課但低於該年級下限才提醒；沒有課的學期不提醒', () => {
  const courses = [mk('A', 'TEBXB', '1-1', { credits: 3 }), mk('B', 'TEBXB', '4-1', { credits: 8 })];
  const w = P.warnings(courses, null, { deptCode: 'TEBXB' });
  assert.ok(w.some((m) => m.includes('一上 學分 3，低於 1 年級下限 10 學分')));
  assert.ok(w.some((m) => m.includes('四上 學分 8，低於 4 年級下限 9 學分')));
  assert.ok(!w.some((m) => m.includes('一下')), '一下沒有課，不提醒');
});

test('低修提醒：達到下限時不提醒', () => {
  const courses = [mk('A', 'TEBXB', '1-1', { credits: 10 })];
  const w = P.warnings(courses, null, { deptCode: 'TEBXB' });
  assert.ok(!w.some((m) => m.includes('低於')));
});

test('學期年級決定必選修：同一門課放在不同年級，類別可以不同', () => {
  const course = mk('專題', 'TEBXB', '3-1', {
    credits: 1,
    byGrade: { '3': { required: '必', credits: 1 }, '4': { required: '選', credits: 2 } },
  });
  const cat3 = P.categorize([course], { deptCode: 'TEBXB' })[0];
  assert.equal(cat3.category, '必修');
  assert.equal(cat3.credits, 1);
  const course4 = Object.assign({}, course, { term: '4-1' });
  const cat4 = P.categorize([course4], { deptCode: 'TEBXB' })[0];
  assert.equal(cat4.category, '選修');
  assert.equal(cat4.credits, 2);
});

test('外系課程放進學期時視為選修，學分仍依該課', () => {
  const c = mk('企管導論', 'TLCXB', '2-1', { credits: 2, category: '必修' });
  const cat = P.categorize([c], { deptCode: 'TEBXB' })[0];
  assert.equal(cat.category, '選修');
  assert.equal(cat.credits, 2);
});

test('未排入學期的課程，依使用者年級判斷', () => {
  const c = mk('A', 'TEBXB', '', { credits: 3, byGrade: { '2': { required: '選', credits: 3 } } });
  const cat = P.categorize([c], { deptCode: 'TEBXB', grade: '2' })[0];
  assert.equal(cat.category, '選修');
});

test('學期上限比對的是依年級換算後的學分', () => {
  const c = mk('A', 'TEBXB', '1-1', { credits: 3, byGrade: { '1': { required: '必', credits: 6 } } });
  const t = P.termSummary([c], 5, { deptCode: 'TEBXB' })[0];
  assert.equal(t.credits, 6);
  assert.equal(t.status, 'over');
});

test('既有的 categorize 與 lookup 介面相容：沒有 ctx 時仍可運作', () => {
  const c = mk('A', 'TEBXB', '1-1', { credits: 3 });
  const cat = P.categorize([c])[0];
  assert.equal(cat.category, '必修');
  assert.equal(L.resolveCourse(c, {}, null, null).category, '必修');
});
