// 執行方式：npm test
// 離線快照查詢：與 API 回傳格式相同，且不需要網路
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../core/catalog.js');

const catalog = {
  generatedAt: '2026-11-25T00:00:00.000Z',
  domains: [
    { code: 'A02', label: '人文領域：文學經典學門 (L群)' },
    { code: 'A06', label: '外國語文(含實習課)學門 (Q群)' },
  ],
  sections: [
    { id: '3090', dept: '統計系（日）', deptCode: 'ULSXB', courseCode: 'M0517', section: 'A', required: '必', credits: 4, name: '統計學', remark: '', capacity: 160, teacher: '唐嘉宏', schedule: '二 / 6,7', generalEd: false, domains: [] },
    { id: '3091', dept: '統計系（日）', deptCode: 'ULSXB', courseCode: 'M0517', section: 'B', required: '必', credits: 4, name: '統計學', remark: '', capacity: 160, teacher: '陳蕊樺', schedule: '四 / 6,7', generalEd: false, domains: [] },
    { id: '2000', dept: '資工系（日）', deptCode: 'TEBXA', courseCode: 'M0517', section: 'A', required: '必', credits: 2, name: '統計學習', remark: '', capacity: 80, teacher: '甲', schedule: '一 / 1', generalEd: false, domains: [] },
    { id: '1417', dept: '文學院英文', deptCode: 'TNULA', courseCode: 'T0466', section: 'A', required: '必', credits: 2, name: '英文（一）', remark: '', capacity: 80, teacher: '王慧娟', schedule: '五 / 8,9', generalEd: true, domains: ['A06'] },
    { id: '2475', dept: '核心課程Ｌ群－日', deptCode: 'TNULB', courseCode: 'A2928', section: 'A', required: '必', credits: 2, name: '文學名篇選讀', remark: '', capacity: 60, teacher: '林偉淑', schedule: '一 / 6,7', generalEd: true, domains: ['A02'] },
  ],
};

test('課名查詢：子字串比對，回傳格式與 API 相同', () => {
  const r = C.search(catalog, 'name', '統計學');
  assert.equal(r.total, 3); // 統計學、統計學、統計學習
  assert.equal(r.truncated, false);
  assert.equal(r.cached, false);
  assert.equal(r.fetchedAt, catalog.generatedAt);
  const s = r.sections[0];
  assert.equal(s.offeringId, '3090');
  assert.equal(s.deptCode, 'ULSXB');
  assert.equal(s.credits, 4);
  assert.deepEqual(s.subSessions, []);
});

test('課名查詢：空白或查無結果不會出錯', () => {
  assert.equal(C.search(catalog, 'name', '   ').sections.length, 0);
  assert.equal(C.search(catalog, 'name', '不存在的課').total, 0);
});

test('通識領域查詢：只回傳該領域的課，並附上領域名稱', () => {
  const r = C.search(catalog, 'domain', 'A02');
  assert.equal(r.total, 1);
  assert.equal(r.sections[0].name, '文學名篇選讀');
  assert.equal(r.sections[0].generalEd, true);
  assert.deepEqual(r.sections[0].domains, [{ code: 'A02', label: '人文領域：文學經典學門 (L群)' }]);
});

test("通識領域 'all'：列出所有通識課，但不包含一般系所課程", () => {
  const r = C.search(catalog, 'domain', 'all');
  assert.equal(r.total, 2);
  assert.ok(r.sections.every((s) => s.generalEd));
});

test('領域清單直接來自快照', () => {
  assert.equal(C.domains(catalog).length, 2);
  assert.deepEqual(C.domains({}), []);
});

test('超過 500 筆時截斷並標示 truncated', () => {
  const big = {
    generatedAt: 'x',
    domains: [],
    sections: Array.from({ length: 600 }, (_, i) => ({
      id: String(i), dept: 'd', deptCode: 'd', courseCode: 'c', section: 'A', required: '選',
      credits: 1, name: '課', remark: '', capacity: 1, teacher: 't', schedule: 's', generalEd: false, domains: [],
    })),
  };
  const r = C.search(big, 'name', '課');
  assert.equal(r.total, 600);
  assert.equal(r.sections.length, 500);
  assert.equal(r.truncated, true);
});

test('未知的查詢種類會丟出錯誤', () => {
  assert.throws(() => C.search(catalog, 'teacher', 'x'));
});
