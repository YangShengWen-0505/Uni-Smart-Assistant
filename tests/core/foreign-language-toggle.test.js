// 執行方式：npm test
// 「外語領域（英文課）是否計入通識」開關（Q-08）
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../core/lookup.js');
const { summarizeCredits } = require('../../core/credits.js');

const english = {
  name: '英文（一）', category: '必修', credits: 2, required: '必', generalEd: true, domainCodes: ['A06'],
};

const literature = {
  name: '文學名篇選讀', category: '必修', credits: 2, required: '必', generalEd: true, domainCodes: ['A02'],
};

const mixed = {
  name: '跨領域英文', category: '選修', credits: 2, required: '選', generalEd: true, domainCodes: ['A06', 'A02'],
};

const regular = { name: '統計學', category: '必修', credits: 4, required: '必' };

test('預設（未設定）：英文課仍歸為通識，行為與開關出現前一致', () => {
  assert.equal(L.effectiveCategory(english), '通識');
  assert.equal(L.effectiveCategory(english, {}), '通識');
  assert.equal(L.effectiveCategory(english, { countForeignLanguageAsGeneralEd: true }), '通識');
});

test('開關關閉：只屬於外語領域的英文課依必選修歸類（必→必修）', () => {
  assert.equal(L.effectiveCategory(english, { countForeignLanguageAsGeneralEd: false }), '必修');
  const elective = { ...english, required: '選' };
  assert.equal(L.effectiveCategory(elective, { countForeignLanguageAsGeneralEd: false }), '選修');
});

test('開關關閉：其他通識領域（人文 L 群）不受影響，仍是通識', () => {
  assert.equal(L.effectiveCategory(literature, { countForeignLanguageAsGeneralEd: false }), '通識');
});

test('開關關閉：同時屬於外語與其他通識領域的課程仍是通識', () => {
  assert.equal(L.effectiveCategory(mixed, { countForeignLanguageAsGeneralEd: false }), '通識');
});

test('非通識課程不受開關影響', () => {
  assert.equal(L.effectiveCategory(regular, { countForeignLanguageAsGeneralEd: false }), '必修');
});

test('加入時保存必選修與領域代碼，之後才能依開關重新歸類', () => {
  assert.equal(english.required, '必');
  assert.deepEqual(english.domainCodes, ['A06']);
  assert.deepEqual(mixed.domainCodes, ['A06', 'A02']);
});

test('學分占比會跟著開關改變：英文 2 學分＋文學 2 學分', () => {
  const courses = [english, literature];

  const on = summarizeCredits(courses.map((c) => ({ ...c, category: L.effectiveCategory(c, { countForeignLanguageAsGeneralEd: true }) })));
  assert.equal(on.byCategory.find((x) => x.category === '通識').percent, 100);

  const off = summarizeCredits(courses.map((c) => ({ ...c, category: L.effectiveCategory(c, { countForeignLanguageAsGeneralEd: false }) })));
  assert.equal(off.byCategory.find((x) => x.category === '必修').credits, 2);
  assert.equal(off.byCategory.find((x) => x.category === '通識').credits, 2);
  assert.equal(off.byCategory.find((x) => x.category === '必修').percent, 50);
  assert.equal(off.byCategory.find((x) => x.category === '通識').percent, 50);
});
