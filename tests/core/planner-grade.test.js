// 執行方式：npm test
// v1.2：學期年級決定必選修與學分；低修下限依年級；外系課程為選修
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../../core/planner.js');
const L = require('../../core/lookup.js');

const mk = (name, deptCode, term, opts = {}) => Object.assign({
  name, deptCode, category: '必修', credits: 3, term, lookupKey: deptCode + '|' + name, grade: '',
}, opts);

test('低修下限（預設）：1–3 年級 12 學分、4 年級 9 學分', () => {
  assert.equal(P.minCreditsForGrade('1'), 12);
  assert.equal(P.minCreditsForGrade('3'), 12);
  assert.equal(P.minCreditsForGrade('4'), 9);
});

test('低修提醒：某學期有課但低於該年級下限才提醒；沒有課的學期不提醒', () => {
  const courses = [mk('A', 'TEBXB', '1-1', { credits: 3 }), mk('B', 'TEBXB', '4-1', { credits: 8 })];
  const w = P.warnings(courses, null, { deptCode: 'TEBXB' });
  assert.ok(w.some((m) => m.includes('一上 學分 3，低於 1 年級下限 12 學分')));
  assert.ok(w.some((m) => m.includes('四上 學分 8，低於 4 年級下限 9 學分')));
  assert.ok(!w.some((m) => m.includes('一下')), '一下沒有課，不提醒');
});

test('學期下限可由使用者設定；未設定時沿用年級預設', () => {
  const courses = [mk('A', 'TEBXB', '1-1', { credits: 12 })];
  const custom = P.termSummary(courses, null, { settings: { semesterMins: { '1-1': 15 } }, grade: '1' }).find((x) => x.key === '1-1');
  assert.equal(custom.minCredits, 15);
  assert.equal(custom.belowMin, true);
  const def = P.termSummary(courses, null, { settings: {}, grade: '1' }).find((x) => x.key === '1-1');
  assert.equal(def.minCredits, 12);
  assert.equal(def.belowMin, false);
  const w = P.warnings(courses, null, { settings: { semesterMins: { '1-1': 15 } }, grade: '1', deptCode: 'TEBXB' });
  assert.ok(w.some((m) => m.includes('低於設定的學期下限 15 學分')));
});

test('parseMin：留空為未設定，範圍 1–40', () => {
  assert.equal(P.parseMin('').value, null);
  assert.equal(P.parseMin('12').value, 12);
  assert.ok(P.parseMin('0').error);
  assert.ok(P.parseMin('41').error);
});

test('低修提醒：達到下限時不提醒', () => {
  const courses = [mk('A', 'TEBXB', '1-1', { credits: 12 })];
  const w = P.warnings(courses, null, { deptCode: 'TEBXB' });
  assert.ok(!w.some((m) => m.includes('低於')));
});

test('既有的 categorize 與 lookup 介面相容：沒有 ctx 時仍可運作', () => {
  const c = mk('A', 'TEBXB', '1-1', { credits: 3 });
  const cat = P.categorize([c])[0];
  assert.equal(cat.category, '必修');
  assert.equal(L.resolveCourse(c, {}, null, null).category, '必修');
});
