// 執行方式：npm test
// 驗證條件對應規劃.md 的 V-006-A ~ D
const test = require('node:test');
const assert = require('node:assert/strict');
const { assessRisk, validateThresholds, DEFAULT_THRESHOLDS } = require('../../core/risk.js');

const item = (name, weight, score) => ({ name, weight, score });

test('V-006-A：已取得分數足夠、需要分數在門檻內 → safe', () => {
  // 期中 60（30%）、出席 100（10%）→ 已取得 28；期末 60% 需要 (60−28)/0.6 = 53.3 → 54
  const r = assessRisk([item('期中', 30, 60), item('期末', 60, ''), item('出席', 10, 100)], 60);
  assert.equal(r.level, 'safe');
  assert.equal(r.neededAvg, 54);
});

test('V-006-B：需要分數超過 70 → watch（注意）', () => {
  // 期中 20（30%）→ 已取得 6；剩餘 70% 需要 (60−6)/0.7 = 77.1 → 78
  const r = assessRisk([item('期中', 30, 20), item('期末', 70, '')], 60);
  assert.equal(r.level, 'watch');
  assert.equal(r.neededAvg, 78);
  assert.match(r.message, /超過 70 分/);
});

test('V-006-C：需要分數超過 85 → danger（警告）', () => {
  // 期中 0 → 已取得 0；剩餘 70% 需要 60/0.7 = 85.7 → 86
  const r = assessRisk([item('期中', 30, 0), item('期末', 70, '')], 60);
  assert.equal(r.level, 'danger');
  assert.equal(r.neededAvg, 86);
});

test('V-006-D：即使剩餘項目都拿 100 分也無法及格 → failed', () => {
  // 期中 0（30%）已取得 0；期末 70% 尚未輸入。及格線 71：(71−0)/0.7 = 101.4 > 100
  const r = assessRisk([item('期中', 30, 0), item('期末', 70, '')], 71);
  assert.equal(r.level, 'failed');
  assert.match(r.message, /即使剩餘項目都拿 100 分/);
});

test('所有項目都已輸入、總分仍不足 → failed', () => {
  const r = assessRisk([item('期中', 30, 0), item('期末', 70, 0)], 60);
  assert.equal(r.level, 'failed');
});

test('邊界：需要恰好 100 分仍屬於 danger，不是 failed', () => {
  // 期中 0；期末 70% 尚未輸入；及格線 70 → 70/0.7 = 100
  const r = assessRisk([item('期中', 30, 0), item('期末', 70, '')], 70);
  assert.equal(r.level, 'danger');
  assert.equal(r.neededAvg, 100);
});

test('已達及格線 → achieved，不發出警告', () => {
  const r = assessRisk([item('期中', 80, 80), item('期末', 20, '')], 60);
  assert.equal(r.level, 'achieved');
});

test('尚未輸入任何分數 → no_data，不誤報', () => {
  const r = assessRisk([item('期中', 30, ''), item('期末', 70, '')], 60);
  assert.equal(r.level, 'no_data');
});

test('輸入錯誤（權重超過 100、分數超範圍）→ invalid，附上錯誤訊息', () => {
  assert.equal(assessRisk([item('A', 80, 50), item('B', 40, '')], 60).level, 'invalid');
  assert.equal(assessRisk([item('A', 30, 150)], 60).level, 'invalid');
});

test('門檻可以自訂', () => {
  const items = [item('期中', 30, 20), item('期末', 70, '')]; // 需要 78
  assert.equal(assessRisk(items, 60).level, 'watch');
  assert.equal(assessRisk(items, 60, { watch: 80, danger: 90 }).level, 'safe');
  assert.deepEqual(DEFAULT_THRESHOLDS, { watch: 70, danger: 85 });
});

test('門檻驗證：預設值有效；超出 0–100、留空、注意不小於警告 → 回傳錯誤', () => {
  assert.equal(validateThresholds({ watch: 70, danger: 85 }), null);
  assert.equal(validateThresholds({ watch: 0, danger: 100 }), null);
  assert.match(validateThresholds({ watch: 101, danger: 85 }), /「注意」門檻必須介於 0–100/);
  assert.match(validateThresholds({ watch: 70, danger: '' }), /「警告」門檻必須介於 0–100/);
  assert.match(validateThresholds({ watch: 85, danger: 85 }), /必須小於/);
  assert.match(validateThresholds({ watch: 90, danger: 80 }), /必須小於/);
});
