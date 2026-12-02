// 執行方式：npm test
// v1.27：通識課程架構（114 學年度入學、日間學制）的統計
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../../core/general-ed.js');

function course(name, credits, domainCodes) {
  return { name, credits, domainCodes };
}

test('架構：基本知能與通識核心各 12 學分，領域有人文、社會、科學', () => {
  const names = G.GROUPS.map((g) => g.name);
  assert.deepEqual(names, ['基本知能', '通識核心']);
  assert.equal(G.GROUPS[0].required, 12);
  assert.equal(G.GROUPS[1].required, 12);
  const core = G.GROUPS[1].subgroups.map((s) => s.name);
  assert.deepEqual(core, ['大一必修', '人文領域', '社會領域', '科學領域']);
});

test('沒有領域代碼的課（手動新增）不計入通識統計', () => {
  const r = G.summarize([{ name: '手動課', credits: 3 }, course('空陣列', 2, [])]);
  assert.equal(r.groups[0].credits, 0);
  assert.equal(r.groups[1].credits, 0);
  assert.deepEqual(r.warnings, []);
});

test('領域至少 2 學分：只修 1 學分的人文，未達標', () => {
  const r = G.summarize([course('文學經典', 1, ['A02'])]);
  const hum = r.groups[1].subgroups.find((s) => s.name === '人文領域');
  assert.equal(hum.credits, 1);
  assert.equal(hum.met, false);
  assert.equal(hum.min, 2);
});

test('領域達到至少 2 學分即達標，並列出各學門', () => {
  const r = G.summarize([course('文學經典', 2, ['A02']), course('歷史與文化', 2, ['A05'])]);
  const hum = r.groups[1].subgroups.find((s) => s.name === '人文領域');
  assert.equal(hum.met, true);
  assert.equal(hum.credits, 4);
  assert.equal(hum.items.filter((i) => i.covered).length, 2);
});

test('學門上限：同一學門超過兩科或四學分時標示超過並出現提醒', () => {
  const r = G.summarize([
    course('文學經典 A', 2, ['A02']),
    course('文學經典 B', 2, ['A02']),
    course('文學經典 C', 2, ['A02'])
  ]);
  const hum = r.groups[1].subgroups.find((s) => s.name === '人文領域');
  assert.equal(hum.over, true);
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], /文學經典/);
});

test('學門上限沒有超過時不提醒（兩科、四學分）', () => {
  const r = G.summarize([course('文學經典', 2, ['A02']), course('歷史與文化', 2, ['A05'])]);
  assert.deepEqual(r.warnings, []);
});

test('基本知能：語文表達（中文、外文）與學習、課外活動的學分分開計算', () => {
  const r = G.summarize([
    course('中國語文能力表達', 2, ['A04']),
    course('大學英文', 4, ['A06']),
    course('大學學習', 1, ['A18']),
    course('社團學習與實作', 1, ['A15'])
  ]);
  const base = r.groups[0];
  assert.equal(base.credits, 8);
  const lang = base.subgroups.find((s) => s.name === '語文表達');
  assert.equal(lang.credits, 6);
  assert.equal(lang.met, true, '語文表達沒有最低學分，只要有修到即視為有修');
});

test('大一必修：人工智慧導論與探索永續算在通識核心的大一必修', () => {
  const r = G.summarize([course('人工智慧導論', 1, ['A16']), course('探索永續', 1, ['A17'])]);
  const first = r.groups[1].subgroups.find((s) => s.name === '大一必修');
  assert.equal(first.credits, 2);
  assert.equal(r.groups[1].credits, 2);
});

test('大類合計：同一門課跨多個領域時，大類內只計一次', () => {
  const r = G.summarize([course('跨領域課', 3, ['A02', 'A09'])]);
  assert.equal(r.groups[1].credits, 3);
  const hum = r.groups[1].subgroups.find((s) => s.name === '人文領域');
  const soc = r.groups[1].subgroups.find((s) => s.name === '社會領域');
  assert.equal(hum.credits, 3);
  assert.equal(soc.credits, 3);
});
