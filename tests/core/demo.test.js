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

// 影片中的課程必須與 data/catalog.json（115-1）的資工系（日）資料一致
const fs = require('node:fs');
const path = require('node:path');
const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'catalog.json'), 'utf8'));

test('影片範例系所與課程名稱、年級、必修與學分都取自快照（資工系（日）TEIXB）', () => {
  assert.equal(D.EXAMPLE_DEPT, '資工系（日）');
  const csie = catalog.sections.filter((r) => r.deptCode === 'TEIXB' && r.term === catalog.currentTerm);
  const cases = [D.EXAMPLE_COURSES.calculus, D.EXAMPLE_COURSES.dataStructure, D.EXAMPLE_COURSES.programming, D.EXAMPLE_COURSES.intro, D.EXAMPLE_COURSES.lab];
  cases.forEach((c) => {
    const hit = csie.find((r) => r.name === c.name);
    assert.ok(hit, c.name + ' 應該在資工系（日）的開課資料中');
    assert.equal(hit.grade, c.grade, c.name + ' 年級');
    assert.equal(hit.required, c.required, c.name + ' 必修');
    assert.equal(Number(hit.credits), c.credits, c.name + ' 學分');
  });
});

test('影片範例的通識課（哲學概論）為通識領域課程、2 學分', () => {
  const hit = catalog.sections.find((r) => r.name === D.EXAMPLE_COURSES.philosophy.name && r.term === catalog.currentTerm);
  assert.ok(hit, '哲學概論應該在快照中');
  assert.equal(hit.generalEd, true);
  assert.equal(Number(hit.credits), D.EXAMPLE_COURSES.philosophy.credits);
});
