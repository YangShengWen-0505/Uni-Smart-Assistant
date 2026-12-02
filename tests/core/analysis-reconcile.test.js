// 執行方式：npm test
// v1.22：學分總覽的「每學期」對帳：已排入學期的學分 ＋ 未排入學期的學分 ＝ 總學分
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../../core/analysis.js');

const courses = [
  { name: '工程數學', category: '必修', credits: 3, term: '1-1' },
  { name: '微積分', category: '必修', credits: 3, term: '1-2' },
  { name: '統計學', category: '必修', credits: 4, term: '2-1' },
  { name: '通識英文', category: '通識', credits: 2, term: '2-1' },
  { name: '舊課', category: '選修', credits: 2, term: '' }, // 未排入學期
];

test('對帳：已排入學期的加總 ＋ 未排入學期 ＝ 總學分', () => {
  const r = A.analyze(courses, { settings: {}, deptCode: '', grade: '2', limit: null });
  assert.equal(r.scheduledCredits, 12);
  assert.equal(r.total, 14);
  assert.equal(r.total - r.scheduledCredits, 2);
  assert.equal(r.unscheduledCount, 1);
});

test('對帳：每學期加總與 scheduledCredits 一致（未排入的課不進任何學期）', () => {
  const r = A.analyze(courses, { settings: {}, deptCode: '', grade: '2', limit: null });
  const sumTerms = r.terms.reduce((n, t) => n + t.credits, 0);
  assert.equal(sumTerms, r.scheduledCredits);
});

test('對帳：沒有未排入的課時，兩者相等', () => {
  const r = A.analyze(courses.slice(0, 4), { settings: {}, deptCode: '', grade: '2', limit: null });
  assert.equal(r.total, r.scheduledCredits);
});
