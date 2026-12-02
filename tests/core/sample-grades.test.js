// 執行方式：npm test
// v1.26：範例角色的每門課成績（各科成績、GPA、棄保模擬都會用到）
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const SampleCore = require('../../core/sample.js');
const CourseGradeCore = require('../../core/courseGrades.js');
const GpaCore = require('../../core/gpa.js');
const StrategyCore = require('../../core/strategy.js');
const catalog = require(path.join(__dirname, '..', '..', 'data', 'catalog.json'));

function summarizeAll(persona) {
  const r = SampleCore.buildExample(catalog, persona);
  return r.courses.map((c) => CourseGradeCore.summarize(c));
}

test('每個範例角色的每門課都有三個成績項目，權重加總 100%', () => {
  for (const persona of ['A', 'B', 'C']) {
    const r = SampleCore.buildExample(catalog, persona);
    for (const c of r.courses) {
      assert.ok(c.grades, `${persona} ${c.name} 缺少 grades`);
      assert.equal(c.grades.items.length, 3);
      const weight = c.grades.items.reduce((n, it) => n + it.weight, 0);
      assert.equal(weight, 100, `${persona} ${c.name} 權重加總應為 100`);
    }
  }
});

test('角色 A：只有一門通識已完成，其餘課程仍有未考的項目', () => {
  const s = summarizeAll('A');
  const done = s.filter((x) => x.final != null);
  assert.equal(done.length, 1);
  assert.equal(done[0].name, '哲學概論');
  assert.equal(s.filter((x) => x.status === 'needed' || x.status === 'impossible').length, 2);
});

test('角色 B：一上、一下共 8 門已完成，二上 4 門仍在進行中', () => {
  const s = summarizeAll('B');
  assert.equal(s.filter((x) => x.final != null).length, 8);
  assert.equal(s.filter((x) => x.final == null).length, 4);
  const gpa = GpaCore.gpaOf(s.filter((x) => x.final != null).map((x) => ({ score: x.final, credits: x.credits })));
  assert.ok(gpa.gpa >= 3.5, `角色 B 的 GPA 應偏高，實際 ${gpa.gpa}`);
});

test('角色 C：一上 4 門已完成，一下的計算機概論仍未考完', () => {
  const s = summarizeAll('C');
  assert.equal(s.filter((x) => x.final != null).length, 4);
  const computer = s.find((x) => x.name === '計算機概論');
  assert.equal(computer.final, null);
});

test('角色 B 的棄保模擬：可以算出基準 GPA，且必修優先保住', () => {
  const r = SampleCore.buildExample(catalog, 'B');
  const list = r.courses.map((c) => ({ name: c.name, credits: c.credits, category: c.category, grades: c.grades }));
  const sim = StrategyCore.dropSimulation(list);
  assert.ok(sim.baseGpa != null);
  assert.ok(sim.rows.length > 0);
  // 第一列的優先度應為高（必修或 3 學分以上）
  assert.equal(sim.rows[0].priority, 'high');
});
