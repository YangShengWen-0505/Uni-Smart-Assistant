// 執行方式：npm test
// v1.3：先選學院、再選系所；學院共同科目不算系所
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../core/catalog.js');
const L = require('../../core/lookup.js');

const catalog = {
  colleges: [
    { code: 'TE', name: '工學院' },
    { code: 'TL', name: '商管學院' },
  ],
  sections: [
    { id: '1', dept: '機械系（日）', deptCode: 'TEBXB', collegeCode: 'TE', collegeName: '工學院', common: false, courseCode: 'M1', name: '工程數學', required: '必', grade: '2', credits: 3, domains: [] },
    { id: '2', dept: '機械系（日）', deptCode: 'TEBXB', collegeCode: 'TE', collegeName: '工學院', common: false, courseCode: 'M2', name: '材料力學', required: '必', grade: '3', credits: 3, domains: [] },
    { id: '3', dept: '工學院共同科－日', deptCode: 'TGEXB', collegeCode: 'TE', collegeName: '工學院', common: true, courseCode: 'C1', name: '工程倫理', required: '選', grade: null, credits: 2, domains: [] },
    { id: '4', dept: '工學院英文', deptCode: 'TGEEB', collegeCode: 'TE', collegeName: '工學院', common: true, courseCode: 'E1', name: '英文（一）', required: '選', grade: null, credits: 2, domains: [] },
    { id: '5', dept: '企管系（日）', deptCode: 'TLCXB', collegeCode: 'TL', collegeName: '商管學院', common: false, courseCode: 'B1', name: '管理學', required: '必', grade: '1', credits: 3, domains: [] },
    { id: '6', dept: '核心課程Ｌ群－日', deptCode: 'TNULB', collegeCode: null, collegeName: null, common: false, generalEd: true, courseCode: 'G1', name: '心理學', required: '選', grade: null, credits: 2, domains: [{ code: 'A02', label: '人文' }] },
  ],
};

test('departmentsIn：只列出該學院的系所，不含學院共同科目與通識單位', () => {
  const eng = C.departmentsIn(catalog, 'TE');
  assert.deepEqual(eng, [{ code: 'TEBXB', name: '機械系（日）' }]);
  assert.deepEqual(C.departmentsIn(catalog, 'TL'), [{ code: 'TLCXB', name: '企管系（日）' }]);
  assert.deepEqual(C.departmentsIn(catalog, 'TD'), []);
});

test('colleges：回傳快照中的學院清單（依查詢頁順序）', () => {
  assert.deepEqual(C.colleges(catalog).map((c) => c.code), ['TE', 'TL']);
  assert.deepEqual(C.colleges({}), []);
});

test('toSection：保留學院與共同科目資訊', () => {
  const s = C.toSection({ id: 'x', dept: 'd', deptCode: 'TGEXB', collegeCode: 'TE', collegeName: '工學院', common: true, courseCode: 'C1', name: 'n', required: '選', credits: 2 }, {});
  assert.equal(s.collegeCode, 'TE');
  assert.equal(s.collegeName, '工學院');
  assert.equal(s.common, true);
});

test('filterSections：college 篩選只留該學院', () => {
  const rows = L.filterSections(catalog.sections, { college: 'TL' });
  assert.deepEqual(rows.map((r) => r.id), ['5']);
});

test('filterSections：COMMON_UNIT 只留學院共同科目（含英文）', () => {
  const rows = L.filterSections(catalog.sections, { college: 'TE', dept: L.COMMON_UNIT });
  assert.deepEqual(rows.map((r) => r.id), ['3', '4']);
});

test('filterSections：依系所代碼篩選仍可使用', () => {
  const rows = L.filterSections(catalog.sections, { dept: 'TEBXB' });
  assert.deepEqual(rows.map((r) => r.id), ['1', '2']);
});

test('deptOptions：指定學院時只列該學院的系所，學院共同科目合併為最後一項', () => {
  const opts = L.deptOptions(catalog.sections, 'TE');
  assert.deepEqual(opts.map((o) => o.code), ['TEBXB', L.COMMON_UNIT]);
  assert.equal(opts[1].count, 2);
});

test('deptOptions：未指定學院時列出全部系所，不出現其他學院的系所', () => {
  const opts = L.deptOptions(catalog.sections);
  assert.ok(opts.some((o) => o.code === 'TLCXB'));
  assert.ok(opts.some((o) => o.code === 'TEBXB'));
  assert.equal(opts.filter((o) => o.code === L.COMMON_UNIT).length, 1);
});

test('collegeOptions：依快照的學院順序排列，只列出結果中有的學院', () => {
  const sections = catalog.sections.filter((s) => s.collegeCode === 'TL');
  assert.deepEqual(L.collegeOptions(sections, catalog.colleges), [{ code: 'TL', name: '商管學院' }]);
  assert.deepEqual(
    L.collegeOptions(catalog.sections, catalog.colleges).map((c) => c.code),
    ['TE', 'TL']
  );
});

test('collegeOptions：沒有學院資訊（API 模式）時回傳空清單', () => {
  assert.deepEqual(L.collegeOptions([{ dept: 'x', deptCode: 'y' }]), []);
});
