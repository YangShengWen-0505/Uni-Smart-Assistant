// 執行方式：npm test
// 驗證條件對應規劃.md 的 V-007-B（不自動選第一筆）、V-007-E、V-007-F
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../core/lookup.js');

const sections = [
  { dept: '統計系（日）', deptCode: 'ULSXB', offeringId: '3090', courseCode: 'M0517', section: 'A', required: '必', credits: 4, name: '統計學', capacity: 160 },
  { dept: '統計系（日）', deptCode: 'ULSXB', offeringId: '3091', courseCode: 'M0517', section: 'B', required: '必', credits: 4, name: '統計學', capacity: 160 },
  { dept: '資工系（日）', deptCode: 'TEBXA', offeringId: '2000', courseCode: 'M0517', section: 'A', required: '必', credits: 2, name: '統計學習', capacity: 80 },
  { dept: '資工系（進學）', deptCode: 'TEBXC', offeringId: '2100', courseCode: 'M0600', section: 'A', required: '選', credits: 3, name: '統計學', capacity: 80 },
  { dept: '經濟系（日）', deptCode: 'ECOXB', offeringId: '2200', courseCode: 'X9999', section: 'A', required: '', credits: null, name: '統計學專題', capacity: 40 },
];

test('必→必修、選→選修；其他值歸為「其他」，不自動猜測', () => {
  assert.equal(L.requiredToCategory('必'), '必修');
  assert.equal(L.requiredToCategory('選'), '選修');
  assert.equal(L.requiredToCategory(''), '其他');
  assert.equal(L.requiredToCategory('通'), '其他');
});

test('buildCourseFromSection：產生課程資料，並保留開課序號與系所', () => {
  const r = L.buildCourseFromSection(sections[0]);
  assert.ok(r.course);
  assert.equal(r.course.name, '統計學');
  assert.equal(r.course.category, '必修');
  assert.equal(r.course.credits, 4);
  assert.equal(r.course.offeringId, '3090');
  assert.equal(r.course.dept, '統計系（日）');
  assert.equal(r.course.source, 'esquery');
});

test('學分為空的開課班不可加入（資料不完整）', () => {
  const r = L.buildCourseFromSection(sections[4]);
  assert.equal(r.course, undefined);
  assert.match(r.error, /缺少學分/);
});

test('V-007-F：A、B 班是同一門課，只能加入一次', () => {
  const courses = [L.buildCourseFromSection(sections[0]).course];
  assert.equal(L.isAlreadyAdded(courses, sections[1]), true, '同系同課號同課名的 B 班視為已加入');
  assert.equal(L.isAlreadyAdded(courses, sections[2]), false, '不同系所不算重複');
  assert.equal(L.isAlreadyAdded(courses, sections[3]), false, '不同課號不算重複');
  assert.equal(L.isAlreadyAdded([], sections[0]), false);
});

test('系所過濾：可用代碼或名稱的一部分；空字串代表不過濾', () => {
  assert.equal(L.filterSections(sections, { dept: '' }).length, 5);
  assert.equal(L.filterSections(sections, { dept: 'ULSXB' }).length, 2);
  assert.equal(L.filterSections(sections, { dept: '資工' }).length, 2);
  assert.equal(L.filterSections(sections, { dept: '不存在' }).length, 0);
});

test('必選修過濾：選→只剩選修班；必→只剩必修班', () => {
  assert.equal(L.filterSections(sections, { required: '選' }).length, 1);
  assert.equal(L.filterSections(sections, { required: '必' }).length, 3);
  assert.equal(L.filterSections(sections, { required: '' }).length, 5);
});

test('系所下拉選單：依系所去重、計數、以名稱排序', () => {
  const opts = L.deptOptions(sections);
  assert.equal(opts.length, 4, '四個不同系所代碼');
  const names = opts.map((o) => o.name);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'zh-Hant')));
  assert.equal(opts.find((o) => o.code === 'ULSXB').count, 2);
});

test('V-007-B：沒有任何自動選取，過濾與整理都不改變原始清單', () => {
  const copy = JSON.stringify(sections);
  L.filterSections(sections, { dept: 'ULSXB', required: '必' });
  L.deptOptions(sections);
  assert.equal(JSON.stringify(sections), copy);
});
