// 執行方式：npm test
// 課程類別判斷（純邏輯）：必選修對應、通識開關由 foreign-language-toggle.test.js 另行驗證
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../core/lookup.js');

test('必→必修、選→選修；其他值歸為「其他」，不自動猜測', () => {
  assert.equal(L.requiredToCategory('必'), '必修');
  assert.equal(L.requiredToCategory('選'), '選修');
  assert.equal(L.requiredToCategory(''), '其他');
  assert.equal(L.requiredToCategory('通'), '其他');
});

test('一般課程沿用加入時的類別與學分；學分為空時視為 0', () => {
  assert.deepEqual(L.resolveCourse({ name: '微積分', category: '必修', credits: 4 }, {}), { category: '必修', credits: 4 });
  assert.deepEqual(L.resolveCourse({ name: '空學分', category: '選修', credits: '' }, {}), { category: '選修', credits: 0 });
});

test('同一門課（課名）只能加入一次（V-007-F）', () => {
  assert.equal(L.isAlreadyAdded([{ lookupKey: L.courseKey({ name: '統計學' }) }], { name: '統計學' }), true);
  assert.equal(L.isAlreadyAdded([], { name: '統計學' }), false);
});
