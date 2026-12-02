// 執行方式：npm test
// v1.24：GPA 換算、每科成績摘要、棄保模擬、學期健康度、停修建議與 A+ 目標分數
const test = require('node:test');
const assert = require('node:assert/strict');
const GPA = require('../../core/gpa.js');
const CG = require('../../core/courseGrades.js');
const STRAT = require('../../core/strategy.js');
const HEALTH = require('../../core/health.js');
const RISK = require('../../core/risk.js');

// ---------- GPA ----------

test('letterFor：分數對應等第與積點，邊界正確', () => {
  assert.deepEqual(GPA.letterFor(90), { letter: 'A+', gp: 4.3 });
  assert.deepEqual(GPA.letterFor(89.5), { letter: 'A', gp: 4.0 });
  assert.deepEqual(GPA.letterFor(60), { letter: 'C-', gp: 1.7 });
  assert.deepEqual(GPA.letterFor(59.9), { letter: 'F', gp: 0 });
  assert.equal(GPA.letterFor(''), null);
  assert.equal(GPA.letterFor(null), null);
});

test('gpaOf：學分加權平均，忽略沒有分數的課', () => {
  assert.equal(GPA.gpaOf([{ score: 90, credits: 3 }, { score: 60, credits: 3 }]).gpa, 3);
  const r = GPA.gpaOf([{ score: 90, credits: 3 }, { score: null, credits: 2 }]);
  assert.equal(r.gpa, 4.3);
  assert.equal(r.count, 1);
  assert.equal(GPA.gpaOf([{ score: 85, credits: 4 }, { score: 80, credits: 2 }]).gpa, 3.9);
  assert.equal(GPA.gpaOf([]).gpa, null);
});

test('normalizeScale：排序、檢查下限與缺少 0 分列', () => {
  const ok = GPA.normalizeScale([{ letter: 'F', min: 0, gp: 0 }, { letter: 'A', min: 85, gp: 4 }]);
  assert.equal(ok.value[0].letter, 'A');
  assert.match(GPA.normalizeScale([{ letter: 'A', min: 60, gp: 4 }]).error, /0/);
  assert.match(GPA.normalizeScale([{ letter: 'A', min: 101, gp: 4 }, { letter: 'F', min: 0, gp: 0 }]).error, /0–100/);
  assert.ok(GPA.normalizeScale([]).error);
});

test('meetsThreshold：與門檻比對', () => {
  assert.deepEqual(GPA.meetsThreshold(3.85, 3.5), { ok: true, diff: 0.35 });
  assert.equal(GPA.meetsThreshold(3.2, 3.5).ok, false);
  assert.equal(GPA.meetsThreshold(null, 3.5).ok, false);
});

// ---------- 每科成績摘要 ----------

test('summarize：沒有成績時 hasScores 為 false', () => {
  assert.equal(CG.summarize({ name: 'A', credits: 3 }).hasScores, false);
  const s = CG.summarize({ name: 'A', credits: 3, grades: CG.defaultGrades() });
  assert.equal(s.hasScores, false);
});

test('summarize：部分輸入時計算目前平均與還需分數', () => {
  const course = {
    name: '微積分', credits: 3,
    grades: { passLine: 60, items: [
      { name: '期中考', weight: 30, score: 60 },
      { name: '期末考', weight: 60, score: '' },
      { name: '出席', weight: 10, score: '' }
    ] }
  };
  const s = CG.summarize(course);
  assert.equal(s.hasScores, true);
  assert.equal(s.earned, 18);
  assert.equal(s.enteredWeight, 30);
  assert.equal(s.currentAvg, 60);
  assert.equal(s.status, 'needed');
  assert.equal(s.neededAvg, 60);
  assert.equal(s.final, null);
  assert.equal(s.letter, null);
});

test('summarize：權重全部輸入後算出最終成績與等第', () => {
  const course = {
    name: '工程數學', credits: 3,
    grades: { passLine: 60, items: [
      { name: '期中考', weight: 30, score: 80 },
      { name: '期末考', weight: 60, score: 70 },
      { name: '出席', weight: 10, score: 100 }
    ] }
  };
  const s = CG.summarize(course);
  assert.equal(s.final, 76);
  assert.equal(s.letter, 'B');
  assert.equal(s.gp, 3);
  assert.equal(s.status, 'achieved');
  assert.equal(CG.estimatedScore(s), 76);
});

test('summarize：即使剩餘項目都 100 分也無法及格', () => {
  const course = {
    name: '難課', credits: 2,
    grades: { passLine: 60, items: [
      { name: '期中考', weight: 50, score: 10 },
      { name: '期末考', weight: 50, score: '' }
    ] }
  };
  assert.equal(CG.summarize(course).status, 'impossible');
});

test('summarize：權重加總超過 100 時回傳錯誤', () => {
  const course = {
    name: '錯誤課', credits: 2,
    grades: { passLine: 60, items: [{ name: 'A', weight: 70, score: 50 }, { name: 'B', weight: 60, score: '' }] }
  };
  assert.match(CG.summarize(course).error, /不可超過 100/);
});

// ---------- 棄保模擬 ----------

function fullCourse(name, credits, category, score) {
  return { name, credits, category, grades: { passLine: 60, items: [{ name: '總成績', weight: 100, score }] } };
}

test('priorityOf：必修或 3 學分以上為高，2 學分為中，其餘為低', () => {
  assert.equal(STRAT.priorityOf('必修', 2), 'high');
  assert.equal(STRAT.priorityOf('選修', 3), 'high');
  assert.equal(STRAT.priorityOf('選修', 2), 'mid');
  assert.equal(STRAT.priorityOf('通識', 1), 'low');
});

