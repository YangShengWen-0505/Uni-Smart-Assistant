// 執行方式：npm test
// 驗證教學與示範影片（US-009）裡的數字，與規劃.md 的驗證條件一致
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../../core/demo.js');

const f = D.figures();

test('V-003-A：期中 60（30%）、出席 100（10%）→ 期末需要 54 分，安全', () => {
  assert.equal(f.A.finalNeeded, 54);
  assert.equal(f.A.finalLevel, 'safe');
});

test('V-006-B：期中 20、出席 100 → 期末需要 74 分，超過 70 為注意', () => {
  assert.equal(f.A.watchNeeded, 74);
  assert.equal(f.A.watchLevel, 'watch');
});

test('V-006-C：期中 20、出席 0 → 期末需要 90 分，超過 85 為警告', () => {
  assert.equal(f.A.dangerNeeded, 90);
  assert.equal(f.A.dangerLevel, 'danger');
});

test('V-004-A/B：目標 90 → 方案 A 需 84 分、方案 B 無法達成（需 108 分）、方案 C 需 94 分，最省力為方案 A', () => {
  const byName = Object.fromEntries(f.B.results.map((r) => [r.name, r]));
  assert.equal(byName['方案 A'].status, 'needed');
  assert.equal(byName['方案 A'].neededAvg, 84);
  assert.equal(byName['方案 B'].status, 'impossible');
  assert.equal(byName['方案 C'].status, 'needed');
  assert.equal(byName['方案 C'].neededAvg, 94);
  assert.deepEqual(f.B.easiest, ['方案 A']);
});

test('V-001-A：微積分（必修 3）、統計學（必修 3）、心理學（通識 2）→ 必修 6、選修 0、通識 2、總計 8', () => {
  const byCat = Object.fromEntries(f.credits.byCategory.map((r) => [r.category, r.credits]));
  assert.equal(f.credits.total, 8);
  assert.deepEqual(byCat, { 必修: 6, 選修: 0, 通識: 2 });
});

test('V-001-B：沒有通識課時不報錯，通識顯示 0 學分與 0%', () => {
  const general = f.creditsNoGeneralEd.byCategory.find((r) => r.category === '通識');
  assert.deepEqual(general, { category: '通識', credits: 0, percent: 0 });
});

test('角色 C：一上 7 學分，上限 5 時超過；上限 7 時恢復正常；沒有課的學期為 none', () => {
  const over = D.planTerms(D.PLAN_COURSES, 5);
  const ok = D.planTerms(D.PLAN_COURSES, 7);
  const first = (list) => list.find((t) => t.term === '一上');
  assert.equal(first(over).credits, 7);
  assert.equal(first(over).status, 'over');
  assert.equal(first(ok).status, 'ok');
  assert.equal(D.planTerms(D.PLAN_COURSES, 5).find((t) => t.term === '二上').status, 'none');
});

test('權重加總超過 100 時回傳錯誤、不計算（V-003-D）；未滿 100 代表尚未考的項目，仍可計算', () => {
  const bad = D.gradeStep([30, 80, 10], [60, '', 100]);
  assert.ok(bad.error);
  assert.equal(bad.neededAvg, null);
  const partial = D.gradeStep([30, 50, 10], [60, '', 100]);
  assert.equal(partial.error, null);
});

