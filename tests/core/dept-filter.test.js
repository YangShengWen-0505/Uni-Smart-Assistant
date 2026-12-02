// 執行方式：npm test
// v1.12：設定頁與初次設定的學院、系所選單只列出大學部
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../core/catalog.js');

test('研究所判斷：名稱含碩、博，或代碼以 M／D／J 結尾', () => {
  assert.equal(C.isGraduateDept('機械系碩士班', 'TEBXM'), true);
  assert.equal(C.isGraduateDept('機械系博士班', 'TEBXD'), true);
  assert.equal(C.isGraduateDept('資圖系數位碩專班', 'TABAJ'), true);
  assert.equal(C.isGraduateDept('健管所經營組', 'TZHAM'), true);
  assert.equal(C.isGraduateDept('機械系（日）', 'TEBXB'), false);
  assert.equal(C.isGraduateDept('資工系（進學）', 'TEIXE'), false);
});

test('系所選單不含研究所，學院選單不含只有研究所的學院', () => {
  const catalog = {
    sections: [
      { id: '1', term: '115-1', dept: '機械系（日）', deptCode: 'TEBXB', collegeCode: 'TE', collegeName: '工學院', required: '必', credits: 3, name: 'A', courseCode: 'A1', generalEd: false, common: false },
      { id: '2', term: '115-1', dept: '機械系碩士班', deptCode: 'TEBXM', collegeCode: 'TE', collegeName: '工學院', required: '必', credits: 3, name: 'B', courseCode: 'B1', generalEd: false, common: false },
      { id: '3', term: '115-1', dept: '健管所經營組', deptCode: 'TZHAM', collegeCode: 'TZ', collegeName: '精準健康學院', required: '選', credits: 2, name: 'C', courseCode: 'C1', generalEd: false, common: false }
    ],
    colleges: [{ code: 'TE', name: '工學院' }, { code: 'TZ', name: '精準健康學院' }]
  };
  assert.deepEqual(C.departmentsIn(catalog, 'TE').map((d) => d.code), ['TEBXB']);
  assert.deepEqual(C.departmentsIn(catalog, 'TZ'), []);
  assert.deepEqual(C.collegesWithDepts(catalog).map((c) => c.code), ['TE']);
});