test('dropSimulation：計算當掉後的 GPA 與排序（學分高、必修的優先保住）', () => {
  const courses = [
    fullCourse('微積分', 3, '必修', 90),
    fullCourse('通識英文', 2, '通識', 60),
    fullCourse('體育', 1, '選修', 80),
    { name: '沒成績', credits: 3, category: '必修' }
  ];
  const r = STRAT.dropSimulation(courses);
  assert.equal(r.scoredCount, 3);
  assert.equal(r.unscoredCount, 1);
  // 基準：(4.3*3 + 1.7*2 + 3.7*1) / 6 = 3.33
  assert.equal(r.baseGpa, 3.33);
  assert.equal(r.rows[0].name, '微積分');
  assert.equal(r.rows[0].priority, 'high');
  assert.equal(r.rows[0].creditsLost, 3);
  // 當掉微積分：(1.7*2 + 3.7*1) / 6 = 1.18
  assert.equal(r.rows[0].gpaIfDropped, 1.18);
  assert.equal(r.rows[0].deltaGpa, 2.15);
  assert.equal(r.rows[1].name, '通識英文');
  assert.equal(r.rows[1].priority, 'mid');
  assert.equal(r.rows[2].name, '體育');
  assert.equal(r.rows[2].priority, 'low');
});

test('dropSimulation：沒有任何成績時回傳空列', () => {
  const r = STRAT.dropSimulation([{ name: 'A', credits: 3, category: '必修' }]);
  assert.equal(r.baseGpa, null);
  assert.equal(r.rows.length, 0);
  assert.equal(r.unscoredCount, 1);
});

// ---------- 學期健康度 ----------

test('barText：百分比轉成 10 格文字長條圖', () => {
  assert.equal(HEALTH.barText(80), '■■■■■■■■□□');
  assert.equal(HEALTH.barText(40), '■■■■□□□□□□');
  assert.equal(HEALTH.barText(0), '□□□□□□□□□□');
  assert.equal(HEALTH.barText(100), '■■■■■■■■■■');
  assert.equal(HEALTH.barText(150), '■■■■■■■■■■');
  assert.equal(HEALTH.barText('abc'), '□□□□□□□□□□');
});

test('commentFor：85 以上學霸模式、60–65 低空飛過危險區', () => {
  assert.match(HEALTH.commentFor(90).text, /學霸模式/);
  assert.match(HEALTH.commentFor(85).text, /學霸模式/);
  assert.match(HEALTH.commentFor(62).text, /低空飛過危險區/);
  assert.equal(HEALTH.commentFor(62).tone, 'attn');
  assert.match(HEALTH.commentFor(65).text, /低空飛過危險區/);
  assert.match(HEALTH.commentFor(59).text, /未達及格線/);
  assert.match(HEALTH.commentFor(70).text, /表現穩定/);
  assert.equal(HEALTH.commentFor(null), null);
});

test('weightedAverage：以學分加權，忽略沒有分數的課', () => {
  const avg = HEALTH.weightedAverage([
    { credits: 3, currentAvg: 90 },
    { credits: 1, currentAvg: 70 },
    { credits: 2, currentAvg: null }
  ]);
  assert.equal(avg, 85);
  assert.equal(HEALTH.weightedAverage([]), null);
});

test('graduationLine：畢業學分進度與還差幾分', () => {
  const g = HEALTH.graduationLine(70, 128);
  assert.equal(g.left, 58);
  assert.match(g.text, /還差 58 學分/);
  assert.match(HEALTH.graduationLine(130, 128).text, /已達畢業學分/);
  assert.equal(HEALTH.graduationLine(10, null), null);
});

test('categoryLines：有目標時顯示還差幾分，沒有目標時只顯示占比', () => {
  const lines = HEALTH.categoryLines(
    [{ category: '必修', credits: 30, percent: 60 }, { category: '通識', credits: 10, percent: 20 }],
    { 必修: 60 }
  );
  assert.equal(lines[0].percent, 50);
  assert.match(lines[0].text, /還差 30 學分/);
  assert.equal(lines[1].percent, 20);
  assert.match(lines[1].text, /未設定目標/);
  assert.match(HEALTH.categoryLines([{ category: '必修', credits: 70, percent: 100 }], { 必修: 60 })[0].text, /已達目標/);
});

// ---------- 停修建議與 A+ 目標 ----------

test('withdrawalAdvice：只有無法及格（failed）時提供二退建議', () => {
  assert.equal(RISK.withdrawalAdvice('failed'), RISK.WITHDRAW_ADVICE);
  assert.match(RISK.WITHDRAW_ADVICE, /期中停修（二退）/);
  assert.equal(RISK.withdrawalAdvice('danger'), null);
  assert.equal(RISK.withdrawalAdvice('safe'), null);
});

test('targetRequirement：達到 A+（90 分）需要剩餘項目平均幾分', () => {
  const items = [{ name: '期中', weight: 40, score: 80 }, { name: '期末', weight: 60, score: '' }];
  const r = RISK.targetRequirement(items, 90);
  assert.equal(r.status, 'needed');
  assert.equal(r.neededAvg, 97);
  const impossible = RISK.targetRequirement([{ name: 'A', weight: 50, score: 50 }, { name: 'B', weight: 50, score: '' }], 90);
  assert.equal(impossible.status, 'impossible');
  assert.match(RISK.targetRequirement([{ name: 'A', weight: 120, score: 1 }], 90).error, /0–100/);
});
