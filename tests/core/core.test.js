// 執行方式：npm test
// 驗證條件對應規劃.md 第 3 章（V-001-A、V-001-B、V-003-A ~ D）
const test = require('node:test');
const assert = require('node:assert/strict');
const { summarizeCredits, validateCourse } = require('../../core/credits.js');
const { requiredScore, validateGrades } = require('../../core/grades.js');

// ---------- US-001 / US-002：學分統計 ----------

test('V-001-A：微積分(必修3)+統計學(必修3)+心理學(通識2) → 必修6、選修0、通識2、總計8', () => {
  const courses = [
    { name: '微積分', category: '必修', credits: 3 },
    { name: '統計學', category: '必修', credits: 3 },
    { name: '心理學', category: '通識', credits: 2 },
  ];
  const s = summarizeCredits(courses);
  assert.equal(s.total, 8);
  const get = (c) => s.byCategory.find((x) => x.category === c);
  assert.equal(get('必修').credits, 6);
  assert.equal(get('選修').credits, 0);
  assert.equal(get('通識').credits, 2);
  assert.equal(get('必修').percent, 75);
  assert.equal(get('通識').percent, 25);
});

test('V-001-B：沒有任何通識課 → 無錯誤，通識顯示 0 學分與 0%', () => {
  const courses = [{ name: '微積分', category: '必修', credits: 3 }];
  const s = summarizeCredits(courses);
  const tong = s.byCategory.find((x) => x.category === '通識');
  assert.ok(tong, '通識類別仍需列出');
  assert.equal(tong.credits, 0);
  assert.equal(tong.percent, 0);
});

test('沒有任何課程 → 總計 0、所有百分比 0，不會除以零', () => {
  const s = summarizeCredits([]);
  assert.equal(s.total, 0);
  assert.ok(s.byCategory.every((x) => x.percent === 0));
});

test('未知類別會自動新增一列，不會遺失學分', () => {
  const s = summarizeCredits([{ name: '程式設計', category: '專業選修', credits: 4 }]);
  assert.equal(s.total, 4);
  assert.equal(s.byCategory.find((x) => x.category === '專業選修').credits, 4);
});

test('validateCourse：名稱空白、學分非數字、學分為負數都要回報錯誤', () => {
  assert.equal(validateCourse({ name: '', category: '必修', credits: 3 }), '請輸入課程名稱');
  assert.equal(validateCourse({ name: 'A', category: '必修', credits: 'abc' }), '學分必須是數字');
  assert.equal(validateCourse({ name: 'A', category: '必修', credits: -1 }), '學分不可為負數');
  assert.equal(validateCourse({ name: 'A', category: '必修', credits: 3 }), null);
});

// ---------- US-003：及格所需分數 ----------

const sampleItems = (overrides = {}) => [
  { name: '期中考', weight: 30, score: 60 },
  { name: '期末考', weight: 60, score: '' },
  { name: '出席', weight: 10, score: 100 },
];

test('V-003-A：期中60(30%)、出席100(10%)，及格線60 → 期末需 54 分', () => {
  const r = requiredScore(sampleItems(), 60);
  assert.equal(r.status, 'needed');
  assert.equal(r.neededAvg, 54); // (60-28)/0.6 = 53.33 → 無條件進位
  assert.equal(r.earned, 28);
  assert.equal(r.remainingWeight, 60);
});

test('V-003-B：已取得分數已達及格線 → 顯示已達及格（achieved）', () => {
  const items = [
    { name: '期中考', weight: 80, score: 80 }, // 80 × 80% = 64 ≥ 60
    { name: '期末考', weight: 20, score: '' },
  ];
  const r = requiredScore(items, 60);
  assert.equal(r.status, 'achieved');
  assert.equal(r.earned, 64);
});

test('V-003-C：剩餘項目即使 100 分也無法及格 → impossible', () => {
  const items = [
    { name: '期中考', weight: 40, score: 0 },
    { name: '期末考', weight: 60, score: '' },
  ];
  const r = requiredScore(items, 70); // 還差 70 分，但期末 60% 最多只能再拿 60 分
  assert.equal(r.status, 'impossible');
});

test('V-003-C2：所有項目都已輸入但仍未達及格線 → impossible', () => {
  const items = [{ name: '期末考', weight: 100, score: 50 }];
  assert.equal(requiredScore(items, 60).status, 'impossible');
});

test('剛好 100 分才能及格時（浮點誤差不應誤判為無法及格）', () => {
  const items = [
    { name: '期中考', weight: 40, score: 0 },
    { name: '期末考', weight: 60, score: '' },
  ];
  const r = requiredScore(items, 60); // 期末需 100 分
  assert.equal(r.status, 'needed');
  assert.equal(r.neededAvg, 100);
});

test('V-003-D：分數超過 100、權重加總超過 100、及格線為空 → 回報錯誤', () => {
  assert.match(validateGrades([{ name: '期中', weight: 30, score: 120 }], 60), /分數必須介於 0–100/);
  assert.match(
    validateGrades([{ name: 'A', weight: 60, score: '' }, { name: 'B', weight: 60, score: '' }], 60),
    /不可超過 100%/
  );
  assert.match(validateGrades([{ name: 'A', weight: 30, score: '' }], ''), /及格線/);
  assert.equal(validateGrades(sampleItems(), 60), null);
});
