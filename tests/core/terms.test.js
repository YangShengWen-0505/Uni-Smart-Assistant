// 執行方式：npm test
// v1.4：快照包含 115-1（本學期）與 114-2（前學期）；查詢與必修清單依學期篩選
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../core/catalog.js');

const rec = (id, term, extra) => Object.assign({
  id: term + '-' + id, term: term, dept: '機械系（日）', deptCode: 'TEBXB', collegeCode: 'TE', collegeName: '工學院',
  common: false, courseCode: 'M1', name: '工程數學', required: '必', grade: '2', credits: 3,
  section: 'A', capacity: 50, teacher: 't', schedule: 's', generalEd: false, domains: [], remark: '',
}, extra || {});

const catalog = {
  currentTerm: '115-1',
  terms: [{ key: '115-1', label: '115-1（上學期，本學期）' }, { key: '114-2', label: '114-2（下學期，前學期）' }],
  generatedAt: '2026-11-25T00:00:00Z',
  domains: [],
  sections: [
    rec('1', '115-1'),
    rec('2', '114-2', { grade: '1', credits: 2 }),
    rec('3', '114-2', { name: '統計學', courseCode: 'S1' }),
  ],
};

test('search：只回傳指定學期的開課班', () => {
  const now = C.search(catalog, 'name', '工程數學', '115-1');
  assert.equal(now.total, 1);
  const before = C.search(catalog, 'name', '工程數學', '114-2');
  assert.equal(before.total, 1);
  assert.equal(before.sections[0].term, '114-2');
});

test('search：沒有指定學期時使用本學期', () => {
  assert.equal(C.search(catalog, 'name', '統計').total, 0);
  assert.equal(C.search(catalog, 'name', '工程數學').sections[0].term, '115-1');
});

test('toSection：保留學期代碼', () => {
  const s = C.toSection(rec('9', '114-2'), {});
  assert.equal(s.term, '114-2');
});

test('gradeRequirements：只看指定學期的年級與學分', () => {
  // 114-2 的工程數學是 1 年級、2 學分；115-1 是 2 年級、3 學分
  const old = C.gradeRequirements(catalog, 'TEBXB', 'M1', '工程數學', '114-2');
  assert.deepEqual(Object.keys(old), ['1']);
  assert.equal(old['1'].credits, 2);
  const now = C.gradeRequirements(catalog, 'TEBXB', 'M1', '工程數學');
  assert.deepEqual(Object.keys(now), ['2']);
  assert.equal(now['2'].credits, 3);
});

test('requiredCoursesFor：預設使用本學期', () => {
  const list = C.requiredCoursesFor(catalog, 'TEBXB', '2');
  assert.equal(list.length, 1);
  assert.equal(C.requiredCoursesFor(catalog, 'TEBXB', '1').length, 0);
  assert.equal(C.requiredCoursesFor(catalog, 'TEBXB', '1', '114-2').length, 1);
});

test('terms 與 currentTerm：回傳快照的學期設定', () => {
  assert.deepEqual(C.terms(catalog).map((t) => t.key), ['115-1', '114-2']);
  assert.equal(C.currentTerm(catalog), '115-1');
  assert.deepEqual(C.terms({}), []);
  assert.equal(C.currentTerm({}), null);
});
