// 執行方式：npm test
// v1.29：各學期 GPA 趨勢、畢業條件檢查清單、下學期規劃建議
const test = require('node:test');
const assert = require('node:assert/strict');
const GPA = require('../../core/gpa.js');
const GE = require('../../core/general-ed.js');
const PL = require('../../core/planning.js');

// ---------- 各學期 GPA 趨勢 ----------

test('趨勢：依學期排序，未排入學期放最後，沒有最終成績的學期為 null', () => {
  const rows = GPA.trendByTerm([
    { term: '2-1', score: 80, credits: 3 },
    { term: '1-1', score: null, credits: 2 },
    { term: '', score: 90, credits: 2 },
    { term: '1-2', score: 60, credits: 3 }
  ], GPA.DEFAULT_SCALE);
  assert.deepEqual(rows.map((r) => r.term), ['1-1', '1-2', '2-1', '']);
  assert.equal(rows[0].gpa, null);
  assert.equal(rows[0].pending, 1);
  assert.equal(rows[1].gpa, 1.7);   // 60 → C-
  assert.equal(rows[2].gpa, 3.7);   // 80 → A-
  assert.equal(rows[3].gpa, 4.3);   // 90 → A+
});

test('趨勢：同一學期多科依學分加權', () => {
  const rows = GPA.trendByTerm([
    { term: '1-1', score: 90, credits: 3 },   // A+ 4.3
    { term: '1-1', score: 80, credits: 1 }    // A- 3.7
  ], GPA.DEFAULT_SCALE);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].gpa, 4.15);            // (4.3*3 + 3.7*1) / 4
});

// ---------- 畢業條件檢查清單 ----------

test('檢查清單：畢業學分未設定時為 unset；類別沒有目標也是 unset', () => {
  const r = PL.graduationChecklist({
    total: 10,
    gradCredits: null,
    byCategory: [{ category: '必修', credits: 6 }],
    categoryTargets: {}
  });
  const grad = r.items.find((x) => x.label === '畢業總學分');
  assert.equal(grad.status, 'unset');
  assert.equal(r.unset, r.items.length);   // 沒有任何通識資料、沒有任何目標
});

test('檢查清單：類別目標達標與未達標', () => {
  const r = PL.graduationChecklist({
    total: 10,
    gradCredits: 128,
    byCategory: [{ category: '必修', credits: 6 }, { category: '選修', credits: 4 }],
    categoryTargets: { 必修: 8, 選修: 4 }
  });
  assert.equal(r.items.find((x) => x.label === '畢業總學分').status, 'unmet');
  assert.equal(r.items.find((x) => x.label === '必修學分目標').status, 'unmet');
  assert.match(r.items.find((x) => x.label === '必修學分目標').detail, /還差 2/);
  assert.equal(r.items.find((x) => x.label === '選修學分目標').status, 'met');
});

test('檢查清單：通識項目依真實的通識摘要判斷（語文 2 學分、外語 8 學分…）', () => {
  const general = GE.summarize([
    { name: '中文表達', credits: 2, domainCodes: ['A04'] },
    { name: '人文一', credits: 2, domainCodes: ['A02'] }
  ]);
  const r = PL.graduationChecklist({ total: 4, gradCredits: null, byCategory: [], categoryTargets: {}, general });
  assert.equal(r.items.find((x) => x.label.startsWith('通識：中國語文能力表達')).status, 'met');
  assert.equal(r.items.find((x) => x.label.startsWith('通識：外國語文')).status, 'unmet');
  assert.equal(r.items.find((x) => x.label === '通識：人文領域（至少 2 學分）').status, 'met');
  assert.equal(r.items.find((x) => x.label === '通識：社會領域（至少 2 學分）').status, 'unmet');
});

// ---------- 下學期規劃建議 ----------

test('規劃建議：通識缺口優先，依每學期上限分配，超出的列為 deferred', () => {
  const general = GE.summarize([]);
  const r = PL.termAdvice({
    total: 0,
    gradCredits: 128,
    byCategory: [],
    categoryTargets: {},
    general,
    capacity: 10
  });
  assert.equal(r.remainingTotal, 128);
  assert.equal(r.capacity, 10);
  assert.equal(r.suggestions[0].label, '通識：中國語文能力表達（中國語文 2 學分）');
  assert.equal(r.suggestions[0].suggested, 2);
  assert.equal(r.suggestions[1].suggested, 8);
  assert.equal(r.suggestions[2].suggested, 0);
  const total = r.suggestions.reduce((n, x) => n + x.suggested, 0);
  assert.equal(total, 10);
  // 通識總需求 = 基本知能 12 + 通識核心 12 = 24，這學期分到 10，其餘 14 延後
  assert.equal(r.deferred, 14);
});

test('規劃建議：通識核心的「未指定學門」學分只扣掉核心內的具體缺口', () => {
  const general = GE.summarize([
    { name: 'AI', credits: 1, domainCodes: ['A16'] },
    { name: '永續', credits: 1, domainCodes: ['A17'] },
    { name: '人文', credits: 2, domainCodes: ['A02'] },
    { name: '社會', credits: 2, domainCodes: ['A09'] },
    { name: '科學', credits: 2, domainCodes: ['A01'] }
  ]);
  const r = PL.termAdvice({ total: 0, gradCredits: null, byCategory: [], categoryTargets: {}, general, capacity: null });
  const free = r.suggestions.find((x) => x.label === '通識核心（未指定學門的學分）');
  assert.ok(free, '應列出未指定學門的學分');
  assert.equal(free.need, 4);   // 12 - 8 已修
});

test('規劃建議：有通識摘要時，「通識」類別目標不重複計算；未設定上限時不分配', () => {
  const general = GE.summarize([]);
  const r = PL.termAdvice({
    total: 50,
    gradCredits: null,
    byCategory: [{ category: '必修', credits: 50 }],
    categoryTargets: { 必修: 60, 通識: 28 },
    general,
    capacity: null
  });
  assert.equal(r.suggestions.some((x) => x.label === '通識（類別目標）'), false);
  const req = r.suggestions.find((x) => x.label === '必修（類別目標）');
  assert.equal(req.need, 10);
  assert.equal(req.suggested, 10);
  assert.ok(r.notes.some((n) => n.includes('尚未設定每學期學分上限')));
});
