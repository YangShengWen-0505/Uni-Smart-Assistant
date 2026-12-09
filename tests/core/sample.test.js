'use strict';
// 範例資料（載入範例 A／B／C）：以真實快照產生的課程、成績、目標與設定
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const SampleCore = require('../../core/sample.js');
const CreditCore = require('../../core/credits.js');
const RiskCore = require('../../core/risk.js');
const TargetCore = require('../../core/targets.js');
const AnalysisCore = require('../../core/analysis.js');
const catalog = require(path.join(__dirname, '..', '..', 'data', 'catalog.json'));

/** 把範例的目標資料轉成 TargetCore.compareSchemes 需要的方案格式（權重一組，分數依方案） */
function schemesOf(target) {
  return target.schemeNames.map((name, j) => ({
    name,
    items: target.items.map((it) => ({ name: it.name, weight: it.weight, score: it.scores[j] }))
  }));
}

/** 依學期 key 取出學分合計 */
function creditsIn(courses, term) {
  return courses.filter((c) => c.term === term).reduce((s, c) => s + Number(c.credits), 0);
}

test('buildExample：沒有快照或未知角色時回傳錯誤', () => {
  assert.ok(SampleCore.buildExample(null, 'A').error);
  assert.ok(SampleCore.buildExample({}, 'A').error);
  assert.ok(SampleCore.buildExample(catalog, 'X').error);
});

test('buildExample：三個角色的修課數與總學分彼此不同（A 3 門 8 學分、B 12 門 33 學分、C 5 門 13 學分）', () => {
  const expected = { A: [3, 8], B: [12, 33], C: [5, 13] };
  for (const persona of ['A', 'B', 'C']) {
    const r = SampleCore.buildExample(catalog, persona);
    assert.equal(r.error, undefined, persona);
    const total = r.courses.reduce((s, c) => s + Number(c.credits), 0);
    assert.deepEqual([r.courses.length, total], expected[persona], persona);
    for (const c of r.courses) {
      assert.ok(c.term, c.name + ' 應有學期');
      assert.ok(c.credits > 0, c.name + ' 應有學分');
    }
  }
});

test('buildExample：角色 B 的類別學分與快照一致（必修 26、選修 3、通識 4）', () => {
  const r = SampleCore.buildExample(catalog, 'B');
  const sum = CreditCore.summarizeCredits(r.courses);
  const must = sum.byCategory.find((x) => x.category === '必修');
  const elective = sum.byCategory.find((x) => x.category === '選修');
  const gen = sum.byCategory.find((x) => x.category === '通識');
  assert.equal(must.credits, 3 + 4 + 1 + 3 + 4 + 3 + 3 + 2 + 3);
  assert.equal(elective.credits, 3);
  assert.equal(gen.credits, 2 + 2);
  assert.equal(sum.total, must.credits + elective.credits + gen.credits);
});

test('buildExample：各角色的學期分布不同', () => {
  const keysOf = (persona) => new Set(SampleCore.buildExample(catalog, persona).courses.map((c) => c.term));
  assert.deepEqual([...keysOf('A')].sort(), ['1-1', '1-2']);
  assert.deepEqual([...keysOf('B')].sort(), ['1-1', '1-2', '2-1']);
  assert.deepEqual([...keysOf('C')].sort(), ['1-1', '1-2']);
});

test('buildExample：系所、年級與學院由快照取得，並標示已完成設定', () => {
  const r = SampleCore.buildExample(catalog, 'C');
  assert.equal(r.settings.profileDept, 'TEIXB');
  assert.equal(r.settings.profileGrade, '2');
  assert.ok(r.settings.profileCollege, '應由快照取得學院代碼');
  assert.equal(r.settings.onboarded, true);
  assert.equal(r.settings.gradCredits, 128);
});

test('角色 A：期中 20，期末需要分數進入「注意」等級', () => {
  const r = SampleCore.buildExample(catalog, 'A');
  assert.deepEqual(r.grades.items.map((i) => i.score), ['20', '', '100']);
  assert.equal(r.settings.semesterLimits['1-1'], 20);
  const risk = RiskCore.assessRisk(r.grades.items, r.grades.passLine);
  assert.equal(risk.level, 'watch');
});

test('角色 B：期中 80，及格風險安全；目標 90，三個方案的已知分數相同，期末需要 94 分', () => {
  const r = SampleCore.buildExample(catalog, 'B');
  assert.deepEqual(r.grades.items.map((i) => i.score), ['80', '', '100']);
  const risk = RiskCore.assessRisk(r.grades.items, r.grades.passLine);
  assert.equal(risk.level, 'safe');
  assert.equal(r.target.target, 90);
  assert.equal(r.target.schemeNames.length, 3);
  assert.deepEqual(r.target.items.map((i) => i.weight), [30, 60, 10]);
  assert.deepEqual(r.target.items.map((i) => i.scores[0]), ['80', '', '100']);
  const cmp = TargetCore.compareSchemes(schemesOf(r.target), r.target.target);
  assert.deepEqual(cmp.results.map((x) => x.neededAvg), [94, 94, 94]);
});

test('角色 A：目標 60，方案 A 需要 74 分，與及格風險的「注意」一致', () => {
  const r = SampleCore.buildExample(catalog, 'A');
  assert.equal(r.target.target, 60);
  const cmp = TargetCore.compareSchemes(schemesOf(r.target), r.target.target);
  assert.equal(cmp.results[0].neededAvg, 74);
});

test('角色 C：目標 70，方案可以達成', () => {
  const r = SampleCore.buildExample(catalog, 'C');
  assert.equal(r.target.target, 70);
  const cmp = TargetCore.compareSchemes(schemesOf(r.target), r.target.target);
  assert.ok(cmp.results.every((x) => x.status === 'needed'));
});

test('角色 C：學期上限 8，一上學分 10 會超過上限', () => {
  const r = SampleCore.buildExample(catalog, 'C');
  assert.equal(r.settings.semesterLimits['1-1'], 8);
  assert.equal(creditsIn(r.courses, '1-1'), 10);
  assert.ok(creditsIn(r.courses, '1-1') > r.settings.semesterLimits['1-1']);
});

test('學分總覽：A 一上、一下都低於年級下限 10；B 每學期都在下限之上且未超過上限；C 一上超過上限', () => {
  const statusOf = (persona) => {
    const r = SampleCore.buildExample(catalog, persona);
    const a = AnalysisCore.analyze(r.courses, {
      settings: r.settings,
      deptCode: r.settings.profileDept,
      grade: r.settings.profileGrade,
      limit: r.settings.semesterLimits,
      gradCredits: r.settings.gradCredits
    });
    return { total: a.total, terms: a.terms.filter((t) => t.count > 0).map((t) => [t.key, t.credits, t.status, t.belowMin]) };
  };
  assert.deepEqual(statusOf('A').terms, [['1-1', 5, 'ok', true], ['1-2', 3, 'ok', true]]);
  assert.deepEqual(statusOf('B').terms, [['1-1', 10, 'ok', false], ['1-2', 12, 'ok', false], ['2-1', 11, 'ok', false]]);
  assert.deepEqual(statusOf('C').terms, [['1-1', 10, 'over', false], ['1-2', 3, 'ok', true]]);
  assert.equal(statusOf('A').total, 8);
  assert.equal(statusOf('B').total, 33);
  assert.equal(statusOf('C').total, 13);
});
