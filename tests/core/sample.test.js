// 執行方式：npm test
// 三個範例角色（快要被當／要拿書卷獎／成績中位數）的修課數與學分，須與規劃說明一致
const test = require('node:test');
const assert = require('node:assert/strict');
const SC = require('../../core/sample.js');

test('三個範例的修課數與學分：A 3 門 8 學分、B 12 門 33 學分、C 5 門 13 學分', () => {
  const expect = { A: [3, 8], B: [12, 33], C: [5, 13] };
  for (const p of Object.keys(expect)) {
    const r = SC.buildExample(p, new Date(2026, 11, 9));
    assert.equal(r.courses.length, expect[p][0], p + ' 門數');
    assert.equal(r.courses.reduce((n, c) => n + c.credits, 0), expect[p][1], p + ' 學分');
  }
});

test('範例的入學學年由日期推算，維持二年級', () => {
  const r = SC.buildExample('A', new Date(2026, 11, 9));
  assert.equal(r.settings.enrollYear, 114);
  assert.equal(r.settings.profileGrade, '2');
});

test('每門課都有學期與成績；未知角色回傳錯誤', () => {
  const r = SC.buildExample('B', new Date(2026, 11, 9));
  r.courses.forEach((c) => {
    assert.match(c.term, /^[1-6]-[12]$/);
    assert.equal(c.grades.items.length, 3);
  });
  assert.ok(SC.buildExample('X').error);
});

test('回傳的資料是拷貝，修改不會影響範例本身', () => {
  const r = SC.buildExample('A');
  r.courses[0].name = '被改掉';
  assert.equal(SC.buildExample('A').courses[0].name, '微積分');
});
