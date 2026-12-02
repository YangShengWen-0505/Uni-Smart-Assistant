// 執行方式：npm test
// 原始需求：故事 1（學分占比、荒廢提醒、學期上限）、角色 C（四年修課規劃）、故事 2（各項目各需要多少）
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../../core/planner.js');
const G = require('../../core/grades.js');

const on = { countForeignLanguageAsGeneralEd: true };

const course = (name, category, credits, term) => ({ name, category, credits, term: term || '' });

// ---------- 學期上限（原始故事 1：符合本學期學生上限） ----------

test('學期上限：留空表示未設定；1–40 之間有效；其他值回傳錯誤', () => {
  assert.deepEqual(P.parseLimit(''), { value: null });
  assert.deepEqual(P.parseLimit(25), { value: 25 });
  assert.match(P.parseLimit(0).error, /1–40/);
  assert.match(P.parseLimit(50).error, /1–40/);
});

test('學期學分統計：未設定上限時狀態為 unset，設定後超過會標示 over', () => {
  const courses = [course('微積分', '必修', 3, '1-1'), course('統計學', '必修', 3, '1-1'), course('心理學', '通識', 2, '1-2')];
  const unset = P.termSummary(courses, null);
  assert.equal(unset[0].credits, 6);
  assert.equal(unset[0].status, 'unset');

  const limited = P.termSummary(courses, 5);
  assert.equal(limited[0].status, 'over');
  assert.equal(limited[1].status, 'ok');
  assert.equal(limited[2].status, 'ok'); // 二上沒有課也要顯示（0 學分，未超過）
  assert.equal(limited[2].credits, 0);
});

test('未排入學期的課程會被列出', () => {
  const courses = [course('A', '必修', 3, ''), course('B', '必修', 3, '2-1'), course('C', '選修', 2, '9-9')];
  assert.equal(P.unscheduled(courses).length, 2);
});

// ---------- 荒廢某一類課程（原始故事 1：確認沒有荒廢某一類課程） ----------

test('提醒：沒有任何通識課時，提示尚未修習通識（不是錯誤訊息）', () => {
  const w = P.warnings([course('微積分', '必修', 3, '1-1')], null, { settings: on });
  assert.ok(w.some((m) => m.includes('尚未修習任何「通識」')));
  assert.ok(w.some((m) => m.includes('尚未修習任何「選修」')));
  assert.ok(!w.some((m) => m.includes('必修')));
});

test('提醒：超過學期上限會列出該學期', () => {
  const w = P.warnings([course('A', '必修', 3, '1-1'), course('B', '通識', 2, '1-1')], 4, { settings: on });
  assert.ok(w.some((m) => m.includes('一上 學分 5，超過上限 4 學分')));
});

test('提醒：沒有課程時不誤報超過或未排入', () => {
  const w = P.warnings([], 20, { settings: on });
  assert.ok(!w.some((m) => m.includes('超過')));
  assert.ok(!w.some((m) => m.includes('未排入')));
});

test('提醒：外語計入通識關閉時，英文課不會被算作通識', () => {
  const english = { name: '英文', category: '通識', credits: 2, term: '1-1', generalEd: true, domainCodes: ['A06'], required: '必' };
  const w = P.warnings([english], null, { settings: { countForeignLanguageAsGeneralEd: false } });
  assert.ok(w.some((m) => m.includes('尚未修習任何「通識」')));
});

// ---------- 故事 2：各項目個別需要多少（原本只算平均） ----------

test('各項目個別需要分數：其他未輸入項目以假設分數計算', () => {
  // 期中、期末皆未輸入（30%、60%），出席 100 分（10%），及格 60
  // 已取得 10；剩餘 90%。假設其他未輸入項目都拿 60 分：
  //   期中 = (60−10−60×60/100)/0.3 = 14/0.3 = 46.7 → 47
  //   期末 = (60−10−60×30/100)/0.6 = 32/0.6 = 53.3 → 54
  // 驗算：10 + 47×0.3 + 60×0.6 = 60.1 ≥ 60；10 + 60×0.3 + 54×0.6 = 60.4 ≥ 60
  const items = [
    { name: '期中考', weight: 30, score: '' },
    { name: '期末考', weight: 60, score: '' },
    { name: '出席', weight: 10, score: 100 },
  ];
  const r = G.perItemRequired(items, 60, 60);
  assert.equal(r.status, 'needed');
  assert.equal(r.items.find((x) => x.name === '期中考').neededScore, 47);
  assert.equal(r.items.find((x) => x.name === '期末考').neededScore, 54);
});

test('各項目個別需要分數：假設其他項目 0 分時，超過 100 分的項目標示無法及格', () => {
  const items = [
    { name: '期中考', weight: 30, score: '' },
    { name: '期末考', weight: 60, score: '' },
    { name: '出席', weight: 10, score: 100 },
  ];
  const r = G.perItemRequired(items, 60, 0);
  const mid = r.items.find((x) => x.name === '期中考');
  assert.equal(mid.impossible, true);
  assert.equal(mid.neededScore, null);
  assert.equal(r.items.find((x) => x.name === '期末考').neededScore, 84); // (60−10)/0.6 = 83.3 → 84
});

test('各項目個別需要分數：已達及格線時回傳 achieved', () => {
  const items = [{ name: '期中考', weight: 80, score: 80 }, { name: '期末考', weight: 20, score: '' }];
  assert.equal(G.perItemRequired(items, 60, 50).status, 'achieved');
});

test('各項目個別需要分數：假設分數超出範圍回傳錯誤', () => {
  const items = [{ name: '期中考', weight: 30, score: '' }];
  assert.match(G.perItemRequired(items, 60, 120).error, /0–100/);
  assert.match(G.perItemRequired(items, 60, '').error, /0–100/);
});

test('termSummary：學期上限可依學期分別設定（物件）；未列出的學期視為未設定', () => {
  const courses = [
    { name: 'A', term: '1-1', category: '必修', credits: 6 },
    { name: 'B', term: '1-2', category: '必修', credits: 6 }
  ];
  const terms = P.termSummary(courses, { "1-1": 5, '1-2': 8 }, { grade: '1' });
  const t11 = terms.find((t) => t.key === '1-1');
  const t12 = terms.find((t) => t.key === '1-2');
  const t21 = terms.find((t) => t.key === '2-1');
  assert.equal(t11.status, 'over');
  assert.equal(t11.limit, 5);
  assert.equal(t12.status, 'ok');
  assert.equal(t12.limit, 8);
  assert.equal(t21.status, 'unset');
});

test('warnings：每學期依各自的上限提醒', () => {
  const courses = [{ name: 'A', term: '1-1', category: '必修', credits: 6 }];
  const w = P.warnings(courses, { '1-1': 5 }, { grade: '1' });
  assert.ok(w.some((m) => m.includes('超過上限 5')));
  const w2 = P.warnings(courses, { '1-1': 8 }, { grade: '1' });
  assert.ok(!w2.some((m) => m.includes('超過上限')));
});
