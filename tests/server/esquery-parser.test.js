// 執行方式：npm test
// 解析器測試，使用 tests/fixtures/ 內的真實查詢結果（已裁切）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  parseSearchResult,
  splitCourseName,
  cleanTeacher,
  parseCredits,
} = require('../../server/adapters/esquery/parser.js');

const fixture = fs.readFileSync(
  path.join(__dirname, '..', 'fixtures', 'esquery-search-calculus-sample.html'),
  'utf8'
);

test('fixture：解析出 10 個開課班，子列（助教）併入上一班，不算獨立課程', () => {
  const r = parseSearchResult(fixture);
  assert.equal(r.sections.length, 10);
  assert.equal(r.sections.reduce((n, s) => n + s.subSessions.length, 0), 8);
  assert.equal(r.total, 106);
});

test('系所標題正確套用到其下的開課班', () => {
  const r = parseSearchResult(fixture);
  assert.equal(r.sections[0].dept, '機械系（日）');
  assert.equal(r.sections[0].deptCode, 'TEBXB');
  const civil = r.sections.find((s) => s.offeringId === '0491');
  assert.equal(civil.dept, '土木系（日）');
});

test('必修學分與課名正確（同一門課在不同系所學分不同）', () => {
  const r = parseSearchResult(fixture);
  const mech = r.sections.find((s) => s.offeringId === '0433');
  assert.equal(mech.required, '必');
  assert.equal(mech.credits, 2);
  assert.equal(mech.name, '微積分（一）');
  const civil = r.sections.find((s) => s.offeringId === '0491');
  assert.equal(civil.credits, 3);
  assert.equal(civil.name, '微積分');
});

test('備註會分開存放，老師欄不含遮罩的身分碼', () => {
  const r = parseSearchResult(fixture);
  const civil = r.sections.find((s) => s.offeringId === '0491');
  assert.equal(civil.remark, 'A、B合班');
  assert.equal(civil.teacher, '黃祖賢');
  assert.ok(!civil.teacher.includes('('));
});

test('所有開課班的學分都能解析為數字（沒有遺漏）', () => {
  const r = parseSearchResult(fixture);
  assert.ok(r.sections.every((s) => typeof s.credits === 'number'));
});

test('截斷判斷只看筆數：頁尾「資料最多列出 500 筆」每次都會出現，不代表截斷', () => {
  const small = '<p>列出完畢, 共 23 筆資料. (資料最多列出 500 筆)</p>';
  assert.equal(parseSearchResult(small).truncated, false);
  const big = '<p>列出完畢, 共 500 筆資料. (資料最多列出 500 筆)</p>';
  assert.equal(parseSearchResult(big).truncated, true);
});

test('查無資料時回傳空清單，不會拋錯', () => {
  const r = parseSearchResult('<p>查無資料, 共 0 筆資料.</p>');
  assert.deepEqual(r.sections, []);
  assert.equal(r.total, 0);
});

test('工具函式：課名分割、老師清理、學分解析', () => {
  assert.deepEqual(splitCourseName('微積分（一） A、B合班'), { name: '微積分（一）', remark: 'A、B合班' });
  assert.deepEqual(splitCourseName('微積分'), { name: '微積分', remark: '' });
  assert.equal(cleanTeacher('黃明杰 (169***)'), '黃明杰');
  assert.equal(cleanTeacher('助 教 (999***)'), '助 教');
  assert.equal(parseCredits('3'), 3);
  assert.equal(parseCredits('0.5'), 0.5);
  assert.equal(parseCredits(''), null);
});
