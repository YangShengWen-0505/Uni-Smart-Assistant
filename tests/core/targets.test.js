// 執行方式：npm test
// 驗證條件對應規劃.md 的 V-004-A ~ D
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../../core/targets.js');

const scheme = (name, weights, scores) => ({
  name,
  items: [
    { name: '期中考', weight: weights[0], score: scores[0] },
    { name: '期末考', weight: weights[1], score: scores[1] },
    { name: '出席', weight: weights[2], score: scores[2] },
  ],
});

test('V-004-A：目標 90，期中 80（30%）、出席 100（10%）→ 期末需 94 分', () => {
  const r = T.compareSchemes([scheme('方案 A', [30, 60, 10], [80, '', 100])], 90);
  assert.equal(r.results[0].status, 'needed');
  assert.equal(r.results[0].neededAvg, 94); // (90 − 34) / 0.6 = 93.33 → 無條件進位
  assert.equal(r.results[0].earned, 34);
});

test('V-004-B：同樣的分數，不同權重的方案需要的分數不同', () => {
  const r = T.compareSchemes([
    scheme('方案 A', [30, 60, 10], [80, '', 100]),
    scheme('方案 B', [50, 40, 10], [80, '', 100]), // earned = 40 + 10 = 50，期末 40% → 需 100 分
  ], 90);
  assert.equal(r.results[0].neededAvg, 94);
  assert.equal(r.results[1].neededAvg, 100);
  assert.deepEqual(T.easiestSchemes(r.results), ['方案 A']);
});

test('已達目標：status 為 achieved，且不列入最省力方案', () => {
  const twoItems = { name: '方案 A', items: [{ name: '期中考', weight: 80, score: 80 }, { name: '期末考', weight: 20, score: '' }] };
  const r = T.compareSchemes([twoItems], 60); // 80 × 80% = 64 ≥ 60
  assert.equal(r.results[0].status, 'achieved');
  assert.deepEqual(T.easiestSchemes(r.results), []);
});

test('V-004-C：即使剩餘項目 100 分也達不到目標 → impossible', () => {
  const r = T.compareSchemes([scheme('方案 A', [30, 60, 10], [40, '', 50])], 100);
  assert.equal(r.results[0].status, 'impossible');
});

test('V-004-D：目標超出範圍、目標留空 → 整體錯誤', () => {
  assert.match(T.compareSchemes([], 120).error, /0–100/);
  assert.match(T.compareSchemes([], '').error, /請輸入目標分數/);
});

test('單一方案設定錯誤（權重超過 100）只影響該方案，其他方案仍會計算', () => {
  const bad = { name: '錯誤方案', items: [{ name: 'A', weight: 70, score: '' }, { name: 'B', weight: 50, score: '' }] };
  const good = scheme('方案 A', [30, 60, 10], [80, '', 100]);
  const r = T.compareSchemes([bad, good], 90);
  assert.match(r.results[0].error, /不可超過 100%/);
  assert.equal(r.results[1].neededAvg, 94);
  assert.equal(r.results[0].name, '錯誤方案');
});

test('easiestSchemes：多個方案需要相同分數時全部列出', () => {
  const r = T.compareSchemes([
    scheme('方案 A', [30, 60, 10], [80, '', 100]),
    scheme('方案 B', [30, 60, 10], [80, '', 100]),
  ], 90);
  assert.deepEqual(T.easiestSchemes(r.results), ['方案 A', '方案 B']);
});
