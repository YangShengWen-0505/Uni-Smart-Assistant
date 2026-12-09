// 執行方式：npm test
// v1.8：學分總覽的分析（學分概況、每學期、必修完成度、通識覆蓋、提醒）
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../../core/analysis.js');
const LK = require('../../core/lookup.js');

const on = { countForeignLanguageAsGeneralEd: true };
const course = (name, category, credits, term, extra) => Object.assign(
  { name, category, credits, term: term || '', lookupKey: 'k|' + name, domainCodes: [] }, extra || {});

const domains = [
  { code: 'A01', label: '人文' },
  { code: 'A02', label: '社會' },
  { code: 'A06', label: '外語' },
];

test('學分概況：總學分、類別占比、未排入學期的學分', () => {
  const courses = [
    course('微積分', '必修', 3, '1-1'),
    course('統計學', '必修', 3, '1-1'),
    course('心理學', '通識', 2, '1-2'),
    course('未排', '選修', 2, ''),
  ];
  const r = A.analyze(courses, { settings: on });
  assert.equal(r.total, 10);
  assert.equal(r.courseCount, 4);
  assert.equal(r.unscheduledCredits, 2);
  assert.equal(r.unscheduledCount, 1);
  const must = r.byCategory.find((x) => x.category === '必修');
  assert.equal(must.credits, 6);
  assert.equal(must.percent, 60);
});

test('每學期：只計有課的學期做平均，並標示低於下限', () => {
  const courses = [
    course('A', '必修', 6, '1-1'),   // 一上 6 學分（1 年級下限 10 → 低於）
    course('B', '選修', 4, '2-1'),   // 二上 4 學分
  ];
  const r = A.analyze(courses, { settings: on });
  const t11 = r.terms.find((t) => t.key === '1-1');
  assert.equal(t11.belowMin, true);
  assert.equal(r.activeTermCount, 2);
  assert.equal(r.avgPerTerm, 5);
});

test('每學期：超過上限時 status 為 over', () => {
  const r = A.analyze([course('A', '必修', 6, '1-1')], { settings: on, limit: 5 });
  assert.equal(r.terms.find((t) => t.key === '1-1').status, 'over');
  assert.equal(r.limit, 5);
});

test('畢業學分進度：有設定時計算百分比，上限 100%', () => {
  const courses = [course('A', '必修', 60, '1-1')];
  const r = A.analyze(courses, { settings: on, gradCredits: 128 });
  assert.equal(r.gradPercent, 46.9);
  const over = A.analyze(courses, { settings: on, gradCredits: 50 });
  assert.equal(over.gradPercent, 100);
  assert.equal(A.analyze(courses, { settings: on }).gradPercent, null);
});

test('必修完成度：以 lookupKey 比對，列出尚未修的必修', () => {
  const sample1 = { deptCode: 'TEBXB', courseCode: 'M1', name: '工程數學' };
  const sample2 = { deptCode: 'TEBXB', courseCode: 'M2', name: '材料力學' };
  const requiredList = [
    { courseCode: 'M1', name: '工程數學', credits: 3, sample: sample1 },
    { courseCode: 'M2', name: '材料力學', credits: 3, sample: sample2 },
  ];
  const done = course('工程數學', '必修', 3, '1-1', { lookupKey: LK.courseKey(sample1) });
  const r = A.analyze([done], { settings: on, deptCode: 'TEBXB', grade: '2', requiredList: requiredList });
  assert.equal(r.required.total, 2);
  assert.equal(r.required.done, 1);
  assert.deepEqual(r.required.missing.map((x) => x.name), ['材料力學']);
  assert.equal(r.required.hasProfile, true);
});

test('必修完成度：沒有設定系所與年級時 hasProfile 為 false', () => {
  const r = A.analyze([], { settings: on });
  assert.equal(r.required.hasProfile, false);
  assert.equal(r.required.total, 0);
});

test('通識領域覆蓋：依 domainCodes 計算已涵蓋與尚缺的領域', () => {
  const courses = [
    course('心理學', '通識', 2, '1-2', { domainCodes: ['A01'] }),
    course('英文', '通識', 2, '1-1', { domainCodes: ['A06'] }),
  ];
  const r = A.analyze(courses, { settings: on, domains: domains });
  assert.equal(r.generalEd.total, 3);
  assert.deepEqual(r.generalEd.covered, ['人文', '外語']);
  assert.deepEqual(r.generalEd.missing, ['社會']);
});

test('提醒：沿用規劃核心的文字（荒廢某類別、低修下限）', () => {
  const r = A.analyze([course('微積分', '必修', 6, '1-1')], { settings: on });
  assert.ok(r.warnings.some((m) => m.includes('尚未修習任何「通識」')));
  assert.ok(r.warnings.some((m) => m.includes('低於 1 年級下限')));
});

test('沒有課程時回傳空的分析，不會出錯', () => {
  const r = A.analyze([], { settings: on, domains: domains });
  assert.equal(r.total, 0);
  assert.equal(r.courseCount, 0);
  assert.equal(r.avgPerTerm, 0);
  assert.equal(r.activeTermCount, 0);
  assert.equal(r.generalEd.covered.length, 0);
});

test('每學期結果帶有上限（超過上限時頁面才能顯示正確的上限數字）', () => {
  const courses = [{ name: 'A', category: '必修', credits: 10, term: '1-1', grade: '1' }];
  const r = A.analyze(courses, { settings: {}, grade: '1', limit: { '1-1': 8 } });
  const t11 = r.terms.find((x) => x.key === '1-1');
  assert.equal(t11.limit, 8);
  assert.equal(t11.status, 'over');
});
