// 執行方式：npm test
// 三個範例角色（快要被當／要拿書卷獎／成績中位數）的修課數與學分，須與規劃說明一致
const test = require('node:test');
const assert = require('node:assert/strict');
const SC = require('../../core/sample.js');

test('四個範例的修課數與學分：D 16 門 37 學分、A 17 門 40 學分、C 19 門 44 學分、B 24 門 54 學分', () => {
  const expect = { D: [16, 37], A: [17, 40], C: [19, 44], B: [24, 54] };
  for (const p of Object.keys(expect)) {
    const r = SC.buildExample(p, new Date(2026, 11, 9));
    assert.equal(r.courses.length, expect[p][0], p + ' 門數');
    assert.equal(r.courses.reduce((n, c) => n + c.credits, 0), expect[p][1], p + ' 學分');
  }
});

test('範例每個有課的學期，學分都落在該年級的下限與上限之間（不低於下限、不高於上限）', () => {
  for (const p of ['A', 'B', 'C', 'D']) {
    const r = SC.buildExample(p, new Date(2026, 11, 9));
    const mins = r.settings.semesterMins;
    const limits = r.settings.semesterLimits;
    const perTerm = {};
    // 尚未排入學期的課（term 為空）不計入學期學分，不做上下限判斷
    r.courses.filter((c) => c.term).forEach((c) => { perTerm[c.term] = (perTerm[c.term] || 0) + c.credits; });
    for (const term of Object.keys(perTerm)) {
      assert.ok(perTerm[term] >= mins[term], `${p} ${term} 學分 ${perTerm[term]} 低於下限 ${mins[term]}`);
      assert.ok(perTerm[term] <= limits[term], `${p} ${term} 學分 ${perTerm[term]} 高於上限 ${limits[term]}`);
    }
  }
});

test('範例會填好所有設定項目（學分上下限、類別目標、畢業學分、風險門檻、GPA 門檻）', () => {
  const s = SC.buildExample('B', new Date(2026, 11, 9)).settings;
  assert.equal(s.gradCredits, 128);
  assert.equal(Object.keys(s.semesterMins).length, 8);   // 一至四年級、上下學期的下限
  assert.equal(Object.keys(s.semesterLimits).length, 12); // 一至六年級、上下學期的上限
  assert.deepEqual(Object.keys(s.categoryTargets).sort(), ['必修', '通識', '選修']);
  assert.equal(s.categoryTargets['必修'] + s.categoryTargets['選修'] + s.categoryTargets['通識'], 128);
  assert.equal(s.countForeignLanguageAsGeneralEd, true);
  assert.equal(s.riskWatch, 70);
  assert.equal(s.riskDanger, 85);
  assert.ok(s.gpaThreshold > 0);
});

test('極端範例 D 的提醒來源：沒有任何選修學分；通識在兩個學門超過「每學門至多兩科四學分」', () => {
  const r = SC.buildExample('D', new Date(2026, 11, 9));
  assert.equal(r.courses.filter((c) => c.category === '選修').length, 0);
  const byCode = {};
  r.courses.filter((c) => c.generalEd).forEach((c) => c.domainCodes.forEach((code) => {
    byCode[code] = byCode[code] || { count: 0, credits: 0 };
    byCode[code].count += 1;
    byCode[code].credits += c.credits;
  }));
  const over = Object.keys(byCode).filter((k) => byCode[k].count > 2 || byCode[k].credits > 4);
  assert.deepEqual(over.sort(), ['A02', 'A11']);
});

test('範例所有課程都排入學期（新增課程的防呆：不允許未排入學期）', () => {
  for (const p of ['A', 'B', 'C', 'D']) {
    SC.buildExample(p, new Date(2026, 11, 9)).courses.forEach((c) => {
      assert.match(c.term, /^[1-6]-[12]$/, `${p} ${c.name} 未排入學期`);
    });
  }
});

test('範例通識課的領域代碼都是有效代碼（不得為空值）', () => {
  for (const p of ['A', 'B', 'C', 'D']) {
    SC.buildExample(p, new Date(2026, 11, 9)).courses
      .filter((c) => c.generalEd)
      .forEach((c) => {
        assert.ok(c.domainCodes.length > 0, `${p} ${c.name} 沒有領域代碼`);
        c.domainCodes.forEach((code) => assert.match(code, /^A\d{2}$/, `${p} ${c.name} 代碼 ${code}`));
      });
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
