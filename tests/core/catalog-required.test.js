// 執行方式：npm test
// v1.2：系所＋年級的必修清單
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../core/catalog.js');

const rec = (over) => Object.assign({
  id: '1', dept: '機械系（日）', deptCode: 'TEBXB', grade: '2', courseCode: 'E0034', section: 'A',
  required: '必', credits: 3, name: '工程數學', remark: '', capacity: 80, teacher: 't', schedule: 's',
  generalEd: false, domains: [],
}, over);

const catalog = {
  generatedAt: 'x', domains: [],
  sections: [
    rec({ id: '1', section: 'A' }),
    rec({ id: '2', section: 'B' }),                                   // 同一門課的第二班
    rec({ id: '3', grade: '1', courseCode: 'A1376', name: '中國語文能力表達', credits: 2 }),  // 一年級
    rec({ id: '4', required: '選', courseCode: 'E9999', name: '選修課' }),                     // 選修
    rec({ id: '5', deptCode: 'TLCXB', dept: '企管系（日）', courseCode: 'M1000', name: '企管必修' }), // 他系
    rec({ id: '6', generalEd: true, deptCode: 'TNULB', courseCode: 'A2928', name: '文學名篇' }), // 通識
  ],
};

test('必修清單：只列出該系所、該年級的必修課，同一門課的多班合併', () => {
  const list = C.requiredCoursesFor(catalog, 'TEBXB', '2');
  assert.equal(list.length, 1);
  assert.equal(list[0].name, '工程數學');
  assert.equal(list[0].sections, 2);
  assert.equal(list[0].sample.offeringId, '1');
});

test('必修清單：不同年級的課程不會混在一起', () => {
  const list = C.requiredCoursesFor(catalog, 'TEBXB', '1');
  assert.deepEqual(list.map((x) => x.name), ['中國語文能力表達']);
});

test('必修清單：排除選修、他系與通識', () => {
  const names = C.requiredCoursesFor(catalog, 'TEBXB', '2').map((x) => x.name);
  assert.ok(!names.includes('選修課'));
  assert.ok(!names.includes('企管必修'));
  assert.ok(!names.includes('文學名篇'));
});

test('必修清單：沒有資料時回傳空陣列', () => {
  assert.deepEqual(C.requiredCoursesFor(catalog, 'NONE', '1'), []);
  assert.deepEqual(C.requiredCoursesFor(null, 'TEBXB', '1'), []);
});
